import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { resolveUserRbacContext } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 }
    );
  }

  const rbac = await resolveUserRbacContext(user, { bypassCache: true });

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      schoolId: rbac.schoolId,
    },
    rbac,
  });
}
