import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { requireParentAccess } from '@/lib/parent-guard';
import { paymentGateway, PaymentMethod } from '@/lib/payments/gatewayAdapter';
import { jsPDF } from 'jspdf';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/fees
 * - Default: Returns fee invoices, balances, payment history & receipts ONLY for the verified linked child.
 * - With ?receiptId=<id>: Streams official PDF fee receipt (`application/pdf`) after verifying receipt belongs to child.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, ['parent.fees.view', 'parent.receipts.download'], {
      studentId,
    });
    if (auth.error) return auth.error;
    const { ctx, child } = auth;

    const { searchParams } = new URL(req.url);
    const receiptId = searchParams.get('receiptId');
    if (receiptId) {
      const receipt = await prisma.feePaymentReceipt.findFirst({
        where: {
          id: receiptId,
          schoolId: ctx.schoolId,
          invoice: { studentId: child!.id },
        },
        include: {
          invoice: { select: { invoiceNumber: true, title: true } },
        },
      });
      if (!receipt) {
        return NextResponse.json(
          { error: 'Forbidden: Fee receipt not found for your linked child.' },
          { status: 403 }
        );
      }

      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      doc.setFontSize(18);
      doc.text('EDVONEST SCHOOL ERP - OFFICIAL FEE RECEIPT', 40, 50);
      doc.setFontSize(11);
      doc.text(`Receipt No: ${receipt.receiptNumber}`, 40, 84);
      doc.text(`Date: ${receipt.paidAt.toISOString().split('T')[0]}`, 40, 102);
      doc.text(`Student: ${child!.fullName} (Adm #: ${child!.admissionNumber})`, 40, 126);
      doc.text(`Class: ${child!.className} - Section ${child!.sectionName}`, 40, 144);
      doc.text(`Invoice: ${receipt.invoice.invoiceNumber} - ${receipt.invoice.title}`, 40, 168);
      doc.text(`Amount Paid: INR ${receipt.amountPaid.toLocaleString('en-IN')}`, 40, 192);
      doc.text(`Payment Mode: ${receipt.paymentMode}   |   Ref: ${receipt.transactionRef || 'N/A'}`, 40, 210);
      doc.text(`Status: ${receipt.status}`, 40, 228);

      const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
      return new NextResponse(pdfBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="FeeReceipt_${receipt.receiptNumber}.pdf"`,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const [invoices, concessions] = await Promise.all([
      prisma.studentFeeInvoice.findMany({
        where: { studentId: child!.id, schoolId: ctx.schoolId },
        include: {
          payments: {
            orderBy: { paidAt: 'desc' },
            select: {
              id: true,
              receiptNumber: true,
              amountPaid: true,
              refundedAmount: true,
              paymentMode: true,
              transactionRef: true,
              paidAt: true,
              status: true,
            },
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.studentFeeConcession.findMany({
        where: { studentId: child!.id, schoolId: ctx.schoolId, isActive: true },
        select: {
          id: true,
          concessionType: true,
          discountType: true,
          discountValue: true,
          reason: true,
        },
      }),
    ]);

    const totalFees = invoices.reduce((s, inv) => s + Number(inv.totalAmount || 0) + Number(inv.lateFeeAmount || 0), 0);
    const totalPaid = invoices.reduce((s, inv) => s + Number(inv.paidAmount || 0), 0);
    const pendingBalance = Math.max(0, totalFees - totalPaid);

    const paymentHistory = invoices
      .flatMap((inv) =>
        inv.payments.map((p) => ({
          id: p.id,
          receiptNumber: p.receiptNumber,
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          invoiceTitle: inv.title,
          amountPaid: p.amountPaid,
          refundedAmount: p.refundedAmount || 0,
          paymentMode: p.paymentMode,
          transactionRef: p.transactionRef,
          paidAt: p.paidAt.toISOString(),
          status: p.status,
        }))
      )
      .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());

    return NextResponse.json({
      child,
      summary: { totalFees, totalPaid, pendingBalance, invoiceCount: invoices.length },
      invoices: invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        title: inv.title,
        totalAmount: inv.totalAmount,
        lateFeeAmount: inv.lateFeeAmount || 0,
        paidAmount: inv.paidAmount,
        balanceDue: Math.max(0, inv.totalAmount + (inv.lateFeeAmount || 0) - inv.paidAmount),
        dueDate: inv.dueDate.toISOString().split('T')[0],
        status: inv.status,
      })),
      paymentHistory,
      receipts: paymentHistory,
      concessions,
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/fees]', error);
    return NextResponse.json({ error: error.message || 'Failed to load child fees' }, { status: 500 });
  }
}

/**
 * POST /api/parent/children/[studentId]/fees
 * Allows an authenticated Parent to pay an invoice belonging strictly to their verified linked child.
 * Blocks fee structure modifications or paying another student's invoice (HTTP 403).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, 'parent.fees.pay', { studentId });
    if (auth.error) return auth.error;
    const { ctx, child } = auth;

    const body = await req.json();
    const { invoiceId, amount, paymentMode = 'UPI', idempotencyKey } = body;

    if (!invoiceId) {
      return NextResponse.json({ error: 'invoiceId is required.' }, { status: 400 });
    }

    // Strictly verify the invoice belongs to THIS linked child AND THIS institution
    const invoice = await prisma.studentFeeInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || invoice.studentId !== child!.id || invoice.schoolId !== ctx.schoolId) {
      return NextResponse.json(
        { error: 'Forbidden: Invoice does not belong to your linked child.' },
        { status: 403 }
      );
    }

    const effectiveTotal = invoice.totalAmount + (invoice.lateFeeAmount || 0);
    const balance = Math.max(0, effectiveTotal - invoice.paidAmount);
    if (balance <= 0) {
      return NextResponse.json({ error: 'This invoice is already paid in full.' }, { status: 400 });
    }

    const payAmt = Number(amount || balance);
    if (!payAmt || payAmt <= 0 || payAmt > balance) {
      return NextResponse.json(
        { error: `Payment amount must be between 1 and ${balance}.` },
        { status: 400 }
      );
    }

    if (idempotencyKey) {
      const existing = await prisma.feePaymentReceipt.findUnique({ where: { idempotencyKey } });
      if (existing) {
        return NextResponse.json({ success: true, receipt: existing, duplicate: true });
      }
    }

    const gw = await paymentGateway.initiatePayment({
      amount: payAmt,
      method: paymentMode as PaymentMethod,
      payerName: `${ctx.user.firstName} ${ctx.user.lastName}`,
      referenceLabel: invoice.invoiceNumber,
    });

    const receiptNumber = `PR-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const nextPaid = invoice.paidAmount + payAmt;
    const newStatus = nextPaid >= effectiveTotal ? 'PAID' : 'PARTIALLY_PAID';

    const receipt = await prisma.$transaction(async (tx) => {
      const rec = await tx.feePaymentReceipt.create({
        data: {
          schoolId: ctx.schoolId,
          receiptNumber,
          invoiceId: invoice.id,
          amountPaid: payAmt,
          paymentMode: String(paymentMode),
          transactionRef: gw.transactionRef,
          collectedBy: `${ctx.user.firstName} ${ctx.user.lastName} (Parent Online)`,
          notes: `Parent Portal Online Payment (${gw.provider})`,
          idempotencyKey: idempotencyKey || undefined,
          status: 'SUCCESS',
        },
      });

      await tx.studentFeeInvoice.update({
        where: { id: invoice.id },
        data: { paidAmount: nextPaid, status: newStatus },
      });

      return rec;
    });

    await logAudit({
      schoolId: ctx.schoolId,
      userId: ctx.user.id,
      action: 'PARENT_ONLINE_FEE_PAYMENT',
      module: 'PARENT_PORTAL',
      recordId: receipt.id,
      newValue: `Parent paid ${payAmt} for ${child!.fullName} (Invoice ${invoice.invoiceNumber}, Receipt ${receiptNumber})`,
    });

    return NextResponse.json({
      success: true,
      receipt,
      newStatus,
    });
  } catch (error: any) {
    console.error('[POST /api/parent/children/[studentId]/fees]', error);
    return NextResponse.json({ error: error.message || 'Online fee payment failed' }, { status: 500 });
  }
}
