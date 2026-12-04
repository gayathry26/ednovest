import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  assertTenantIsolation,
  requireRbacPermission,
} from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT', 'PRINCIPAL'];

/**
 * GET /api/student-accounts
 * Dedicated financial Student Accounts endpoint.
 * Strictly projects ONLY billing/account-related student fields at the database query layer.
 * NEVER exposes medical/health records, academic marks, attendance, homework, SIS documents,
 * transfer certificates, or unrelated personal attributes.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireRbacPermission(['student_accounts.view', 'fees.view'], {
      mode: 'any',
      resourceLabel: 'STUDENT_ACCOUNTS_LIST',
    });
    if (auth.error) return auth.error;
    const { user, rbac } = auth;

    if (!ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Student Accounts are restricted to Finance and School Administration.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedSchoolId = searchParams.get('schoolId');
    const tenantError = assertTenantIsolation(rbac, requestedSchoolId);
    if (tenantError) return tenantError;

    const schoolId = rbac.isSuperAdmin
      ? requestedSchoolId || rbac.schoolId
      : rbac.schoolId;

    const classIdFilter = searchParams.get('classId') || '';
    const feeStatusFilter = searchParams.get('feeStatus') || 'ALL';
    const search = (searchParams.get('search') || '').trim().toLowerCase();

    // Strict database-level field projection — zero non-financial fields queried
    const [students, feeStructures, classes] = await Promise.all([
      prisma.studentProfile.findMany({
        where: {
          isArchived: false,
          user: { schoolId },
        },
        select: {
          id: true,
          admissionNumber: true,
          rollNumber: true,
          fatherName: true,
          fatherPhone: true,
          fatherEmail: true,
          motherName: true,
          motherPhone: true,
          guardianName: true,
          guardianPhone: true,
          user: {
            select: {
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
              class: { select: { id: true, name: true, numericOrder: true } },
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
                  user: { select: { firstName: true, lastName: true, email: true } },
                },
              },
            },
          },
          invoices: {
            orderBy: { dueDate: 'asc' },
            select: {
              id: true,
              invoiceNumber: true,
              title: true,
              totalAmount: true,
              lateFeeAmount: true,
              paidAmount: true,
              dueDate: true,
              status: true,
              _count: { select: { payments: true } },
            },
          },
          concessions: {
            where: { isActive: true },
            select: {
              id: true,
              concessionType: true,
              discountType: true,
              discountValue: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.feeStructure.findMany({
        where: { schoolId },
        select: {
          id: true,
          title: true,
          classId: true,
          frequency: true,
          items: { select: { amount: true } },
        },
      }),
      prisma.class.findMany({
        where: { isActive: true, OR: [{ schoolId }, { schoolId: null }] },
        select: { id: true, name: true, numericOrder: true },
        orderBy: { numericOrder: 'asc' },
      }),
    ]);

    const structureByClassId = new Map<string, { title: string; frequency: string; annualTotal: number }>();
    let defaultStructure: { title: string; frequency: string; annualTotal: number } | null = null;
    for (const st of feeStructures) {
      const annualTotal = st.items.reduce((s, it) => s + Number(it.amount || 0), 0);
      const entry = { title: st.title, frequency: st.frequency, annualTotal };
      if (st.classId) {
        structureByClassId.set(st.classId, entry);
      } else if (!defaultStructure) {
        defaultStructure = entry;
      }
    }

    const now = new Date();
    const accounts = students
      .map((s) => {
        const enr = s.enrollments[0];
        const linkedParent = s.parents[0]?.parent;
        const parentName =
          s.fatherName ||
          s.motherName ||
          s.guardianName ||
          (linkedParent?.user
            ? `${linkedParent.user.firstName} ${linkedParent.user.lastName}`.trim()
            : 'Guardian On File');
        const parentPhone =
          s.fatherPhone || s.motherPhone || s.guardianPhone || linkedParent?.phone || '-';
        const parentEmail = s.fatherEmail || linkedParent?.user?.email || null;

        const totalFees = s.invoices.reduce(
          (sum, inv) => sum + Number(inv.totalAmount || 0) + Number(inv.lateFeeAmount || 0),
          0
        );
        const paidAmount = s.invoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0);
        const pendingAmount = Math.max(0, totalFees - paidAmount);
        const overdueInvoices = s.invoices.filter(
          (inv) =>
            inv.status === 'OVERDUE' ||
            (inv.status !== 'PAID' && new Date(inv.dueDate) < now && inv.totalAmount - inv.paidAmount > 0)
        );
        const overdueAmount = overdueInvoices.reduce(
          (sum, inv) => sum + Math.max(0, inv.totalAmount + (inv.lateFeeAmount || 0) - inv.paidAmount),
          0
        );
        const nextOpenInvoice = s.invoices.find(
          (inv) => inv.status !== 'PAID' && inv.totalAmount + (inv.lateFeeAmount || 0) - inv.paidAmount > 0
        );
        const paymentCount = s.invoices.reduce((sum, inv) => sum + (inv._count?.payments || 0), 0);

        const feeStatus =
          s.invoices.length === 0
            ? 'NO_INVOICES'
            : pendingAmount <= 0
              ? 'PAID'
              : overdueAmount > 0
                ? 'OVERDUE'
                : paidAmount > 0
                  ? 'PARTIAL'
                  : 'PENDING';

        const matchedStructure =
          (enr?.classId && structureByClassId.get(enr.classId)) || defaultStructure;

        return {
          id: s.id,
          admissionNumber: s.admissionNumber,
          studentName: `${s.user.firstName} ${s.user.lastName}`.trim(),
          classId: enr?.classId || null,
          className: enr?.class?.name || 'Unassigned',
          sectionId: enr?.sectionId || null,
          sectionName: enr?.section?.name || '-',
          academicYearName: enr?.academicYear?.name || 'Current Session',
          parentName,
          parentPhone,
          parentEmail,
          feeStructureTitle: matchedStructure?.title || 'Standard Tuition Structure',
          totalFees,
          paidAmount,
          pendingAmount,
          overdueAmount,
          nextDueDate: nextOpenInvoice ? nextOpenInvoice.dueDate.toISOString().split('T')[0] : null,
          feeStatus,
          invoiceCount: s.invoices.length,
          paymentCount,
          concessionCount: s.concessions.length,
        };
      })
      .filter((acc) => {
        if (classIdFilter && classIdFilter !== 'ALL' && acc.classId !== classIdFilter) return false;
        if (feeStatusFilter && feeStatusFilter !== 'ALL' && acc.feeStatus !== feeStatusFilter) return false;
        if (search) {
          const hay = `${acc.studentName} ${acc.admissionNumber} ${acc.parentName} ${acc.parentPhone} ${acc.className}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    const summary = {
      totalAccounts: accounts.length,
      totalBilled: accounts.reduce((s, a) => s + a.totalFees, 0),
      totalCollected: accounts.reduce((s, a) => s + a.paidAmount, 0),
      totalPending: accounts.reduce((s, a) => s + a.pendingAmount, 0),
      overdueAccountsCount: accounts.filter((a) => a.feeStatus === 'OVERDUE').length,
      paidAccountsCount: accounts.filter((a) => a.feeStatus === 'PAID').length,
    };

    return NextResponse.json({
      scope: 'STUDENT_FEE_ACCOUNTS_ONLY',
      accounts,
      classes,
      summary,
    });
  } catch (error: any) {
    console.error('[GET /api/student-accounts]', error);
    return NextResponse.json({ error: error.message || 'Failed to load student accounts' }, { status: 500 });
  }
}
