import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

const DEFAULT_PREFS = {
  emailAlerts: true,
  smsAlerts: true,
  whatsappAlerts: true,
  attendanceAlerts: true,
  feeDueAlerts: true,
  examResultAlerts: true,
  transportAlerts: true,
};

/**
 * GET /api/parent/notifications
 * Returns notifications for the authenticated parent user + their saved notification preferences.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, ['parent.dashboard.view', 'parent.profile.manage']);
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const notifications = await prisma.notification.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    let preferences = { ...DEFAULT_PREFS };
    if (ctx.parentProfile.notificationPrefsJson) {
      try {
        preferences = { ...DEFAULT_PREFS, ...JSON.parse(ctx.parentProfile.notificationPrefsJson) };
      } catch {}
    }

    return NextResponse.json({
      notifications: notifications.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
      })),
      preferences,
    });
  } catch (error: any) {
    console.error('[GET /api/parent/notifications]', error);
    return NextResponse.json({ error: error.message || 'Failed to load notifications' }, { status: 500 });
  }
}

/**
 * PATCH /api/parent/notifications
 * Updates guardian's own notification preferences or marks notifications read.
 */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.profile.manage');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await req.json();

    if (body.markAllRead) {
      await prisma.notification.updateMany({
        where: { userId: ctx.user.id, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true });
    }

    const prefs = {
      emailAlerts: Boolean(body.emailAlerts ?? true),
      smsAlerts: Boolean(body.smsAlerts ?? true),
      whatsappAlerts: Boolean(body.whatsappAlerts ?? true),
      attendanceAlerts: Boolean(body.attendanceAlerts ?? true),
      feeDueAlerts: Boolean(body.feeDueAlerts ?? true),
      examResultAlerts: Boolean(body.examResultAlerts ?? true),
      transportAlerts: Boolean(body.transportAlerts ?? true),
    };

    if (ctx.parentProfile.id) {
      await prisma.parentProfile.update({
        where: { id: ctx.parentProfile.id },
        data: { notificationPrefsJson: JSON.stringify(prefs) },
      });
    }

    return NextResponse.json({ success: true, preferences: prefs });
  } catch (error: any) {
    console.error('[PATCH /api/parent/notifications]', error);
    return NextResponse.json({ error: error.message || 'Failed to update notification preferences' }, { status: 500 });
  }
}
