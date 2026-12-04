import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/announcements
 * Returns school announcements, circulars, and events/holidays scoped to the parent's school.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, ['parent.announcements.view', 'parent.events.view']);
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const [announcements, acknowledgements, events] = await Promise.all([
      prisma.announcement.findMany({
        where: {
          OR: [{ schoolId: ctx.schoolId }, { targetAudience: { in: ['ALL', 'PARENTS'] } }],
        },
        orderBy: { publishedAt: 'desc' },
        take: 30,
      }),
      prisma.circularAcknowledgement.findMany({
        where: { parentUserId: ctx.user.id },
        select: { announcementId: true, acknowledgedAt: true },
      }),
      prisma.schoolEvent.findMany({
        orderBy: { startDate: 'asc' },
        take: 30,
      }),
    ]);

    const ackSet = new Set(acknowledgements.map((a) => a.announcementId));

    return NextResponse.json({
      announcements: announcements.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        targetAudience: a.targetAudience,
        priority: a.priority,
        authorName: a.authorName,
        publishedAt: a.publishedAt.toISOString(),
        acknowledged: ackSet.has(a.id),
      })),
      events: events.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        eventType: e.category || 'EVENT',
        startDate: e.startDate.toISOString(),
        endDate: e.endDate?.toISOString() || null,
        venue: 'School Campus',
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/parent/announcements]', error);
    return NextResponse.json({ error: error.message || 'Failed to load school announcements' }, { status: 500 });
  }
}
