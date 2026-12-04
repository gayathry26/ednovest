import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser, SessionUser } from '@/lib/auth';
import {
  assertTenantIsolation,
  hasRbacPermission,
  logRbacAudit,
  resolveUserRbacContext,
} from '@/lib/rbac';
import { UserRbacContext } from '@/lib/rbac-types';

export interface LinkedChildSummary {
  id: string;
  admissionNumber: string;
  rollNumber: string;
  firstName: string;
  lastName: string;
  fullName: string;
  avatarUrl: string | null;
  schoolId: string;
  relationship: string;
  isPrimaryContact: boolean;
  classId: string | null;
  className: string;
  sectionId: string | null;
  sectionName: string;
  academicYearId: string | null;
  academicYearName: string;
}

export interface ParentAuthContext {
  user: SessionUser;
  rbac: UserRbacContext;
  schoolId: string;
  parentProfile: {
    id: string;
    userId: string;
    relation: string | null;
    occupation: string | null;
    phone: string | null;
    address: string | null;
    status: string;
    notificationPrefsJson: string | null;
  };
  linkedChildren: LinkedChildSummary[];
  linkedStudentIds: string[];
}

/**
 * 1. authenticateUser() — verifies server-side signed session cookie.
 */
export async function authenticateUser(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { success: false, code: 'UNAUTHORIZED', error: 'Authentication required. Please sign in.' },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

/**
 * 2. verifyRole() — strictly verifies authenticated user's role is PARENT (never trusts client headers/body).
 */
export function verifyParentRole(user: SessionUser): NextResponse | null {
  if (user.role !== 'PARENT') {
    return NextResponse.json(
      {
        success: false,
        code: 'FORBIDDEN_ROLE',
        error: 'Forbidden: This endpoint is restricted exclusively to authenticated Parents and Guardians.',
      },
      { status: 403 }
    );
  }
  return null;
}

/**
 * 3. verifyPermission() — validates DB-backed Parent permission.
 */
export function verifyParentPermission(
  rbac: UserRbacContext,
  required: string | string[]
): NextResponse | null {
  if (!hasRbacPermission(rbac.permissions, required, 'any')) {
    return NextResponse.json(
      {
        success: false,
        code: 'FORBIDDEN_PERMISSION',
        error: 'Forbidden: Your account does not have permission for this Parent Portal action.',
      },
      { status: 403 }
    );
  }
  return null;
}

/**
 * 4. verifyInstitution() — prevents cross-school / cross-tenant queries.
 */
export function verifyParentInstitution(
  rbac: UserRbacContext,
  requestedSchoolId?: string | null
): NextResponse | null {
  return assertTenantIsolation(rbac, requestedSchoolId);
}

/**
 * 5. verifyParentStudentAccess() — strictly validates StudentParentMap relation AND institutional match.
 * Never trusts a frontend-supplied studentId without verifying active guardian link in DB.
 */
export async function verifyParentStudentAccess(
  ctx: ParentAuthContext,
  studentId: string
): Promise<{ child: LinkedChildSummary; error: null } | { child: null; error: NextResponse }> {
  if (!studentId || typeof studentId !== 'string') {
    return {
      child: null,
      error: NextResponse.json(
        { success: false, code: 'INVALID_STUDENT_ID', error: 'A valid linked studentId is required.' },
        { status: 400 }
      ),
    };
  }

  const linked = ctx.linkedChildren.find((c) => c.id === studentId);
  if (!linked || linked.schoolId !== ctx.schoolId) {
    await logRbacAudit(ctx.user, 'PARENT_CROSS_CHILD_DENIED', 'PARENT_PORTAL', studentId, {
      parentProfileId: ctx.parentProfile.id,
      requestedStudentId: studentId,
      schoolId: ctx.schoolId,
    });
    return {
      child: null,
      error: NextResponse.json(
        {
          success: false,
          code: 'FORBIDDEN_CHILD_ACCESS',
          error: 'Forbidden: You are not authorized to access records for this student.',
        },
        { status: 403 }
      ),
    };
  }

  return { child: linked, error: null };
}

/**
 * Unified Parent API Guard Pipeline:
 * authenticateUser -> verifyRole('PARENT') -> verifyPermission -> verifyInstitution -> resolve linked children (DB).
 */
export async function requireParentAccess(
  req: NextRequest,
  requiredPermission: string | string[],
  options?: { studentId?: string }
): Promise<
  | { ctx: ParentAuthContext; child: LinkedChildSummary | null; error: null }
  | { ctx: null; child: null; error: NextResponse }
> {
  const authRes = await authenticateUser();
  if (authRes.error) return { ctx: null, child: null, error: authRes.error };
  const user = authRes.user;

  const roleErr = verifyParentRole(user);
  if (roleErr) return { ctx: null, child: null, error: roleErr };

  const rbac = await resolveUserRbacContext(user, { bypassCache: true });

  const permErr = verifyParentPermission(rbac, requiredPermission);
  if (permErr) return { ctx: null, child: null, error: permErr };

  const { searchParams } = new URL(req.url);
  const requestedSchoolId = searchParams.get('schoolId');
  const instErr = verifyParentInstitution(rbac, requestedSchoolId);
  if (instErr) return { ctx: null, child: null, error: instErr };

  const schoolId = rbac.schoolId;

  // Load ParentProfile and ACTIVE StudentParentMap mappings scoped strictly to same institution
  const parentProfile = await prisma.parentProfile.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      userId: true,
      relation: true,
      occupation: true,
      phone: true,
      address: true,
      status: true,
      notificationPrefsJson: true,
      students: {
        where: {
          status: 'ACTIVE',
          student: {
            isArchived: false,
            user: { schoolId },
          },
        },
        orderBy: [{ isPrimary: 'desc' }],
        select: {
          studentId: true,
          relationship: true,
          isPrimary: true,
          student: {
            select: {
              id: true,
              admissionNumber: true,
              rollNumber: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  avatarUrl: true,
                  schoolId: true,
                },
              },
              enrollments: {
                where: { status: 'ACTIVE' },
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: {
                  classId: true,
                  sectionId: true,
                  academicYearId: true,
                  rollNumber: true,
                  class: { select: { id: true, name: true } },
                  section: { select: { id: true, name: true } },
                  academicYear: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!parentProfile || parentProfile.status !== 'ACTIVE') {
    if (options?.studentId) {
      return {
        ctx: null,
        child: null,
        error: NextResponse.json(
          {
            success: false,
            code: 'FORBIDDEN_CHILD_ACCESS',
            error: 'Forbidden: No active guardian link found for this student.',
          },
          { status: 403 }
        ),
      };
    }
    return {
      ctx: {
        user,
        rbac,
        schoolId,
        parentProfile: {
          id: parentProfile?.id || '',
          userId: user.id,
          relation: parentProfile?.relation || null,
          occupation: parentProfile?.occupation || null,
          phone: parentProfile?.phone || null,
          address: parentProfile?.address || null,
          status: parentProfile?.status || 'UNLINKED',
          notificationPrefsJson: parentProfile?.notificationPrefsJson || null,
        },
        linkedChildren: [],
        linkedStudentIds: [],
      },
      child: null,
      error: null,
    };
  }

  const linkedChildren: LinkedChildSummary[] = parentProfile.students.map((m) => {
    const s = m.student;
    const enr = s.enrollments[0];
    return {
      id: s.id,
      admissionNumber: s.admissionNumber,
      rollNumber: enr?.rollNumber || s.rollNumber || '-',
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      fullName: `${s.user.firstName} ${s.user.lastName}`.trim(),
      avatarUrl: s.user.avatarUrl || null,
      schoolId: s.user.schoolId || schoolId,
      relationship: m.relationship || parentProfile.relation || 'Guardian',
      isPrimaryContact: m.isPrimary,
      classId: enr?.classId || null,
      className: enr?.class?.name || 'Unassigned',
      sectionId: enr?.sectionId || null,
      sectionName: enr?.section?.name || '-',
      academicYearId: enr?.academicYearId || null,
      academicYearName: enr?.academicYear?.name || 'Current Session',
    };
  });

  const ctx: ParentAuthContext = {
    user,
    rbac,
    schoolId,
    parentProfile: {
      id: parentProfile.id,
      userId: parentProfile.userId,
      relation: parentProfile.relation,
      occupation: parentProfile.occupation,
      phone: parentProfile.phone,
      address: parentProfile.address,
      status: parentProfile.status,
      notificationPrefsJson: parentProfile.notificationPrefsJson,
    },
    linkedChildren,
    linkedStudentIds: linkedChildren.map((c) => c.id),
  };

  if (options?.studentId) {
    const childCheck = await verifyParentStudentAccess(ctx, options.studentId);
    if (childCheck.error) return { ctx: null, child: null, error: childCheck.error };
    return { ctx, child: childCheck.child, error: null };
  }

  return { ctx, child: null, error: null };
}
