import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser, signToken, SessionUser, UserRole } from '@/lib/auth';
import { logRbacAudit } from '@/lib/rbac';

const ROLE_USER_MAP: Record<string, string> = {
  SUPER_ADMIN: 'superadmin@edvonest.com',
  SCHOOL_ADMIN: 'admin@edvonest.com',
  PRINCIPAL: 'principal@edvonest.com',
  VICE_PRINCIPAL: 'viceprincipal@edvonest.com',
  TEACHER: 'teacher.math@edvonest.com',
  CLASS_TEACHER: 'teacher.science@edvonest.com',
  ACCOUNTANT: 'accountant@edvonest.com',
  HR_MANAGER: 'hr@edvonest.com',
  STUDENT: 'student1@edvonest.com',
  PARENT: 'parent1@edvonest.com',
  TRANSPORT_MANAGER: 'transport.manager@edvonest.com',
  TRANSPORT_STAFF: 'transport@edvonest.com',
  LIBRARIAN: 'librarian@edvonest.com',
  COUNSELLOR: 'counsellor@edvonest.com',
  NURSE: 'nurse@edvonest.com',
  RECEPTIONIST: 'reception@edvonest.com',
};

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    // Security: Prevent privilege escalation — only SUPER_ADMIN or SCHOOL_ADMIN may impersonate/switch role views
    if (!['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(currentUser.role)) {
      await logRbacAudit(currentUser, 'ACCESS_DENIED', 'ROLE_SWITCH_BLOCKED', currentUser.id, {
        currentRole: currentUser.role,
        reason: 'Non-admin attempted role switch',
      });
      return NextResponse.json(
        { error: 'Forbidden: Role switching is restricted to School Administrators.' },
        { status: 403 }
      );
    }

    const { role } = await req.json();
    const requestedRole = String(role || '').toUpperCase();

    if (requestedRole === 'SUPER_ADMIN' && currentUser.role !== 'SUPER_ADMIN') {
      await logRbacAudit(currentUser, 'ACCESS_DENIED', 'PRIVILEGE_ESCALATION_BLOCKED', currentUser.id, {
        currentRole: currentUser.role,
        requestedRole,
      });
      return NextResponse.json(
        { error: 'Forbidden: Cannot escalate to SUPER_ADMIN.' },
        { status: 403 }
      );
    }

    const targetEmail = ROLE_USER_MAP[requestedRole];
    if (!targetEmail) {
      return NextResponse.json({ error: 'Invalid target role' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email: targetEmail },
      include: {
        studentProfile: true,
        teacherProfile: true,
        parentProfile: true,
        staffProfile: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'Role user not found' }, { status: 404 });
    }

    const payload: SessionUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role as UserRole,
      firstName: user.firstName,
      lastName: user.lastName,
      schoolId: user.schoolId,
      studentProfileId: user.studentProfile?.id,
      teacherProfileId: user.teacherProfile?.id,
      parentProfileId: user.parentProfile?.id,
      staffProfileId: user.staffProfile?.id,
    };

    const token = signToken(payload);

    await logRbacAudit(currentUser, 'ADMIN_SWITCH_ROLE_VIEW', 'User', user.id, {
      fromRole: currentUser.role,
      toRole: user.role,
      targetEmail: user.email,
    });

    const response = NextResponse.json({
      success: true,
      user: payload,
    });

    response.cookies.set('edvonest_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (error: any) {
    console.error('Error switching role:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
