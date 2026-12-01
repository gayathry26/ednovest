import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  assertInstitutionAccess,
  handleApiError,
  requireAuth,
} from '@/lib/api/foundation';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope') === 'school' ? 'school' : 'mine';
    const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role);

    const whereSession =
      scope === 'school' && isAdmin
        ? { user: user.role === 'SUPER_ADMIN' ? {} : { schoolId: user.schoolId || undefined } }
        : { userId: user.id };

    const [sessions, loginHistory] = await Promise.all([
      prisma.userSession.findMany({
        where: whereSession,
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true, role: true } },
        },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
        take: 40,
      }),
      prisma.loginHistory.findMany({
        where: scope === 'school' && isAdmin ? {} : { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return apiOk({
      currentSessionId: user.sessionId || null,
      sessions,
      loginHistory,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/auth/sessions');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId');
    const allOthers = searchParams.get('allOthers') === '1';

    if (allOthers) {
      const result = await prisma.userSession.updateMany({
        where: {
          userId: user.id,
          isActive: true,
          ...(user.sessionId ? { id: { not: user.sessionId } } : {}),
        },
        data: { isActive: false, revokedAt: new Date() },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'REVOKE_OTHER_SESSIONS',
        module: 'AUTH',
        newValue: `Revoked ${result.count} other session(s)`,
      });

      return apiOk({ revokedCount: result.count });
    }

    if (!sessionId) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Provide sessionId or allOthers=1');
    }

    const target = await prisma.userSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { id: true, schoolId: true } } },
    });
    if (!target) throw new ApiError(404, 'NOT_FOUND', 'Session not found.');

    const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role);
    if (target.userId !== user.id && !isAdmin) {
      throw new ApiError(403, 'FORBIDDEN', 'Cannot revoke another user session.');
    }
    assertInstitutionAccess(user, target.user.schoolId);

    await prisma.userSession.update({
      where: { id: sessionId },
      data: { isActive: false, revokedAt: new Date() },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'REVOKE_SESSION',
      module: 'AUTH',
      recordId: sessionId,
      newValue: `Revoked session ${sessionId}`,
    });

    return apiOk({ revoked: true, sessionId });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/auth/sessions');
  }
}
