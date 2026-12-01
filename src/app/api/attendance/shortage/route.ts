import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import { getAttendanceShortageReport } from '@/services/attendance.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canAccessModule(user.role, 'ATTENDANCE') || ['STUDENT', 'PARENT'].includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const classId = searchParams.get('classId') || undefined;
    const sectionId = searchParams.get('sectionId') || undefined;
    const thresholdPercent = Number(searchParams.get('threshold') || 75);
    const periodFilter = searchParams.get('periodFilter') === 'ALL' ? 'ALL' : 'DAILY';

    const report = await getAttendanceShortageReport({
      classId,
      sectionId,
      thresholdPercent,
      periodFilter,
    });

    return NextResponse.json(report);
  } catch (error: any) {
    console.error('[GET /api/attendance/shortage]', error);
    return NextResponse.json({ error: error.message || 'Failed to compute shortage report' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER'].includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { studentIds, thresholdPercent = 75 } = await req.json();
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return NextResponse.json({ error: 'studentIds array is required' }, { status: 400 });
    }

    const report = await getAttendanceShortageReport({ thresholdPercent });
    const targeted = report.students.filter((s) => studentIds.includes(s.studentId));

    let sent = 0;
    for (const s of targeted) {
      if (!s.parentUserId) continue;
      await prisma.notification.create({
        data: {
          userId: s.parentUserId,
          title: `CBSE Attendance Shortage Notice (<${thresholdPercent}%): ${s.name}`,
          message: `Dear ${s.parentName || 'Parent'}, ${s.name} (${s.className}-${s.sectionName}) currently has ${s.attendancePercent}% attendance (${s.presentDays + s.lateDays}/${s.totalDays} days), below the ${thresholdPercent}% board requirement. ${s.daysNeeded} consecutive present day(s) are needed to meet compliance.`,
          type: 'ATTENDANCE',
          link: '/dashboard/parent-portal-v2',
        },
      });
      sent++;
    }

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'SEND_SHORTAGE_NOTICES',
      module: 'ATTENDANCE',
      newValue: JSON.stringify({ requested: studentIds.length, sent, thresholdPercent }),
    });

    return NextResponse.json({ success: true, sent });
  } catch (error: any) {
    console.error('[POST /api/attendance/shortage]', error);
    return NextResponse.json({ error: error.message || 'Failed to send shortage notices' }, { status: 500 });
  }
}
