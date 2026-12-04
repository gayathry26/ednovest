import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/timetable
 * Returns published weekly timetable for the verified linked child's active class section.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, 'parent.timetable.view', { studentId });
    if (auth.error) return auth.error;
    const { ctx, child } = auth;

    if (!child!.sectionId) {
      return NextResponse.json({ child, entries: [], timetableStatus: 'UNASSIGNED' });
    }

    const timetable = await prisma.timetable.findFirst({
      where: {
        sectionId: child!.sectionId,
        schoolId: ctx.schoolId,
        status: 'PUBLISHED',
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        entries: {
          orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
          include: {
            subject: { select: { id: true, name: true, code: true } },
            teacher: {
              select: {
                user: { select: { firstName: true, lastName: true } },
              },
            },
            classroom: { select: { name: true, roomNumber: true } },
          },
        },
      },
    });

    return NextResponse.json({
      child,
      timetableStatus: timetable?.status || 'NOT_PUBLISHED',
      entries: (timetable?.entries || []).map((e) => ({
        id: e.id,
        dayOfWeek: e.dayOfWeek,
        periodIndex: e.periodIndex,
        startTime: e.startTime,
        endTime: e.endTime,
        isBreak: false,
        subjectName: e.subject?.name || 'Activity',
        subjectCode: e.subject?.code || null,
        teacherName: e.teacher?.user
          ? `${e.teacher.user.firstName} ${e.teacher.user.lastName}`
          : null,
        room: e.classroom?.roomNumber || e.roomNumber || null,
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/timetable]', error);
    return NextResponse.json({ error: error.message || 'Failed to load child timetable' }, { status: 500 });
  }
}
