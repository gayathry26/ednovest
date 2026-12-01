import { prisma } from '@/lib/db';

const WORKING_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;
const MAX_WEEKLY_PERIODS_NORM = 30;
const OPTIMAL_MIN_PERIODS = 18;
const MAX_DAILY_PERIODS_NORM = 6;

export interface TeacherWorkloadRow {
  teacherId: string;
  employeeId: string;
  name: string;
  email: string;
  department: string;
  specialization: string;
  plannedPeriodsPerWeek: number;
  scheduledPeriodsPerWeek: number;
  maxWeeklyLimit: number;
  utilizationPercent: number;
  dailyBreakdown: Record<string, number>;
  maxDayLoad: number;
  subjectsTaught: string[];
  classesHandled: string[];
  substitutionsThisMonth: number;
  loadStatus: 'OVERLOADED' | 'OPTIMAL' | 'UNDERUTILIZED' | 'UNASSIGNED';
}

export async function getTeacherWorkloadMatrix(academicYearId?: string) {
  const year = academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: academicYearId } })
    : await prisma.academicYear.findFirst({ where: { isCurrent: true } });

  if (!year) {
    throw new Error('No active academic year found.');
  }

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

  const [teachers, publishedEntries, allocations, monthSubs] = await Promise.all([
    prisma.teacherProfile.findMany({
      where: { status: 'ACTIVE', user: { isActive: true } },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
        department: { select: { name: true } },
      },
      orderBy: { user: { firstName: 'asc' } },
    }),
    prisma.timetableEntry.findMany({
      where: {
        academicYearId: year.id,
        timetable: { status: 'PUBLISHED' },
      },
      include: {
        subject: { select: { name: true } },
        section: { include: { class: { select: { name: true } } } },
      },
    }),
    prisma.teacherAllocation.findMany({
      where: { academicYearId: year.id },
      select: { teacherId: true, periodsPerWeek: true },
    }),
    prisma.substituteAssignment.findMany({
      where: {
        date: { gte: monthStart, lte: monthEnd },
        status: { not: 'CANCELLED' },
      },
      select: { substituteTeacherId: true },
    }),
  ]);

  const plannedMap = new Map<string, number>();
  for (const a of allocations) {
    plannedMap.set(a.teacherId, (plannedMap.get(a.teacherId) || 0) + (a.periodsPerWeek || 0));
  }

  const subCountMap = new Map<string, number>();
  for (const s of monthSubs) {
    subCountMap.set(s.substituteTeacherId, (subCountMap.get(s.substituteTeacherId) || 0) + 1);
  }

  const rows: TeacherWorkloadRow[] = teachers.map((t) => {
    const entries = publishedEntries.filter((e) => e.teacherId === t.id);
    const dailyBreakdown: Record<string, number> = {};
    for (const day of WORKING_DAYS) {
      dailyBreakdown[day] = entries.filter((e) => e.dayOfWeek === day).length;
    }

    const scheduledPeriodsPerWeek = entries.length;
    const maxDayLoad = Math.max(0, ...Object.values(dailyBreakdown));
    const plannedPeriodsPerWeek = plannedMap.get(t.id) || 0;
    const utilizationPercent = Math.round((scheduledPeriodsPerWeek / MAX_WEEKLY_PERIODS_NORM) * 100);

    const subjectsTaught = Array.from(new Set(entries.map((e) => e.subject.name))).sort();
    const classesHandled = Array.from(
      new Set(entries.map((e) => `${e.section.class.name}-${e.section.name}`))
    ).sort();

    let loadStatus: TeacherWorkloadRow['loadStatus'] = 'OPTIMAL';
    if (scheduledPeriodsPerWeek === 0) {
      loadStatus = 'UNASSIGNED';
    } else if (scheduledPeriodsPerWeek > MAX_WEEKLY_PERIODS_NORM || maxDayLoad > MAX_DAILY_PERIODS_NORM) {
      loadStatus = 'OVERLOADED';
    } else if (scheduledPeriodsPerWeek < OPTIMAL_MIN_PERIODS) {
      loadStatus = 'UNDERUTILIZED';
    }

    return {
      teacherId: t.id,
      employeeId: t.employeeCode,
      name: `${t.user.firstName} ${t.user.lastName}`,
      email: t.user.email,
      department: t.department?.name || 'General Faculty',
      specialization: t.specialization || 'General',
      plannedPeriodsPerWeek,
      scheduledPeriodsPerWeek,
      maxWeeklyLimit: MAX_WEEKLY_PERIODS_NORM,
      utilizationPercent,
      dailyBreakdown,
      maxDayLoad,
      subjectsTaught,
      classesHandled,
      substitutionsThisMonth: subCountMap.get(t.id) || 0,
      loadStatus,
    };
  });

  rows.sort((a, b) => b.scheduledPeriodsPerWeek - a.scheduledPeriodsPerWeek);

  const totalScheduledSlots = rows.reduce((sum, r) => sum + r.scheduledPeriodsPerWeek, 0);
  const avgPeriodsPerWeek =
    rows.length > 0 ? Number((totalScheduledSlots / rows.length).toFixed(1)) : 0;

  return {
    academicYear: { id: year.id, name: year.name },
    norms: {
      maxWeeklyPeriods: MAX_WEEKLY_PERIODS_NORM,
      optimalMinPeriods: OPTIMAL_MIN_PERIODS,
      maxDailyPeriods: MAX_DAILY_PERIODS_NORM,
    },
    summary: {
      totalTeachers: rows.length,
      totalScheduledSlots,
      avgPeriodsPerWeek,
      overloadedCount: rows.filter((r) => r.loadStatus === 'OVERLOADED').length,
      optimalCount: rows.filter((r) => r.loadStatus === 'OPTIMAL').length,
      underutilizedCount: rows.filter((r) => r.loadStatus === 'UNDERUTILIZED').length,
      unassignedCount: rows.filter((r) => r.loadStatus === 'UNASSIGNED').length,
    },
    teachers: rows,
  };
}
