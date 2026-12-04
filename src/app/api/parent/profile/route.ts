import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/auth';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/profile
 * Returns the authenticated guardian's own profile details.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.profile.manage');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    return NextResponse.json({
      profile: {
        userId: ctx.user.id,
        parentId: ctx.parentProfile.id,
        firstName: ctx.user.firstName,
        lastName: ctx.user.lastName,
        email: ctx.user.email,
        phone: ctx.parentProfile.phone || '',
        address: ctx.parentProfile.address || '',
        relation: ctx.parentProfile.relation || 'Guardian',
        occupation: ctx.parentProfile.occupation || '',
        status: ctx.parentProfile.status,
      },
    });
  } catch (error: any) {
    console.error('[GET /api/parent/profile]', error);
    return NextResponse.json({ error: error.message || 'Failed to load profile' }, { status: 500 });
  }
}

/**
 * PATCH /api/parent/profile
 * Updates ONLY the guardian's own phone, address, occupation, or password.
 * NEVER modifies student records, roles, or school settings.
 */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.profile.manage');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await req.json();

    if (body.action === 'CHANGE_PASSWORD') {
      const { currentPassword, newPassword } = body;
      if (!currentPassword || !newPassword || String(newPassword).length < 6) {
        return NextResponse.json(
          { error: 'Current password and a new password (min 6 characters) are required.' },
          { status: 400 }
        );
      }
      const dbUser = await prisma.user.findUnique({ where: { id: ctx.user.id } });
      if (!dbUser) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
      const valid = await verifyPassword(String(currentPassword), dbUser.passwordHash);
      if (!valid) {
        return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
      }
      const newHash = await hashPassword(String(newPassword));
      await prisma.user.update({
        where: { id: ctx.user.id },
        data: { passwordHash: newHash },
      });
      return NextResponse.json({ success: true, message: 'Password updated successfully.' });
    }

    const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined;
    const address = typeof body.address === 'string' ? body.address.trim() : undefined;
    const occupation = typeof body.occupation === 'string' ? body.occupation.trim() : undefined;

    if (ctx.parentProfile.id) {
      await prisma.parentProfile.update({
        where: { id: ctx.parentProfile.id },
        data: {
          ...(phone !== undefined ? { phone } : {}),
          ...(address !== undefined ? { address } : {}),
          ...(occupation !== undefined ? { occupation } : {}),
        },
      });
    }
    if (phone !== undefined) {
      await prisma.user.update({ where: { id: ctx.user.id }, data: { phone } });
    }

    return NextResponse.json({ success: true, message: 'Guardian profile updated.' });
  } catch (error: any) {
    console.error('[PATCH /api/parent/profile]', error);
    return NextResponse.json({ error: error.message || 'Failed to update profile' }, { status: 500 });
  }
}
