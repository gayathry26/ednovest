import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/attendance
 * Strictly scoped to a verified linked child of the authenticated parent.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, 'parent.attendance.view', { studentId });
    if (auth.error) return auth.error;
    const { ctx, child } = auth;

    const [records, leaveApplications] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: { studentId: child!.id },
        orderBy: { date: 'desc' },
        take: 120,
        select: {
          id: true,
          date: true,
          status: true,
          remarks: true,
          periodIndex: true,
        },
      }),
      prisma.leaveRequest.findMany({
        where: { studentId: child!.id, parentId: ctx.parentProfile.id },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const present = records.filter((r) => r.status === 'PRESENT').length;
    const absent = records.filter((r) => r.status === 'ABSENT').length;
    const leave = records.filter((r) => r.status === 'LEAVE').length;
    const late = records.filter((r) => r.status === 'LATE').length;
    const percentage = records.length > 0 ? Math.round((present / records.length) * 100) : 0;

    return NextResponse.json({
      child,
      summary: { total: records.length, present, absent, leave, late, percentage },
      records: records.map((r) => ({
        ...r,
        date: r.date.toISOString().split('T')[0],
      })),
      leaveApplications,
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/attendance]', error);
    return NextResponse.json({ error: error.message || 'Failed to load child attendance' }, { status: 500 });
  }
}
