import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import { paymentGateway, PaymentMethod } from '@/lib/payments/gatewayAdapter';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'PARENT_PORTAL', 'VIEW') && user.role !== 'STUDENT') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [
      students,
      docRequests,
      polls,
      announcements,
      acknowledgements,
      ptmSlots,
      gallery,
      homeworks,
    ] = await Promise.all([
      prisma.studentProfile.findMany({
        where: { isArchived: false },
        include: {
          user: true,
          enrollments: { include: { class: true, section: true }, take: 1 },
          invoices: { include: { payments: true }, orderBy: { dueDate: 'asc' } },
          attendance: { orderBy: { date: 'desc' }, take: 15 },
        },
        take: 4,
      }),
      prisma.documentRequest.findMany({ orderBy: { requestedAt: 'desc' }, take: 30 }),
      prisma.schoolPoll.findMany({
        where: { isActive: true },
        include: { votes: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.announcement.findMany({ orderBy: { publishedAt: 'desc' }, take: 10 }),
      prisma.circularAcknowledgement.findMany({ where: { parentUserId: user.id } }),
      prisma.ptmSlot.findMany({
        include: { ptmEvent: true, teacher: { include: { user: true } }, booking: true },
        take: 15,
      }),
      prisma.eventGalleryItem.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
      prisma.homework.findMany({
        include: { subject: true },
        orderBy: { dueDate: 'desc' },
        take: 8,
      }),
    ]);

    const ackSet = new Set(acknowledgements.map((a) => a.announcementId));

    return NextResponse.json({
      wards: students.map((s) => ({
        id: s.id,
        name: `${s.user.firstName} ${s.user.lastName}`,
        admissionNo: s.admissionNumber,
        className: s.enrollments[0]
          ? `${s.enrollments[0].class.name} - ${s.enrollments[0].section.name}`
          : 'Class 10 - A',
        house: s.house || 'Sapphire',
        attendancePct:
          s.attendance.length > 0
            ? Math.round(
                (s.attendance.filter((a) => a.status === 'PRESENT').length / s.attendance.length) *
                  100
              )
            : 94,
        invoices: s.invoices,
      })),
      docRequests,
      polls: polls.map((p) => {
        const options: string[] = JSON.parse(p.optionsJson || '[]');
        const userVote = p.votes.find((v) => v.voterId === user.id);
        return {
          id: p.id,
          question: p.question,
          options,
          closesAt: p.closesAt,
          totalVotes: p.votes.length,
          myVoteIndex: userVote ? userVote.optionIndex : null,
          counts: options.map((_, idx) => p.votes.filter((v) => v.optionIndex === idx).length),
        };
      }),
      circulars: announcements.map((a) => ({
        ...a,
        acknowledged: ackSet.has(a.id),
      })),
      ptmSlots,
      gallery,
      diaryEntries: homeworks.map((h) => ({
        id: h.id,
        subject: h.subject?.name || 'General',
        title: h.title,
        description: h.description,
        dueDate: h.dueDate,
      })),
    });
  } catch (error) {
    console.error('[Parent Portal 2.0 GET]', error);
    return NextResponse.json({ error: 'Failed to load Parent Portal 2.0' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    if (action === 'PAY_FEE_ONLINE') {
      const { invoiceId, amount, method = 'UPI' } = body;
      const invoice = await prisma.studentFeeInvoice.findUnique({ where: { id: invoiceId } });
      if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });

      const payAmt = Number(amount || invoice.totalAmount - invoice.paidAmount);
      const gw = await paymentGateway.initiatePayment({
        amount: payAmt,
        method: method as PaymentMethod,
        payerName: `${user.firstName} ${user.lastName}`,
        referenceLabel: invoice.invoiceNumber,
      });

      const receipt = await prisma.$transaction(async (tx) => {
        const rec = await tx.feePaymentReceipt.create({
          data: {
            schoolId: user.schoolId || 'edvonest-main-school',
            receiptNumber: `PR-${Date.now().toString().slice(-6)}`,
            invoiceId: invoice.id,
            amountPaid: payAmt,
            paymentMode: method,
            transactionRef: gw.transactionRef,
            collectedBy: `${user.firstName} ${user.lastName}`,
            notes: `Parent Portal ${method} (${gw.provider})`,
          },
        });

        const nextPaid = invoice.paidAmount + payAmt;
        await tx.studentFeeInvoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: nextPaid,
            status: nextPaid >= invoice.totalAmount ? 'PAID' : 'PARTIALLY_PAID',
          },
        });

        await tx.financialLedgerEntry.create({
          data: {
            schoolId: user.schoolId || 'edvonest-main-school',
            entryNumber: `LED-${Date.now().toString().slice(-8)}-${Math.floor(10 + Math.random() * 89)}`,
            entryType: 'INCOME',
            categoryName: 'Tuition Fee',
            amount: payAmt,
            paymentMode: method,
            referenceType: 'FEE_PAYMENT',
            referenceId: rec.id,
            description: `Parent Portal payment ${rec.receiptNumber} (${invoice.invoiceNumber})`,
            createdById: user.id,
          },
        });

        return rec;
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'PARENT_ONLINE_FEE_PAY',
        module: 'PARENT_PORTAL',
        recordId: receipt.id,
        newValue: JSON.stringify({ amount: payAmt, method, txn: gw.transactionRef }),
      });

      return NextResponse.json({ success: true, receipt, gateway: gw });
    }

    if (action === 'REQUEST_DOCUMENT') {
      const { studentName, admissionNo, docType, purpose } = body;
      if (!studentName || !docType || !purpose) {
        return NextResponse.json({ error: 'Student, document type, and purpose are required' }, { status: 400 });
      }
      const created = await prisma.documentRequest.create({
        data: {
          requestNo: `DOC-${Date.now().toString().slice(-6)}`,
          studentName,
          admissionNo: admissionNo || 'EDV-0101',
          parentName: `${user.firstName} ${user.lastName}`,
          docType,
          purpose,
          status: 'PENDING',
        },
      });

      // Automatically link to Phase A Approval Workflow if configured
      const wf = await prisma.approvalWorkflow.findUnique({
        where: { entityType: docType === 'TC' ? 'TC_REQUEST' : 'CERTIFICATE_REQUEST' },
      });
      if (wf) {
        await prisma.approvalRequest.create({
          data: {
            workflowId: wf.id,
            entityType: wf.entityType,
            entityId: created.id,
            title: `${docType} Request — ${studentName}`,
            summary: purpose,
            requesterId: user.id,
            requesterName: `${user.firstName} ${user.lastName}`,
            currentStep: 1,
            totalSteps: 1,
            status: 'PENDING',
          },
        });
      }

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_DOCUMENT_REQUEST',
        module: 'PARENT_PORTAL',
        recordId: created.id,
        newValue: JSON.stringify({ docType, studentName }),
      });
      return NextResponse.json({ success: true, request: created }, { status: 201 });
    }

    if (action === 'APPLY_LEAVE') {
      const { studentName, fromDate, toDate, reason } = body;
      if (!studentName || !reason) {
        return NextResponse.json({ error: 'Student and leave reason required' }, { status: 400 });
      }
      const wf = await prisma.approvalWorkflow.findUnique({ where: { entityType: 'LEAVE' } });
      if (wf) {
        const reqRecord = await prisma.approvalRequest.create({
          data: {
            workflowId: wf.id,
            entityType: 'LEAVE',
            title: `Student Leave — ${studentName} (${fromDate || 'Tomorrow'} to ${toDate || fromDate || 'Tomorrow'})`,
            summary: reason,
            requesterId: user.id,
            requesterName: `${user.firstName} ${user.lastName}`,
            currentStep: 1,
            totalSteps: 2,
            status: 'PENDING',
          },
        });
        await logAudit({
          schoolId: user.schoolId,
          userId: user.id,
          action: 'PARENT_APPLY_LEAVE',
          module: 'PARENT_PORTAL',
          recordId: reqRecord.id,
          newValue: JSON.stringify({ studentName, fromDate, toDate }),
        });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'VOTE_POLL') {
      const { pollId, optionIndex } = body;
      if (!pollId || optionIndex === undefined) {
        return NextResponse.json({ error: 'pollId and optionIndex required' }, { status: 400 });
      }
      await prisma.schoolPollVote.upsert({
        where: { pollId_voterId: { pollId, voterId: user.id } },
        update: { optionIndex: Number(optionIndex) },
        create: {
          pollId,
          voterId: user.id,
          voterName: `${user.firstName} ${user.lastName}`,
          optionIndex: Number(optionIndex),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'VOTE_SCHOOL_POLL',
        module: 'PARENT_PORTAL',
        recordId: pollId,
        newValue: JSON.stringify({ optionIndex }),
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'ACKNOWLEDGE_CIRCULAR') {
      const { announcementId } = body;
      await prisma.circularAcknowledgement.upsert({
        where: { announcementId_parentUserId: { announcementId, parentUserId: user.id } },
        update: { acknowledgedAt: new Date() },
        create: {
          announcementId,
          parentUserId: user.id,
          parentName: `${user.firstName} ${user.lastName}`,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'ACKNOWLEDGE_CIRCULAR',
        module: 'PARENT_PORTAL',
        recordId: announcementId,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'UPDATE_DOC_STATUS') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { id, status } = body;
      const updated = await prisma.documentRequest.update({ where: { id }, data: { status } });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_DOC_REQUEST_STATUS',
        module: 'PARENT_PORTAL',
        recordId: id,
        newValue: JSON.stringify({ status }),
      });
      return NextResponse.json({ success: true, request: updated });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Parent Portal 2.0 POST]', error);
    return NextResponse.json({ error: error.message || 'Request failed' }, { status: 500 });
  }
}
