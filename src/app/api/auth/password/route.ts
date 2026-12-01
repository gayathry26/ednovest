import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword, verifyPassword, signToken } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  assertInstitutionAccess,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  validatePasswordStrength,
} from '@/lib/api/foundation';

/**
 * POST /api/auth/password — Self-service password change (verifies current password,
 * rotates passwordHash, sets passwordChangedAt, revokes other active sessions atomically,
 * and re-issues a fresh session cookie).
 */
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await requireAuth();
    const body = await req.json();
    const currentPassword = String(body.currentPassword || '');
    const newPassword = validatePasswordStrength(body.newPassword);

    if (!currentPassword) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Current password is required.');
    }
    if (currentPassword === newPassword) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'New password must be different from current password.');
    }

    const dbUser = await prisma.user.findUnique({ where: { id: sessionUser.id } });
    if (!dbUser) throw new ApiError(404, 'NOT_FOUND', 'User account not found.');

    const ok = await verifyPassword(currentPassword, dbUser.passwordHash);
    if (!ok) {
      throw new ApiError(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }

    const newHash = await hashPassword(newPassword);
    const now = new Date();

    const newSession = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: dbUser.id },
        data: { passwordHash: newHash, passwordChangedAt: now },
      });
      await tx.userSession.updateMany({
        where: { userId: dbUser.id, isActive: true },
        data: { isActive: false, revokedAt: now },
      });
      return tx.userSession.create({
        data: {
          userId: dbUser.id,
          deviceLabel: 'Password Rotation Session',
          ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
          isActive: true,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
    });

    await logAudit({
      schoolId: dbUser.schoolId,
      userId: dbUser.id,
      action: 'CHANGE_PASSWORD',
      module: 'AUTH',
      recordId: dbUser.id,
      newValue: 'User rotated password and revoked previous sessions',
    });

    const freshToken = signToken({
      ...sessionUser,
      sessionId: newSession.id,
    });

    const res = apiOk({
      message: 'Password updated successfully. All other sessions have been signed out.',
      sessionId: newSession.id,
    });
    res.cookies.set('edvonest_session', freshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    return handleApiError(error, 'POST /api/auth/password');
  }
}

/**
 * PUT /api/auth/password — Admin password reset for another user in the same institution.
 */
export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'EDIT');

    const body = await req.json();
    const targetUserId = String(body.userId || '').trim();
    const newPassword = validatePasswordStrength(body.newPassword);

    if (!targetUserId) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Target userId is required.');
    }

    const target = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new ApiError(404, 'NOT_FOUND', 'Target user not found.');
    assertInstitutionAccess(admin, target.schoolId);

    const newHash = await hashPassword(newPassword);
    const now = new Date();

    await prisma.$transaction([
      prisma.user.update({
        where: { id: target.id },
        data: { passwordHash: newHash, passwordChangedAt: now },
      }),
      prisma.userSession.updateMany({
        where: { userId: target.id, isActive: true },
        data: { isActive: false, revokedAt: now },
      }),
    ]);

    await logAudit({
      schoolId: admin.schoolId,
      userId: admin.id,
      action: 'ADMIN_RESET_PASSWORD',
      module: 'AUTH',
      recordId: target.id,
      newValue: `Admin reset password for ${target.email} and revoked active sessions`,
    });

    return apiOk({ message: `Password reset for ${target.email}.` });
  } catch (error) {
    return handleApiError(error, 'PUT /api/auth/password');
  }
}
