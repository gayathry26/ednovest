import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { ApiError, apiOk, handleApiError, requireAuth } from '@/lib/api/foundation';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (['STUDENT', 'PARENT'].includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Monthly class registers are restricted to faculty and administration.');
    }

    const { searchParams } = new URL(req.url);
    const sectionId = searchParams.get('sectionId') || '';
    const monthParam = searchParams.get('month') || new Date().toISOString().slice(0, 7); // YYYY-MM
    const subjectId = searchParams.get('subjectId') || undefined;

    if (!sectionId) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'sectionId is required.');
    }

    const [yStr, mStr] = monthParam.split('-');
    const year = parseInt(yStr, 10) || new Date().getFullYear();
    const month = parseInt(mStr, 10) || new Date().getMonth() + 1;

    const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const [section, enrollments, records] = await Promise.all([
      prisma.section.findUnique({
        where: { id: sectionId },
        include: { class: true },
      }),
      prisma.studentEnrollment.findMany({
        where: { sectionId, status: 'ACTIVE' },
        include: {
          student: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { student: { rollNumber: 'asc' } },
      }),
      prisma.attendanceRecord.findMany({
        where: {
          sectionId,
          date: { gte: monthStart, lte: monthEnd },
          ...(subjectId ? { subjectId } : { periodIndex: null }),
        },
        orderBy: { date: 'asc' },
      }),
    ]);

    if (!section) throw new ApiError(404, 'NOT_FOUND', 'Section not found.');

    const recordedDates = Array.from(
      new Set(records.map((r) => r.date.toISOString().slice(0, 10)))
    ).sort();

    const rows = enrollments.map((en) => {
      const stRecords = records.filter((r) => r.studentId === en.studentId);
      const dailyMap: Record<string, string> = {};
      let present = 0;
      let absent = 0;
      let late = 0;
      let leave = 0;

      for (const r of stRecords) {
        const key = r.date.toISOString().slice(0, 10);
        dailyMap[key] = r.status;
        if (r.status === 'PRESENT') present++;
        else if (r.status === 'ABSENT') absent++;
        else if (r.status === 'LATE') late++;
        else if (r.status === 'LEAVE') leave++;
      }

      const total = stRecords.length;
      const pct = total > 0 ? Number((((present + late) / total) * 100).toFixed(1)) : 100;

      return {
        studentId: en.studentId,
        admissionNumber: en.student.admissionNumber,
        rollNumber: en.student.rollNumber || '-',
        name: `${en.student.user.firstName} ${en.student.user.lastName}`,
        dailyMap,
        present,
        absent,
        late,
        leave,
        totalRecorded: total,
        attendancePercent: pct,
      };
    });

    const avgPercent =
      rows.length > 0
        ? Number((rows.reduce((s, r) => s + r.attendancePercent, 0) / rows.length).toFixed(1))
        : 0;

    return apiOk({
      month: `${year}-${String(month).padStart(2, '0')}`,
      section: { id: section.id, name: section.name, className: section.class.name },
      subjectId: subjectId || null,
      recordedDates,
      summary: {
        studentCount: rows.length,
        recordedWorkingDays: recordedDates.length,
        averageAttendancePercent: avgPercent,
        below75Count: rows.filter((r) => r.totalRecorded > 0 && r.attendancePercent < 75).length,
      },
      students: rows,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/attendance/monthly');
  }
}
