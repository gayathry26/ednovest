import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('edvonest_session')?.value;
    if (token) {
      const payload = verifyToken(token);
      if (payload?.sessionId) {
        await prisma.userSession
          .update({
            where: { id: payload.sessionId },
            data: { isActive: false, revokedAt: new Date() },
          })
          .catch(() => {});
      }
      if (payload?.id) {
        await logAudit({
          schoolId: payload.schoolId,
          userId: payload.id,
          action: 'LOGOUT',
          module: 'AUTH',
          recordId: payload.sessionId || null,
          newValue: 'User signed out and session revoked',
        });
      }
    }
  } catch {
    // Always clear cookie even if session lookup fails
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete('edvonest_session');
  return response;
}
