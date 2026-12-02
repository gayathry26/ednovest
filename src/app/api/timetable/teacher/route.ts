import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  DEFAULT_BREAKS,
  DEFAULT_PERIOD_TIMES,
  DEFAULT_WORKING_DAYS,
  normalizeTime24,
  parseTimeToMinutes,
  safeParseBreaks,
  safeParsePeriods,
  safeParseWorkingDays,
} from '@/lib/timetable/validation';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
const TEACHER_ROLES = ['TEACHER', 'CLASS_TEACHER'];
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

function parseIsoDateUTC(dateStr?: string | null): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
    return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  }
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0));
}

function getMondayOfWeekUTC(date: Date): Date {
  const day = date.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(date.getTime());
  mon.setUTCDate(mon.getUTCDate() + diffToMon);
  mon.setUTCHours(0, 0, 0, 0);
  return mon;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * GET /api/timetable/teacher
 * Dynamically builds a teacher's consolidated personal timetable strictly from:
 *   1. Published Admin Class/Section Timetables (`timetable.status === 'PUBLISHED'`)
 *   2. Active Substitute Assignments overlapping the selected week
 *
 * Security:
 * - TEACHER / CLASS_TEACHER users can ONLY access their own timetable (derived from session `user.id`).
 * - Attempting to pass another `teacherId` or `userId` parameter returns 403 Forbidden.
 * - Never returns unpublished DRAFT or ARCHIVED timetable assignments.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = ADMIN_ROLES.includes(user.role);
    const isTeacher = TEACHER_ROLES.includes(user.role);
    if (!isTeacher && !isAdmin) {
      return NextResponse.json(
        { error: 'Forbidden: Only teachers or authorized school administrators can access teacher timetables.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const requestedYearId = searchParams.get('academicYearId');
    const requestedWeekStart = searchParams.get('weekStart');
    const requestedTeacherId = searchParams.get('teacherId');
    const requestedUserId = searchParams.get('userId');

    // Resolve teacher profile with strict ownership enforcement
    let teacher = null;
    if (isTeacher) {
      const ownTeacher = await prisma.teacherProfile.findUnique({
        where: { userId: user.id },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true, schoolId: true } },
          department: { select: { id: true, name: true } },
        },
      });

      // Explicitly block parameter tampering trying to inspect another teacher's timetable
      if (requestedUserId && requestedUserId !== user.id) {
        return NextResponse.json(
          { error: 'Forbidden: You cannot access another teacher’s personal timetable.' },
          { status: 403 }
        );
      }
      if (requestedTeacherId && (!ownTeacher || requestedTeacherId !== ownTeacher.id)) {
        return NextResponse.json(
          { error: 'Forbidden: You cannot access another teacher’s personal timetable.' },
          { status: 403 }
        );
      }
      teacher = ownTeacher;
    } else if (isAdmin) {
      teacher = requestedTeacherId
        ? await prisma.teacherProfile.findFirst({
            where: { id: requestedTeacherId, user: { schoolId } },
            include: {
              user: { select: { id: true, firstName: true, lastName: true, email: true, schoolId: true } },
              department: { select: { id: true, name: true } },
            },
          })
        : await prisma.teacherProfile.findFirst({
            where: { status: 'ACTIVE', user: { schoolId, isActive: true } },
            include: {
              user: { select: { id: true, firstName: true, lastName: true, email: true, schoolId: true } },
              department: { select: { id: true, name: true } },
            },
            orderBy: { user: { firstName: 'asc' } },
          });
    }

    if (!teacher) {
      return NextResponse.json(
        { error: 'No teacher profile linked to this account.' },
        { status: 404 }
      );
    }

    // Accessible academic years for this institution only
    const academicYears = await prisma.academicYear.findMany({
      where: { OR: [{ schoolId }, { schoolId: null }] },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });

    const activeYear =
      (requestedYearId && academicYears.find((y) => y.id === requestedYearId)) ||
      academicYears.find((y) => y.isCurrent) ||
      academicYears[0] ||
      null;

    if (!activeYear) {
      return NextResponse.json({
        teacher: {
          id: teacher.id,
          name: `${teacher.user.firstName} ${teacher.user.lastName}`.trim(),
          employeeCode: teacher.employeeCode,
          specialization: teacher.specialization,
          department: teacher.department?.name || 'Academics',
        },
        academicYears: [],
        selectedAcademicYearId: '',
        entries: [],
        notifications: [],
        message: 'No active academic year configured.',
      });
    }

    // Compute Monday..Saturday date boundaries for the requested week
    const baseDate = parseIsoDateUTC(requestedWeekStart);
    const weekStart = getMondayOfWeekUTC(baseDate);
    const weekEnd = new Date(weekStart.getTime());
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 5); // Saturday
    weekEnd.setUTCHours(23, 59, 59, 999);

    const weekDates: Record<string, string> = {};
    ALL_WEEK_DAYS.forEach((dayName, idx) => {
      const d = new Date(weekStart.getTime());
      d.setUTCDate(d.getUTCDate() + idx);
      weekDates[dayName] = toIsoDate(d);
    });

    // Fetch single source of truth in parallel:
    // 1. Regular published TimetableEntries across ALL classes & sections for this teacher
    // 2. Active SubstituteAssignments where this teacher is covering for someone during this week
    // 3. Active SubstituteAssignments where someone else is covering for this teacher during this week
    // 4. Recent Timetable / Substitution notifications for this teacher
    const [publishedEntries, subDutiesForMe, subsCoveringMe, notifications] = await Promise.all([
      prisma.timetableEntry.findMany({
        where: {
          teacherId: teacher.id,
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
              workingDaysJson: true,
              periodsJson: true,
              breaksJson: true,
            },
          },
        },
        orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
      }),
      prisma.substituteAssignment.findMany({
        where: {
          substituteTeacherId: teacher.id,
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
              timetable: { select: { status: true, periodsJson: true, breaksJson: true } },
            },
          },
        },
        orderBy: [{ date: 'asc' }, { periodIndex: 'asc' }],
      }),
      prisma.substituteAssignment.findMany({
        where: {
          absentTeacherId: teacher.id,
          date: { gte: weekStart, lte: weekEnd },
          status: { in: ['ASSIGNED', 'ACKNOWLEDGED'] },
        },
        include: {
          substituteTeacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
      }),
      prisma.notification.findMany({
        where: {
          userId: teacher.user.id,
          type: { in: ['TIMETABLE_UPDATE', 'SUBSTITUTE_ALERT'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    // Map periods covered by another teacher in this week (key: YYYY-MM-DD::sectionId::periodIndex)
    const coveredByMap = new Map<string, string>();
    for (const cov of subsCoveringMe) {
      const key = `${toIsoDate(cov.date)}::${cov.sectionId}::${cov.periodIndex}`;
      coveredByMap.set(
        key,
        `${cov.substituteTeacher.user.firstName} ${cov.substituteTeacher.user.lastName}`.trim()
      );
    }

    // Build unified period definitions across all classes this teacher teaches
    const periodMap = new Map<number, { index: number; label: string; start: string; end: string }>();
    for (const p of DEFAULT_PERIOD_TIMES) periodMap.set(p.index, p);

    const daySet = new Set<string>(ALL_WEEK_DAYS);
    let selectedBreaks = DEFAULT_BREAKS;

    for (const e of publishedEntries) {
      if (e.timetable?.periodsJson) {
        for (const p of safeParsePeriods(e.timetable.periodsJson)) {
          periodMap.set(p.index, p);
        }
      }
      if (e.timetable?.breaksJson) {
        const parsedBreaks = safeParseBreaks(e.timetable.breaksJson);
        if (parsedBreaks.length > 0) selectedBreaks = parsedBreaks;
      }
      if (e.timetable?.workingDaysJson) {
        for (const wd of safeParseWorkingDays(e.timetable.workingDaysJson)) {
          daySet.add(wd);
        }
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

    // Build consolidated entries list (Regular Published + Substitute Duties for this week)
    const consolidatedEntries: Array<{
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
      publishedAt: Date | null;
      isSubstituteDuty: boolean;
      substituteAssignmentId: string | null;
      substituteStatus: string | null;
      substituteReason: string | null;
      originalTeacherName: string | null;
      coveredByTeacherName: string | null;
    }> = [];

    for (const e of publishedEntries) {
      const slotDate = weekDates[e.dayOfWeek] || toIsoDate(weekStart);
      const covKey = `${slotDate}::${e.sectionId}::${e.periodIndex}`;
      consolidatedEntries.push({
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
        publishedAt: e.timetable?.publishedAt || null,
        isSubstituteDuty: false,
        substituteAssignmentId: null,
        substituteStatus: null,
        substituteReason: null,
        originalTeacherName: null,
        coveredByTeacherName: coveredByMap.get(covKey) || null,
      });
    }

    for (const sub of subDutiesForMe) {
      const subDateIso = toIsoDate(sub.date);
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

      const roomLabel = sub.timetableEntry?.classroom
        ? `${sub.timetableEntry.classroom.name} (${sub.timetableEntry.classroom.roomNumber})`
        : sub.timetableEntry?.roomNumber || sub.section.roomNo || 'Room TBA';

      consolidatedEntries.push({
        id: `sub-${sub.id}`,
        dayOfWeek: dayName,
        date: subDateIso,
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
        roomNumber: roomLabel,
        timetableVersion: 1,
        publishedAt: null,
        isSubstituteDuty: true,
        substituteAssignmentId: sub.id,
        substituteStatus: sub.status,
        substituteReason: sub.reason || 'Substitute Duty',
        originalTeacherName: `${sub.absentTeacher.user.firstName} ${sub.absentTeacher.user.lastName}`.trim(),
        coveredByTeacherName: null,
      });
    }

    const mergedPeriods = Array.from(periodMap.values()).sort((a, b) => a.index - b.index);

    // Compute Today's Live Teaching Summary (using local/server clock day)
    const now = new Date();
    const todayDayName = JS_DAY_TO_NAME[now.getDay()] || 'MONDAY';
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const todayAssigned = consolidatedEntries
      .filter((e) => e.dayOfWeek === todayDayName)
      .sort((a, b) => a.periodIndex - b.periodIndex);

    const todayTimeline = mergedPeriods.map((p) => {
      const assigned = todayAssigned.find((e) => e.periodIndex === p.index) || null;
      const sMin = parseTimeToMinutes(assigned?.startTime || p.start) ?? 0;
      const eMin = parseTimeToMinutes(assigned?.endTime || p.end) ?? 0;
      let state: 'COMPLETED' | 'CURRENT' | 'UPCOMING' = 'UPCOMING';
      if (nowMins >= eMin) state = 'COMPLETED';
      else if (nowMins >= sMin && nowMins < eMin) state = 'CURRENT';

      return {
        periodIndex: p.index,
        periodLabel: p.label,
        startTime: assigned?.startTime || p.start,
        endTime: assigned?.endTime || p.end,
        state,
        isFree: !assigned,
        entry: assigned,
      };
    });

    const assignedTodaySlots = todayTimeline.filter((t) => !t.isFree);
    const currentPeriod = todayTimeline.find((t) => t.state === 'CURRENT') || null;
    const nextUpcomingClass =
      assignedTodaySlots.find((t) => t.state === 'UPCOMING') || null;
    const completedPeriodsCount = assignedTodaySlots.filter((t) => t.state === 'COMPLETED').length;
    const remainingPeriodsCount = assignedTodaySlots.filter(
      (t) => t.state === 'UPCOMING' || t.state === 'CURRENT'
    ).length;
    const freePeriodsCount = todayTimeline.filter((t) => t.isFree).length;
    const todayClassrooms = Array.from(
      new Set(todayAssigned.map((e) => e.roomNumber).filter(Boolean))
    );

    // Distinct classes & subjects handled by this teacher across the week
    const distinctClasses = Array.from(
      new Set(consolidatedEntries.map((e) => `${e.className} - Section ${e.sectionName}`))
    );

    return NextResponse.json({
      teacher: {
        id: teacher.id,
        userId: teacher.user.id,
        name: `${teacher.user.firstName} ${teacher.user.lastName}`.trim(),
        email: teacher.user.email,
        employeeCode: teacher.employeeCode,
        specialization: teacher.specialization || 'Faculty',
        department: teacher.department?.name || 'Academics',
      },
      academicYears: academicYears.map((y) => ({
        id: y.id,
        name: y.name.replace(/\?/g, '-'),
        isCurrent: y.isCurrent,
      })),
      selectedAcademicYearId: activeYear.id,
      academicYearName: activeYear.name.replace(/\?/g, '-'),
      week: {
        start: toIsoDate(weekStart),
        end: toIsoDate(weekEnd),
        dates: weekDates,
      },
      workingDays: ALL_WEEK_DAYS.filter((d) => daySet.has(d)),
      periods: mergedPeriods,
      breaks: selectedBreaks,
      entries: consolidatedEntries,
      stats: {
        weeklyTotalClasses: consolidatedEntries.length,
        regularClassesCount: publishedEntries.length,
        substituteDutiesCount: subDutiesForMe.length,
        distinctClassesCount: distinctClasses.length,
        distinctClasses,
      },
      today: {
        dayOfWeek: todayDayName,
        date: toIsoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))),
        totalClassesToday: todayAssigned.length,
        completedPeriodsCount,
        remainingPeriodsCount,
        freePeriodsCount,
        currentPeriod,
        nextUpcomingClass,
        todayClassrooms,
        timeline: todayTimeline,
      },
      notifications: notifications.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        link: n.link,
        isRead: n.isRead,
        createdAt: n.createdAt,
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/timetable/teacher]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load teacher personal timetable' },
      { status: 500 }
    );
  }
}
