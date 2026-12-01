import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import { paymentGateway, PaymentMethod, buildTallyAccountingRows } from '@/lib/payments/gatewayAdapter';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'FEES_FINANCE', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [
      mandates,
      lateRules,
      instantCharges,
      cheques,
      receiptSeries,
      advances,
      concessions,
      receipts,
      invoices,
    ] = await Promise.all([
      prisma.feeAutopayMandate.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.lateFeeRule.findMany({ orderBy: { updatedAt: 'desc' } }),
      prisma.instantFeeCharge.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.chequeDdInstrument.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.receiptSeriesConfig.findMany({ orderBy: { campusCode: 'asc' } }),
      prisma.studentAdvanceCredit.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.studentFeeConcession.findMany({
        include: { student: { include: { user: true } } },
        take: 50,
      }),
      prisma.feePaymentReceipt.findMany({
        include: { invoice: { include: { student: { include: { user: true } } } } },
        orderBy: { paidAt: 'desc' },
        take: 100,
      }),
      prisma.studentFeeInvoice.findMany({
        include: { student: { include: { user: true } } },
        orderBy: { dueDate: 'asc' },
        take: 100,
      }),
    ]);

    const dayBook = receipts.map((r) => ({
      id: r.id,
      receiptNumber: r.receiptNumber,
      paymentDate: r.paidAt,
      studentName: `${r.invoice?.student?.user?.firstName || 'Student'} ${r.invoice?.student?.user?.lastName || ''}`.trim(),
      invoiceTitle: r.invoice?.invoiceNumber || 'Tuition Fee',
      amountPaid: r.amountPaid,
      paymentMode: r.paymentMode,
      transactionId: r.transactionRef || '-',
    }));

    const cashBook = dayBook.filter((d) => d.paymentMode.toUpperCase() === 'CASH');
    const tallyRows = buildTallyAccountingRows(dayBook);

    return NextResponse.json({
      mandates,
      lateRules,
      instantCharges,
      cheques,
      receiptSeries,
      advances,
      concessions,
      invoices,
      dayBook,
      cashBook,
      tallyRows,
    });
  } catch (error) {
    console.error('[Fees 2.0 GET]', error);
    return NextResponse.json({ error: 'Failed to load Fees 2.0 data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'FEES_FINANCE', 'CREATE')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'INITIATE_GATEWAY_PAYMENT') {
      const { invoiceId, amount, method = 'UPI', upiHandle } = body;
      const payAmount = Number(amount);
      if (!invoiceId || isNaN(payAmount) || payAmount <= 0) {
        return NextResponse.json({ error: 'Valid invoiceId and positive amount required' }, { status: 400 });
      }

      const invoice = await prisma.studentFeeInvoice.findUnique({
        where: { id: invoiceId },
        include: { student: { include: { user: true } } },
      });
      if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });

      const gatewayRes = await paymentGateway.initiatePayment({
        amount: payAmount,
        method: method as PaymentMethod,
        payerName: `${invoice.student.user.firstName} ${invoice.student.user.lastName}`,
        referenceLabel: invoice.invoiceNumber,
        upiHandle,
      });

      // Atomic transaction: receipt series + payment receipt + invoice update + ledger posting
      const { receipt, receiptNumber, ledgerEntry } = await prisma.$transaction(async (tx) => {
        const series = await tx.receiptSeriesConfig.findFirst();
        const rNo = series
          ? `${series.prefix}-${series.nextNumber}`
          : `REC-${Date.now().toString().slice(-6)}`;
        if (series) {
          await tx.receiptSeriesConfig.update({
            where: { id: series.id },
            data: { nextNumber: { increment: 1 } },
          });
        }

        const rec = await tx.feePaymentReceipt.create({
          data: {
            schoolId: user.schoolId || 'edvonest-main-school',
            receiptNumber: rNo,
            invoiceId: invoice.id,
            amountPaid: payAmount,
            paymentMode: method,
            transactionRef: gatewayRes.transactionRef,
            collectedBy: `${user.firstName} ${user.lastName}`,
            notes: `Online ${method} via ${gatewayRes.provider}`,
          },
        });

        const newPaid = invoice.paidAmount + payAmount;
        const newStatus = newPaid >= invoice.totalAmount ? 'PAID' : 'PARTIALLY_PAID';
        await tx.studentFeeInvoice.update({
          where: { id: invoice.id },
          data: { paidAmount: newPaid, status: newStatus },
        });

        const ledger = await tx.financialLedgerEntry.create({
          data: {
            schoolId: user.schoolId || 'edvonest-main-school',
            entryNumber: `LED-${Date.now().toString().slice(-8)}-${Math.floor(10 + Math.random() * 89)}`,
            entryType: 'INCOME',
            categoryName: 'Tuition Fee',
            amount: payAmount,
            paymentMode: method,
            referenceType: 'FEE_PAYMENT',
            referenceId: rec.id,
            description: `Fee receipt ${rNo} for ${invoice.student.user.firstName} ${invoice.student.user.lastName} (${invoice.invoiceNumber})`,
            createdById: user.id,
          },
        });

        return { receipt: rec, receiptNumber: rNo, ledgerEntry: ledger };
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'GATEWAY_FEE_PAYMENT',
        module: 'FEES_FINANCE',
        recordId: receipt.id,
        newValue: JSON.stringify({
          receiptNumber,
          ledgerEntryNumber: ledgerEntry.entryNumber,
          amount: payAmount,
          method,
          txn: gatewayRes.transactionRef,
        }),
      });

      return NextResponse.json({ success: true, receipt, ledgerEntry, gateway: gatewayRes });
    }

    if (action === 'CREATE_MANDATE') {
      const { studentName, parentName, mandateType = 'UPI_AUTOPAY', handleOrBank, maxAmount, frequency = 'QUARTERLY' } = body;
      if (!studentName || !parentName || !handleOrBank) {
        return NextResponse.json({ error: 'Student, parent, and UPI handle/bank required' }, { status: 400 });
      }
      const created = await prisma.feeAutopayMandate.create({
        data: {
          studentName,
          parentName,
          mandateType,
          handleOrBank,
          maxAmount: Number(maxAmount) || 25000,
          frequency,
          mandateRef: `MND-${Date.now().toString().slice(-6)}`,
          status: 'ACTIVE',
          nextDebitDate: new Date(Date.now() + 30 * 86400000),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_AUTOPAY_MANDATE',
        module: 'FEES_FINANCE',
        recordId: created.id,
        newValue: JSON.stringify({ studentName, mandateType, maxAmount: created.maxAmount }),
      });
      return NextResponse.json({ success: true, mandate: created }, { status: 201 });
    }

    if (action === 'TOGGLE_MANDATE') {
      const { id, status } = body;
      const updated = await prisma.feeAutopayMandate.update({ where: { id }, data: { status } });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_AUTOPAY_MANDATE',
        module: 'FEES_FINANCE',
        recordId: id,
        newValue: JSON.stringify({ status }),
      });
      return NextResponse.json({ success: true, mandate: updated });
    }

    if (action === 'SAVE_LATE_FEE_RULE') {
      const { name, graceDays = 10, penaltyType = 'PER_DAY', amount = 50, maxCap = 1500 } = body;
      const saved = await prisma.lateFeeRule.create({
        data: {
          name: name || 'Standard Term Late Fee Rule',
          graceDays: Number(graceDays),
          penaltyType,
          amount: Number(amount),
          maxCap: Number(maxCap),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_LATE_FEE_RULE',
        module: 'FEES_FINANCE',
        recordId: saved.id,
        newValue: JSON.stringify(saved),
      });
      return NextResponse.json({ success: true, rule: saved }, { status: 201 });
    }

    if (action === 'CREATE_INSTANT_FEE') {
      const { title, category = 'EVENT', classScope = 'ALL', amount, dueDate } = body;
      if (!title || !amount) return NextResponse.json({ error: 'Title and amount required' }, { status: 400 });
      const created = await prisma.instantFeeCharge.create({
        data: {
          title,
          category,
          classScope,
          amount: Number(amount),
          dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 14 * 86400000),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_INSTANT_FEE',
        module: 'FEES_FINANCE',
        recordId: created.id,
        newValue: JSON.stringify({ title, category, amount: created.amount }),
      });
      return NextResponse.json({ success: true, charge: created }, { status: 201 });
    }

    if (action === 'RECORD_CHEQUE_DD') {
      const { instrumentNo, instrumentType = 'CHEQUE', bankName, studentName, invoiceNumber, amount, issueDate } = body;
      if (!instrumentNo || !bankName || !studentName || !amount) {
        return NextResponse.json({ error: 'Instrument no, bank, student, and amount required' }, { status: 400 });
      }
      const created = await prisma.chequeDdInstrument.create({
        data: {
          instrumentNo,
          instrumentType,
          bankName,
          studentName,
          invoiceNumber: invoiceNumber || null,
          amount: Number(amount),
          issueDate: issueDate ? new Date(issueDate) : new Date(),
          status: 'RECEIVED',
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'RECORD_CHEQUE_DD',
        module: 'FEES_FINANCE',
        recordId: created.id,
        newValue: JSON.stringify({ instrumentNo, amount: created.amount }),
      });
      return NextResponse.json({ success: true, instrument: created }, { status: 201 });
    }

    if (action === 'UPDATE_CHEQUE_STATUS') {
      const { id, status, bounceCharge = 0, remarks } = body;
      const updated = await prisma.chequeDdInstrument.update({
        where: { id },
        data: {
          status,
          bounceCharge: status === 'BOUNCED' ? Number(bounceCharge || 500) : 0,
          remarks: remarks || null,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: `CHEQUE_${status}`,
        module: 'FEES_FINANCE',
        recordId: id,
        newValue: JSON.stringify({ status, bounceCharge: updated.bounceCharge }),
      });
      return NextResponse.json({ success: true, instrument: updated });
    }

    if (action === 'RECORD_ADVANCE') {
      const { studentName, admissionNo, amount, mode = 'UPI', notes } = body;
      if (!studentName || !amount) return NextResponse.json({ error: 'Student and amount required' }, { status: 400 });
      const val = Number(amount);
      const created = await prisma.studentAdvanceCredit.create({
        data: {
          studentName,
          admissionNo: admissionNo || 'EDV-ADV',
          amount: val,
          remaining: val,
          mode,
          referenceNo: `ADV-${Date.now().toString().slice(-6)}`,
          notes: notes || null,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'RECORD_ADVANCE_FEE',
        module: 'FEES_FINANCE',
        recordId: created.id,
        newValue: JSON.stringify({ studentName, amount: val }),
      });
      return NextResponse.json({ success: true, advance: created }, { status: 201 });
    }

    if (action === 'SAVE_RECEIPT_SERIES') {
      const { campusCode, campusName, prefix, nextNumber = 1001 } = body;
      if (!campusCode || !prefix) return NextResponse.json({ error: 'Campus code and prefix required' }, { status: 400 });
      const saved = await prisma.receiptSeriesConfig.upsert({
        where: { campusCode },
        update: { campusName: campusName || campusCode, prefix, nextNumber: Number(nextNumber) },
        create: { campusCode, campusName: campusName || campusCode, prefix, nextNumber: Number(nextNumber) },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'SAVE_RECEIPT_SERIES',
        module: 'FEES_FINANCE',
        recordId: saved.id,
        newValue: JSON.stringify(saved),
      });
      return NextResponse.json({ success: true, series: saved });
    }

    return NextResponse.json({ error: 'Unknown Fees 2.0 action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Fees 2.0 POST]', error);
    return NextResponse.json({ error: error.message || 'Fees 2.0 action failed' }, { status: 500 });
  }
}
