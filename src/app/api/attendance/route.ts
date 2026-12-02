import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import { verifySectionAccess } from '@/lib/classAdvisorGuard';
import { parseDateBounds } from '@/services/substitution.service';
import {
  getSectionPeriodsForDate,
  saveAttendanceBatchAtomic,
} from '@/services/attendance.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const sectionId = searchParams.get('sectionId');
    const dateStr = searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const periodParam = searchParams.get('periodIndex');
    const includePeriods = searchParams.get('includePeriods') === '1';

    if (user.role === 'TEACHER' && sectionId) {
      const access = await verifySectionAccess(user, sectionId);
      if (!access.authorized) {
        return NextResponse.json(
          { error: 'Forbidden: You are not authorized to view attendance for this section.' },
          { status: 403 }
        );
      }
    }

    const { start, end } = parseDateBounds(dateStr);

    const periodFilter =
      periodParam === null || periodParam === '' || periodParam === 'DAILY'
        ? null
        : periodParam === 'ALL'
        ? undefined
        : Number(periodParam);

    const records = await prisma.attendanceRecord.findMany({
      where: {
        sectionId: sectionId || undefined,
        date: { gte: start, lte: end },
        ...(periodFilter !== undefined ? { periodIndex: periodFilter } : {}),
      },
      include: {
        student: { include: { user: true } },
        section: { include: { class: true } },
        timetableEntry: { include: { subject: true } },
      },
      orderBy: [{ periodIndex: 'asc' }, { createdAt: 'asc' }],
    });

    const periodSchedule =
      includePeriods && sectionId
        ? await getSectionPeriodsForDate(sectionId, dateStr)
        : undefined;

    return NextResponse.json({
      records,
      ...(periodSchedule ? { periodSchedule } : {}),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!canAccessModule(user.role, 'ATTENDANCE') || ['STUDENT', 'PARENT'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Insufficient privileges to submit attendance' },
        { status: 403 }
      );
    }

    const {
      sectionId,
      dateStr,
      periodIndex = null,
      timetableEntryId = null,
      subjectId = null,
      notifyParents = true,
      records,
    } = await req.json();

    if (!sectionId || !records || !Array.isArray(records)) {
      return NextResponse.json({ error: 'Invalid attendance payload' }, { status: 400 });
    }

    if (user.role === 'TEACHER') {
      const access = await verifySectionAccess(user, sectionId);
      if (!access.authorized) {
        return NextResponse.json(
          { error: 'Forbidden: You are not authorized to mark attendance for this class section.' },
          { status: 403 }
        );
      }
    }

    const result = await saveAttendanceBatchAtomic({
      sectionId,
      dateStr: dateStr || new Date().toISOString().slice(0, 10),
      periodIndex,
      timetableEntryId,
      subjectId,
      notifyParents,
      source: 'MANUAL',
      records,
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: periodIndex ? 'MARK_PERIOD_ATTENDANCE' : 'BATCH_MARK_ATTENDANCE',
      module: 'ATTENDANCE',
      newValue: JSON.stringify({
        sectionId,
        date: result.date,
        periodIndex: result.periodIndex,
        count: result.count,
        absentCount: result.absentCount,
        notifiedParents: result.notifiedParents,
      }),
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error('Attendance error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
