import { NextRequest, NextResponse } from 'next/server';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children
 * Returns ONLY the authenticated parent's actively linked children within the same school.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.children.view');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    return NextResponse.json({
      parent: {
        id: ctx.parentProfile.id,
        name: `${ctx.user.firstName} ${ctx.user.lastName}`.trim(),
        email: ctx.user.email,
        phone: ctx.parentProfile.phone,
        relation: ctx.parentProfile.relation,
      },
      children: ctx.linkedChildren,
      total: ctx.linkedChildren.length,
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children]', error);
    return NextResponse.json({ error: error.message || 'Failed to load linked children' }, { status: 500 });
  }
}
