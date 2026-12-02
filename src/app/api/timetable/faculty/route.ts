import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  DEFAULT_BREAKS,
  DEFAULT_PERIOD_TIMES,
  normalizeTime24,
  safeParseBreaks,
  safeParsePeriods,
} from '@/lib/timetable/validation';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
const ALL_WEEK_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;
const JS_DAY_TO_NAME = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

function getCurrentWeekBoundsUTC() {
  const now = new Date();
  const utcToday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0));
  const dow = utcToday.getUTCDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const weekStart = new Date(utcToday.getTime());
  weekStart.setUTCDate(weekStart.getUTCDate() + diffToMon);
  const weekEnd = new Date(weekStart.getTime());
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 5);
  weekEnd.setUTCHours(23, 59, 59, 999);
  return { weekStart, weekEnd, now };
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * GET /api/timetable/faculty
 * Admin-only faculty-wise timetable view derived strictly from published class/section timetables
 * + active substitute duties. Never duplicates timetable data or exposes unpublished drafts as active.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only school administrators and principals can view faculty-wise timetables.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const requestedYearId = searchParams.get('academicYearId');
    const requestedTeacherId = searchParams.get('teacherId');
    const requestedDepartmentId = searchParams.get('departmentId') || '';

    const [academicYears, departments, allFaculty] = await Promise.all([
      prisma.academicYear.findMany({
        where: { OR: [{ schoolId }, { schoolId: null }] },
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      }),
      prisma.department.findMany({
        where: { OR: [{ schoolId }, { schoolId: null }] },
        orderBy: { name: 'asc' },
      }),
      prisma.teacherProfile.findMany({
        where: {
          status: 'ACTIVE',
          user: { isActive: true, OR: [{ schoolId }, { schoolId: null }] },
        },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
          department: { select: { id: true, name: true } },
        },
        orderBy: [{ user: { firstName: 'asc' } }, { user: { lastName: 'asc' } }],
      }),
    ]);

    const activeYear =
      (requestedYearId && academicYears.find((y) => y.id === requestedYearId)) ||
      academicYears.find((y) => y.isCurrent) ||
      academicYears[0] ||
      null;

    if (!activeYear) {
      return NextResponse.json({
        academicYears: [],
        departments: [],
        facultyList: [],
        selectedFaculty: null,
        entries: [],
        message: 'No active academic year configured.',
      });
    }

    // Count published teaching slots per teacher for this academic year (so selector shows live load)
    const publishedCountsRaw = await prisma.timetableEntry.groupBy({
      by: ['teacherId'],
      where: {
        academicYearId: activeYear.id,
        timetable: { schoolId, status: 'PUBLISHED' },
      },
      _count: { _all: true },
    });
    const pubCountByTeacher = new Map<string, number>();
    for (const row of publishedCountsRaw) {
      pubCountByTeacher.set(row.teacherId, row._count._all);
    }

    const filteredFaculty = requestedDepartmentId
      ? allFaculty.filter((f) => f.departmentId === requestedDepartmentId)
      : allFaculty;

    const facultyList = filteredFaculty.map((f) => ({
      id: f.id,
      employeeCode: f.employeeCode,
      name: `${f.user.firstName} ${f.user.lastName}`.trim(),
      email: f.user.email,
      designation: f.designation || 'Faculty',
      specialization: f.specialization || 'Academics',
      departmentId: f.departmentId || '',
      departmentName: f.department?.name || 'General Academics',
      publishedPeriodsCount: pubCountByTeacher.get(f.id) || 0,
    }));

    // Choose requested teacher if in filtered list, else prefer first teacher who has published slots, else first in list
    const selectedFaculty =
      (requestedTeacherId && facultyList.find((f) => f.id === requestedTeacherId)) ||
      facultyList.find((f) => f.publishedPeriodsCount > 0) ||
      facultyList[0] ||
      null;

    const { weekStart, weekEnd, now } = getCurrentWeekBoundsUTC();
    const todayDayOfWeek = JS_DAY_TO_NAME[now.getDay()] || 'MONDAY';

    const weekDates: Record<string, string> = {};
    ALL_WEEK_DAYS.forEach((dayName, idx) => {
      const d = new Date(weekStart.getTime());
      d.setUTCDate(d.getUTCDate() + idx);
      weekDates[dayName] = toIsoDate(d);
    });

    if (!selectedFaculty) {
      return NextResponse.json({
        academicYears: academicYears.map((y) => ({
          id: y.id,
          name: y.name.replace(/\?/g, '-'),
          isCurrent: y.isCurrent,
        })),
        selectedAcademicYearId: activeYear.id,
        academicYearName: activeYear.name.replace(/\?/g, '-'),
        departments: departments.map((d) => ({ id: d.id, name: d.name })),
        selectedDepartmentId: requestedDepartmentId,
        facultyList,
        selectedFaculty: null,
        statusInfo: {
          hasPublishedTimetable: false,
          publishedSlotsCount: 0,
          unpublishedDraftSlotsCount: 0,
          lastPublishedAt: null,
        },
        workingDays: [...ALL_WEEK_DAYS],
        periods: DEFAULT_PERIOD_TIMES,
        breaks: DEFAULT_BREAKS,
        week: { start: toIsoDate(weekStart), end: toIsoDate(weekEnd), dates: weekDates },
        todayDayOfWeek,
        entries: [],
        summary: {
          totalPeriodsPerWeek: 0,
          totalClassesHandled: 0,
          classesHandled: [],
          subjectsHandledCount: 0,
          subjectsHandled: [],
          sectionsHandledCount: 0,
          sectionsHandled: [],
          freePeriodsPerWeek: ALL_WEEK_DAYS.length * DEFAULT_PERIOD_TIMES.length,
          substituteDutiesCount: 0,
        },
      });
    }

    // Query strictly PUBLISHED TimetableEntries + Draft count + Active Substitute Duties in parallel
    const [publishedEntries, unpublishedDraftSlotsCount, subDuties, subsCoveringFaculty] =
      await Promise.all([
        prisma.timetableEntry.findMany({
          where: {
            teacherId: selectedFaculty.id,
            academicYearId: activeYear.id,
            timetable: {
              schoolId,
              status: 'PUBLISHED',
            },
          },
          include: {
            subject: true,
            classroom: true,
            section: { include: { class: true } },
            timetable: {
              select: {
                id: true,
                version: true,
                status: true,
                publishedAt: true,
                updatedAt: true,
                periodsJson: true,
                breaksJson: true,
              },
            },
          },
          orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
        }),
        prisma.timetableEntry.count({
          where: {
            teacherId: selectedFaculty.id,
            academicYearId: activeYear.id,
            timetable: {
              schoolId,
              status: 'DRAFT',
            },
          },
        }),
        prisma.substituteAssignment.findMany({
          where: {
            substituteTeacherId: selectedFaculty.id,
            date: { gte: weekStart, lte: weekEnd },
            status: { in: ['ASSIGNED', 'ACKNOWLEDGED'] },
          },
          include: {
            absentTeacher: { include: { user: { select: { firstName: true, lastName: true } } } },
            section: { include: { class: true } },
            subject: true,
            timetableEntry: {
              include: {
                classroom: true,
                subject: true,
              },
            },
          },
          orderBy: [{ date: 'asc' }, { periodIndex: 'asc' }],
        }),
        prisma.substituteAssignment.findMany({
          where: {
            absentTeacherId: selectedFaculty.id,
            date: { gte: weekStart, lte: weekEnd },
            status: { in: ['ASSIGNED', 'ACKNOWLEDGED'] },
          },
          include: {
            substituteTeacher: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        }),
      ]);

    const coveredMap = new Map<string, string>();
    for (const cov of subsCoveringFaculty) {
      const key = `${toIsoDate(cov.date)}::${cov.sectionId}::${cov.periodIndex}`;
      coveredMap.set(
        key,
        `${cov.substituteTeacher.user.firstName} ${cov.substituteTeacher.user.lastName}`.trim()
      );
    }

    // Merge configured periods & breaks across all published class timetables this faculty teaches
    const periodMap = new Map<number, { index: number; label: string; start: string; end: string }>();
    for (const p of DEFAULT_PERIOD_TIMES) periodMap.set(p.index, p);
    let selectedBreaks = DEFAULT_BREAKS;
    let lastPublishedAt: Date | null = null;

    for (const e of publishedEntries) {
      if (e.timetable?.publishedAt) {
        if (!lastPublishedAt || e.timetable.publishedAt > lastPublishedAt) {
          lastPublishedAt = e.timetable.publishedAt;
        }
      }
      if (e.timetable?.periodsJson) {
        for (const p of safeParsePeriods(e.timetable.periodsJson)) {
          periodMap.set(p.index, p);
        }
      }
      if (e.timetable?.breaksJson) {
        const parsed = safeParseBreaks(e.timetable.breaksJson);
        if (parsed.length > 0) selectedBreaks = parsed;
      }
      if (!periodMap.has(e.periodIndex)) {
        periodMap.set(e.periodIndex, {
          index: e.periodIndex,
          label: `Period ${e.periodIndex}`,
          start: normalizeTime24(e.startTime),
          end: normalizeTime24(e.endTime),
        });
      }
    }

    const entries: Array<{
      id: string;
      dayOfWeek: string;
      date: string;
      periodIndex: number;
      startTime: string;
      endTime: string;
      subjectId: string;
      subjectName: string;
      subjectCode: string;
      classId: string;
      className: string;
      sectionId: string;
      sectionName: string;
      classroomId: string | null;
      roomNumber: string;
      timetableVersion: number;
      isSubstituteDuty: boolean;
      originalTeacherName: string | null;
      coveredByTeacherName: string | null;
    }> = [];

    for (const e of publishedEntries) {
      const slotDate = weekDates[e.dayOfWeek] || toIsoDate(weekStart);
      const covKey = `${slotDate}::${e.sectionId}::${e.periodIndex}`;
      entries.push({
        id: e.id,
        dayOfWeek: e.dayOfWeek,
        date: slotDate,
        periodIndex: e.periodIndex,
        startTime: normalizeTime24(e.startTime),
        endTime: normalizeTime24(e.endTime),
        subjectId: e.subjectId,
        subjectName: e.subject?.name || 'Subject',
        subjectCode: e.subject?.code || '',
        classId: e.section.classId,
        className: e.section.class.name,
        sectionId: e.sectionId,
        sectionName: e.section.name,
        classroomId: e.classroomId || null,
        roomNumber: e.classroom
          ? `${e.classroom.name} (${e.classroom.roomNumber})`
          : e.roomNumber || 'Room TBA',
        timetableVersion: e.timetable?.version || 1,
        isSubstituteDuty: false,
        originalTeacherName: null,
        coveredByTeacherName: coveredMap.get(covKey) || null,
      });
    }

    for (const sub of subDuties) {
      const dayName = JS_DAY_TO_NAME[sub.date.getUTCDay()] || 'MONDAY';
      if (dayName === 'SUNDAY') continue;
      const refPeriod = periodMap.get(sub.periodIndex);
      const startTime = normalizeTime24(
        sub.timetableEntry?.startTime || refPeriod?.start || '08:30'
      );
      const endTime = normalizeTime24(
        sub.timetableEntry?.endTime || refPeriod?.end || '09:15'
      );
      if (!periodMap.has(sub.periodIndex)) {
        periodMap.set(sub.periodIndex, {
          index: sub.periodIndex,
          label: `Period ${sub.periodIndex}`,
          start: startTime,
          end: endTime,
        });
      }
      entries.push({
        id: `sub-${sub.id}`,
        dayOfWeek: dayName,
        date: toIsoDate(sub.date),
        periodIndex: sub.periodIndex,
        startTime,
        endTime,
        subjectId: sub.subjectId || sub.timetableEntry?.subjectId || '',
        subjectName: sub.subject?.name || sub.timetableEntry?.subject?.name || 'Substitute Class',
        subjectCode: sub.subject?.code || sub.timetableEntry?.subject?.code || '',
        classId: sub.section.classId,
        className: sub.section.class.name,
        sectionId: sub.sectionId,
        sectionName: sub.section.name,
        classroomId: sub.timetableEntry?.classroomId || null,
        roomNumber: sub.timetableEntry?.classroom
          ? `${sub.timetableEntry.classroom.name} (${sub.timetableEntry.classroom.roomNumber})`
          : sub.timetableEntry?.roomNumber || sub.section.roomNo || 'Room TBA',
        timetableVersion: 1,
        isSubstituteDuty: true,
        originalTeacherName: `${sub.absentTeacher.user.firstName} ${sub.absentTeacher.user.lastName}`.trim(),
        coveredByTeacherName: null,
      });
    }

    const mergedPeriods = Array.from(periodMap.values()).sort((a, b) => a.index - b.index);
    const workingDays = [...ALL_WEEK_DAYS];

    // Summary KPI calculations
    const classesHandled = Array.from(new Set(entries.map((e) => e.className)));
    const subjectsHandled = Array.from(new Set(entries.map((e) => e.subjectName)));
    const sectionsHandled = Array.from(
      new Set(entries.map((e) => `${e.className} – Section ${e.sectionName}`))
    );
    const totalWeeklySlots = workingDays.length * mergedPeriods.length;
    const occupiedUniqueKeys = new Set(entries.map((e) => `${e.dayOfWeek}::${e.periodIndex}`));
    const freePeriodsPerWeek = Math.max(0, totalWeeklySlots - occupiedUniqueKeys.size);

    return NextResponse.json({
      academicYears: academicYears.map((y) => ({
        id: y.id,
        name: y.name.replace(/\?/g, '-'),
        isCurrent: y.isCurrent,
      })),
      selectedAcademicYearId: activeYear.id,
      academicYearName: activeYear.name.replace(/\?/g, '-'),
      departments: departments.map((d) => ({ id: d.id, name: d.name })),
      selectedDepartmentId: requestedDepartmentId,
      facultyList,
      selectedFaculty,
      statusInfo: {
        hasPublishedTimetable: publishedEntries.length > 0,
        publishedSlotsCount: publishedEntries.length,
        unpublishedDraftSlotsCount,
        lastPublishedAt,
      },
      workingDays,
      periods: mergedPeriods,
      breaks: selectedBreaks,
      week: {
        start: toIsoDate(weekStart),
        end: toIsoDate(weekEnd),
        dates: weekDates,
      },
      todayDayOfWeek,
      entries,
      summary: {
        totalPeriodsPerWeek: entries.length,
        totalClassesHandled: classesHandled.length,
        classesHandled,
        subjectsHandledCount: subjectsHandled.length,
        subjectsHandled,
        sectionsHandledCount: sectionsHandled.length,
        sectionsHandled,
        freePeriodsPerWeek,
        substituteDutiesCount: subDuties.length,
      },
    });
  } catch (error: any) {
    console.error('[GET /api/timetable/faculty]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load faculty timetable' },
      { status: 500 }
    );
  }
}
