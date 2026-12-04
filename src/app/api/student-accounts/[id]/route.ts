import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { assertTenantIsolation, requireRbacPermission } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const VIEW_ALLOWED_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT', 'PRINCIPAL'];
const WRITE_ALLOWED_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'];

// Fields that MUST NEVER be modified through the Student Accounts endpoint
const FORBIDDEN_NON_FINANCIAL_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'dob',
  'gender',
  'bloodGroup',
  'admissionNumber',
  'rollNumber',
  'classId',
  'sectionId',
  'address',
  'city',
  'state',
  'pincode',
  'house',
  'previousSchool',
  'lifecycleStage',
  'isArchived',
  'healthProfile',
  'marks',
  'attendance',
  'documents',
  'tcNumber',
];

/**
 * GET /api/student-accounts/[id]
 * Returns ONLY financial account information for a single student:
 * - Student name, admission number, class & section
 * - Parent/guardian name & contact (for fee communication only)
 * - Applicable fee structure
 * - Total fees, paid amount, pending amount, due dates
 * - Invoices, payment history, receipts & concessions
 * Strictly excludes medical records, academic marks, attendance, homework, SIS documents, and personal details.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRbacPermission(['student_accounts.view', 'fees.view'], {
      mode: 'any',
      resourceLabel: 'STUDENT_ACCOUNT_DETAIL',
    });
    if (auth.error) return auth.error;
    const { user, rbac } = auth;

    if (!VIEW_ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Student Account access is restricted to Finance and School Administration.' },
        { status: 403 }
      );
    }

    const { id } = await params;

    // Strict database-level select — zero non-financial relations queried
    const student = await prisma.studentProfile.findUnique({
      where: { id },
      select: {
        id: true,
        admissionNumber: true,
        fatherName: true,
        fatherPhone: true,
        fatherEmail: true,
        motherName: true,
        motherPhone: true,
        guardianName: true,
        guardianPhone: true,
        user: {
          select: {
            schoolId: true,
            firstName: true,
            lastName: true,
          },
        },
        enrollments: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            classId: true,
            sectionId: true,
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
            academicYear: { select: { id: true, name: true } },
          },
        },
        parents: {
          take: 1,
          select: {
            parent: {
              select: {
                phone: true,
                relation: true,
                user: { select: { firstName: true, lastName: true, email: true } },
              },
            },
          },
        },
        invoices: {
          orderBy: { dueDate: 'desc' },
          select: {
            id: true,
            invoiceNumber: true,
            title: true,
            totalAmount: true,
            lateFeeAmount: true,
            paidAmount: true,
            dueDate: true,
            status: true,
            createdAt: true,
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
        },
        concessions: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            concessionType: true,
            discountType: true,
            discountValue: true,
            reason: true,
            approvedBy: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });

    if (!student) {
      return NextResponse.json({ error: 'Student account not found.' }, { status: 404 });
    }

    const tenantErr = assertTenantIsolation(rbac, student.user.schoolId);
    if (tenantErr) return tenantErr;

    const schoolId = student.user.schoolId || rbac.schoolId;
    const enr = student.enrollments[0];
    const linkedParent = student.parents[0]?.parent;

    // Resolve applicable class FeeStructure (read-only financial schedule)
    const feeStructure = await prisma.feeStructure.findFirst({
      where: {
        schoolId,
        OR: [...(enr?.classId ? [{ classId: enr.classId }] : []), { classId: null }],
      },
      orderBy: { classId: 'desc' },
      select: {
        id: true,
        title: true,
        frequency: true,
        dueDateDays: true,
        lateFeePerDay: true,
        graceDays: true,
        items: {
          select: {
            id: true,
            amount: true,
            category: { select: { id: true, name: true } },
          },
        },
        installments: {
          orderBy: { order: 'asc' },
          select: {
            id: true,
            title: true,
            dueDate: true,
            percentage: true,
            amount: true,
            order: true,
          },
        },
      },
    });

    const totalFees = student.invoices.reduce(
      (sum, inv) => sum + Number(inv.totalAmount || 0) + Number(inv.lateFeeAmount || 0),
      0
    );
    const paidAmount = student.invoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0);
    const pendingAmount = Math.max(0, totalFees - paidAmount);
    const now = new Date();
    const overdueAmount = student.invoices
      .filter(
        (inv) =>
          inv.status === 'OVERDUE' ||
          (inv.status !== 'PAID' && new Date(inv.dueDate) < now && inv.totalAmount - inv.paidAmount > 0)
      )
      .reduce((sum, inv) => sum + Math.max(0, inv.totalAmount + (inv.lateFeeAmount || 0) - inv.paidAmount), 0);

    const feeStatus =
      student.invoices.length === 0
        ? 'NO_INVOICES'
        : pendingAmount <= 0
          ? 'PAID'
          : overdueAmount > 0
            ? 'OVERDUE'
            : paidAmount > 0
              ? 'PARTIAL'
              : 'PENDING';

    const paymentHistory = student.invoices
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
      scope: 'STUDENT_FEE_ACCOUNT_ONLY',
      canEditFinancials: !rbac.isPrincipalReadOnly && WRITE_ALLOWED_ROLES.includes(user.role),
      account: {
        id: student.id,
        studentName: `${student.user.firstName} ${student.user.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        className: enr?.class?.name || 'Unassigned',
        sectionName: enr?.section?.name || '-',
        academicYearName: enr?.academicYear?.name || 'Current Session',
        feeCommunicationContact: {
          parentName:
            student.fatherName ||
            student.motherName ||
            student.guardianName ||
            (linkedParent?.user
              ? `${linkedParent.user.firstName} ${linkedParent.user.lastName}`.trim()
              : 'Guardian On File'),
          parentPhone:
            student.fatherPhone || student.motherPhone || student.guardianPhone || linkedParent?.phone || '-',
          parentEmail: student.fatherEmail || linkedParent?.user?.email || null,
        },
        feeStructure: feeStructure
          ? {
              id: feeStructure.id,
              title: feeStructure.title,
              frequency: feeStructure.frequency,
              dueDateDays: feeStructure.dueDateDays,
              lateFeePerDay: feeStructure.lateFeePerDay,
              graceDays: feeStructure.graceDays,
              totalStructureAmount: feeStructure.items.reduce((s, it) => s + Number(it.amount || 0), 0),
              items: feeStructure.items.map((it) => ({
                id: it.id,
                categoryName: it.category?.name || 'Tuition Fee',
                amount: it.amount,
              })),
              installments: feeStructure.installments.map((inst) => ({
                id: inst.id,
                title: inst.title,
                dueDate: inst.dueDate.toISOString().split('T')[0],
                percentage: inst.percentage,
                amount: inst.amount,
              })),
            }
          : null,
        summary: {
          totalFees,
          paidAmount,
          pendingAmount,
          overdueAmount,
          feeStatus,
        },
        invoices: student.invoices.map((inv) => ({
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
        concessions: student.concessions.map((c) => ({
          id: c.id,
          concessionType: c.concessionType,
          discountType: c.discountType,
          discountValue: c.discountValue,
          reason: c.reason,
          approvedBy: c.approvedBy,
          isActive: c.isActive,
          createdAt: c.createdAt.toISOString(),
        })),
      },
    });
  } catch (error: any) {
    console.error('[GET /api/student-accounts/[id]]', error);
    return NextResponse.json({ error: error.message || 'Failed to load student account' }, { status: 500 });
  }
}

/**
 * PATCH /api/student-accounts/[id]
 * Permits ONLY authorized financial account updates (fee concessions or billing contact phone/email).
 * Explicitly rejects any attempt to modify student personal, academic, identity, or enrollment fields with HTTP 403.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRbacPermission(['student_accounts.edit', 'fees.edit'], {
      mode: 'any',
      resourceLabel: 'STUDENT_ACCOUNT_UPDATE',
    });
    if (auth.error) return auth.error;
    const { user, rbac } = auth;

    if (rbac.isPrincipalReadOnly || !WRITE_ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only School Administrators and Accountants can update student financial accounts.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json();

    // Strict field-level authorization: block ANY personal/academic/identity/enrollment fields
    const attemptedForbidden = FORBIDDEN_NON_FINANCIAL_FIELDS.filter((f) => body[f] !== undefined);
    if (attemptedForbidden.length > 0) {
      await logAudit({
        schoolId: rbac.schoolId,
        userId: user.id,
        action: 'BLOCKED_NON_FINANCIAL_STUDENT_EDIT',
        module: 'FEES_FINANCE',
        recordId: id,
        newValue: `Blocked attempt by ${user.role} to modify restricted fields: ${attemptedForbidden.join(', ')}`,
      });
      return NextResponse.json(
        {
          error: `Forbidden: Financial accounts cannot modify personal or academic student fields (${attemptedForbidden.join(', ')}).`,
        },
        { status: 403 }
      );
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      select: {
        id: true,
        user: { select: { schoolId: true, firstName: true, lastName: true } },
      },
    });
    if (!student) {
      return NextResponse.json({ error: 'Student account not found.' }, { status: 404 });
    }
    const tenantErr = assertTenantIsolation(rbac, student.user.schoolId);
    if (tenantErr) return tenantErr;

    const schoolId = student.user.schoolId || rbac.schoolId;

    if (body.action === 'ADD_CONCESSION') {
      const discountValue = Number(body.discountValue);
      if (!discountValue || discountValue <= 0) {
        return NextResponse.json({ error: 'Discount value must be greater than zero.' }, { status: 400 });
      }
      const currentYear = await prisma.academicYear.findFirst({ where: { isCurrent: true } });
      const concession = await prisma.studentFeeConcession.create({
        data: {
          schoolId,
          studentId: id,
          concessionType: String(body.concessionType || 'SCHOLARSHIP'),
          discountType: body.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
          discountValue,
          reason: String(body.reason || 'Fee account concession'),
          approvedBy: `${user.firstName} ${user.lastName} (${user.role})`,
          academicYearId: currentYear?.id || null,
          isActive: true,
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'STUDENT_ACCOUNT_ADD_CONCESSION',
        module: 'FEES_FINANCE',
        recordId: concession.id,
        newValue: `Applied ${concession.concessionType} (${concession.discountValue} ${concession.discountType}) to ${student.user.firstName} ${student.user.lastName}`,
      });

      return NextResponse.json({ success: true, concession }, { status: 201 });
    }

    if (body.action === 'UPDATE_FEE_CONTACT') {
      const updateData: { fatherPhone?: string; fatherEmail?: string } = {};
      if (typeof body.parentPhone === 'string' && body.parentPhone.trim()) {
        updateData.fatherPhone = body.parentPhone.trim();
      }
      if (typeof body.parentEmail === 'string' && body.parentEmail.trim()) {
        updateData.fatherEmail = body.parentEmail.trim();
      }
      if (Object.keys(updateData).length === 0) {
        return NextResponse.json(
          { error: 'Provide parentPhone or parentEmail to update fee communication contact.' },
          { status: 400 }
        );
      }

      await prisma.studentProfile.update({
        where: { id },
        data: updateData,
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'STUDENT_ACCOUNT_UPDATE_FEE_CONTACT',
        module: 'FEES_FINANCE',
        recordId: id,
        newValue: `Updated fee communication contact for ${student.user.firstName} ${student.user.lastName}`,
      });

      return NextResponse.json({ success: true, updated: updateData });
    }

    return NextResponse.json(
      { error: 'Unsupported financial account action. Allowed: ADD_CONCESSION, UPDATE_FEE_CONTACT.' },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('[PATCH /api/student-accounts/[id]]', error);
    return NextResponse.json({ error: error.message || 'Failed to update student account' }, { status: 500 });
  }
}
