import { prisma } from '@/lib/db';

const DAY_NAMES = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

export function parseDateBounds(dateStr: string) {
  const clean = (dateStr || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const [y, m, d] = clean.split('-').map((n) => parseInt(n, 10));
  const start = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 23, 59, 59, 999));
  const dayOfWeek = DAY_NAMES[start.getUTCDay()] || 'MONDAY';
  return { dateKey: clean, start, end, dayOfWeek };
}

export interface EligibleSubstituteCandidate {
  teacherId: string;
  employeeId: string;
  name: string;
  specialization: string;
  sameSubject: boolean;
  sameClass: boolean;
  dailyLoad: number;
  weeklyLoad: number;
  score: number;
  matchTags: string[];
}

export interface AffectedPeriodSlot {
  timetableEntryId: string;
  periodIndex: number;
  startTime: string;
  endTime: string;
  sectionId: string;
  className: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  roomLabel: string;
  absentTeacherId: string;
  absentTeacherName: string;
  absentReason: string;
  assignment: {
    id: string;
    substituteTeacherId: string;
    substituteTeacherName: string;
    status: string;
    reason: string | null;
  } | null;
  candidates: EligibleSubstituteCandidate[];
}

export async function getDailySubstitutionBoard(dateStr: string, academicYearId?: string) {
  const { dateKey, start, end, dayOfWeek } = parseDateBounds(dateStr);

  const year = academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: academicYearId } })
    : await prisma.academicYear.findFirst({ where: { isCurrent: true } });

  if (!year) {
    throw new Error('No active academic year found.');
  }

  const [
    allTeachers,
    staffAbsentRows,
    approvedLeaves,
    publishedEntriesAllWeek,
    existingSubs,
    allocations,
  ] = await Promise.all([
    prisma.teacherProfile.findMany({
      where: { status: 'ACTIVE', user: { isActive: true } },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        teacherSubjects: { select: { subjectId: true } },
      },
      orderBy: { user: { firstName: 'asc' } },
    }),
    prisma.staffAttendanceRecord.findMany({
      where: {
        teacherProfileId: { not: null },
        date: { gte: start, lte: end },
        status: { in: ['ABSENT', 'HALF_DAY', 'ON_DUTY'] },
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        teacherId: { not: null },
        status: 'APPROVED',
        startDate: { lte: end },
        endDate: { gte: start },
      },
    }),
    prisma.timetableEntry.findMany({
      where: {
        academicYearId: year.id,
        timetable: { status: 'PUBLISHED' },
      },
      include: {
        section: { include: { class: true } },
        subject: true,
        teacher: { include: { user: true } },
        classroom: true,
      },
      orderBy: [{ periodIndex: 'asc' }],
    }),
    prisma.substituteAssignment.findMany({
      where: {
        date: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
      },
      include: {
        absentTeacher: { include: { user: true } },
        substituteTeacher: { include: { user: true } },
        section: { include: { class: true } },
        subject: true,
      },
      orderBy: [{ periodIndex: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.teacherAllocation.findMany({
      where: { academicYearId: year.id },
      select: { teacherId: true, classId: true, sectionId: true, subjectId: true },
    }),
  ]);

  // Build absent teacher map (teacherId -> reason)
  const absentMap = new Map<string, string>();
  for (const row of staffAbsentRows) {
    if (row.teacherProfileId) {
      absentMap.set(row.teacherProfileId, `Attendance: ${row.status.replace('_', ' ')}`);
    }
  }
  for (const lv of approvedLeaves) {
    if (lv.teacherId && !absentMap.has(lv.teacherId)) {
      absentMap.set(lv.teacherId, `${lv.leaveType} Leave: ${lv.reason}`);
    }
  }

  // Weekly & daily load per teacher from PUBLISHED entries
  const weeklyLoadByTeacher = new Map<string, number>();
  const dailyLoadByTeacher = new Map<string, number>();
  const busyByPeriod = new Map<number, Set<string>>();

  const todayEntries = publishedEntriesAllWeek.filter((e) => e.dayOfWeek === dayOfWeek);

  for (const entry of publishedEntriesAllWeek) {
    weeklyLoadByTeacher.set(entry.teacherId, (weeklyLoadByTeacher.get(entry.teacherId) || 0) + 1);
  }

  for (const entry of todayEntries) {
    dailyLoadByTeacher.set(entry.teacherId, (dailyLoadByTeacher.get(entry.teacherId) || 0) + 1);
    if (!busyByPeriod.has(entry.periodIndex)) busyByPeriod.set(entry.periodIndex, new Set());
    busyByPeriod.get(entry.periodIndex)!.add(entry.teacherId);
  }

  // Also count existing active substitutions today as busy & contributing to daily load
  const subBusyByPeriod = new Map<number, Set<string>>();
  for (const sub of existingSubs) {
    dailyLoadByTeacher.set(
      sub.substituteTeacherId,
      (dailyLoadByTeacher.get(sub.substituteTeacherId) || 0) + 1
    );
    if (!subBusyByPeriod.has(sub.periodIndex)) subBusyByPeriod.set(sub.periodIndex, new Set());
    subBusyByPeriod.get(sub.periodIndex)!.add(sub.substituteTeacherId);
  }

  // Allocation lookup helpers
  const teacherSubjectSet = new Map<string, Set<string>>();
  const teacherClassSet = new Map<string, Set<string>>();
  for (const t of allTeachers) {
    teacherSubjectSet.set(
      t.id,
      new Set(t.teacherSubjects.map((ts) => ts.subjectId))
    );
    teacherClassSet.set(t.id, new Set());
  }
  for (const al of allocations) {
    if (al.subjectId) {
      if (!teacherSubjectSet.has(al.teacherId)) teacherSubjectSet.set(al.teacherId, new Set());
      teacherSubjectSet.get(al.teacherId)!.add(al.subjectId);
    }
    if (!teacherClassSet.has(al.teacherId)) teacherClassSet.set(al.teacherId, new Set());
    teacherClassSet.get(al.teacherId)!.add(al.classId);
  }

  // Build affected periods for all absent teachers today
  const affectedSlots: AffectedPeriodSlot[] = [];

  for (const entry of todayEntries) {
    if (!absentMap.has(entry.teacherId)) continue;

    const existing = existingSubs.find(
      (s) =>
        (s.timetableEntryId && s.timetableEntryId === entry.id) ||
        (s.absentTeacherId === entry.teacherId &&
          s.sectionId === entry.sectionId &&
          s.periodIndex === entry.periodIndex)
    );

    const periodBusy = busyByPeriod.get(entry.periodIndex) || new Set<string>();
    const periodSubBusy = subBusyByPeriod.get(entry.periodIndex) || new Set<string>();

    const candidates: EligibleSubstituteCandidate[] = [];
    for (const teacher of allTeachers) {
      if (teacher.id === entry.teacherId) continue;
      if (absentMap.has(teacher.id)) continue;
      if (periodBusy.has(teacher.id)) continue;
      // Allow currently assigned substitute to appear if editing, otherwise exclude busy substitutes
      if (periodSubBusy.has(teacher.id) && existing?.substituteTeacherId !== teacher.id) continue;

      const subjSet = teacherSubjectSet.get(teacher.id) || new Set<string>();
      const clsSet = teacherClassSet.get(teacher.id) || new Set<string>();

      const sameSubject =
        subjSet.has(entry.subjectId) ||
        (teacher.specialization || '').toLowerCase().includes(entry.subject.name.toLowerCase().split(' ')[0]);
      const sameClass = clsSet.has(entry.section.classId);
      const dailyLoad = dailyLoadByTeacher.get(teacher.id) || 0;
      const weeklyLoad = weeklyLoadByTeacher.get(teacher.id) || 0;

      // Deterministic rule-based scoring (higher is better)
      const score =
        (sameSubject ? 35 : 0) +
        (sameClass ? 20 : 0) +
        Math.max(0, 24 - dailyLoad * 4) +
        Math.max(0, 30 - weeklyLoad);

      const matchTags: string[] = [];
      if (sameSubject) matchTags.push('Subject Match');
      if (sameClass) matchTags.push('Class Familiar');
      matchTags.push(`${dailyLoad}p today`);
      matchTags.push(`${weeklyLoad}p/wk`);

      candidates.push({
        teacherId: teacher.id,
        employeeId: teacher.employeeCode,
        name: `${teacher.user.firstName} ${teacher.user.lastName}`,
        specialization: teacher.specialization || 'General',
        sameSubject,
        sameClass,
        dailyLoad,
        weeklyLoad,
        score,
        matchTags,
      });
    }

    candidates.sort((a, b) => b.score - a.score || a.dailyLoad - b.dailyLoad || a.weeklyLoad - b.weeklyLoad);

    affectedSlots.push({
      timetableEntryId: entry.id,
      periodIndex: entry.periodIndex,
      startTime: entry.startTime,
      endTime: entry.endTime,
      sectionId: entry.sectionId,
      className: entry.section.class.name,
      sectionName: entry.section.name,
      subjectId: entry.subjectId,
      subjectName: entry.subject.name,
      roomLabel: entry.classroom
        ? `${entry.classroom.roomNumber} (${entry.classroom.name})`
        : entry.roomNumber || 'Assigned Room',
      absentTeacherId: entry.teacherId,
      absentTeacherName: `${entry.teacher.user.firstName} ${entry.teacher.user.lastName}`,
      absentReason: absentMap.get(entry.teacherId) || 'Absent',
      assignment: existing
        ? {
            id: existing.id,
            substituteTeacherId: existing.substituteTeacherId,
            substituteTeacherName: `${existing.substituteTeacher.user.firstName} ${existing.substituteTeacher.user.lastName}`,
            status: existing.status,
            reason: existing.reason,
          }
        : null,
      candidates,
    });
  }

  const absentTeachers = allTeachers
    .filter((t) => absentMap.has(t.id))
    .map((t) => ({
      teacherId: t.id,
      employeeId: t.employeeCode,
      name: `${t.user.firstName} ${t.user.lastName}`,
      specialization: t.specialization || 'General',
      reason: absentMap.get(t.id) || 'Absent',
      affectedPeriods: affectedSlots.filter((s) => s.absentTeacherId === t.id).length,
      coveredPeriods: affectedSlots.filter((s) => s.absentTeacherId === t.id && s.assignment !== null).length,
    }));

  const activeTeachers = allTeachers.map((t) => ({
    teacherId: t.id,
    employeeId: t.employeeCode,
    name: `${t.user.firstName} ${t.user.lastName}`,
    specialization: t.specialization || 'General',
    isAbsent: absentMap.has(t.id),
    periodsToday: todayEntries.filter((e) => e.teacherId === t.id).length,
  }));

  return {
    date: dateKey,
    dayOfWeek,
    academicYear: { id: year.id, name: year.name },
    summary: {
      absentTeacherCount: absentTeachers.length,
      affectedSlotCount: affectedSlots.length,
      coveredSlotCount: affectedSlots.filter((s) => s.assignment !== null).length,
      uncoveredSlotCount: affectedSlots.filter((s) => s.assignment === null).length,
    },
    absentTeachers,
    affectedSlots,
    assignments: existingSubs.map((s) => ({
      id: s.id,
      date: dateKey,
      periodIndex: s.periodIndex,
      status: s.status,
      reason: s.reason,
      absentTeacherId: s.absentTeacherId,
      absentTeacherName: `${s.absentTeacher.user.firstName} ${s.absentTeacher.user.lastName}`,
      substituteTeacherId: s.substituteTeacherId,
      substituteTeacherName: `${s.substituteTeacher.user.firstName} ${s.substituteTeacher.user.lastName}`,
      className: s.section.class.name,
      sectionName: s.section.name,
      subjectName: s.subject?.name || 'Scheduled Subject',
    })),
    activeTeachers,
  };
}

export async function assignSubstituteAtomic(params: {
  dateStr: string;
  timetableEntryId: string;
  substituteTeacherId: string;
  reason?: string;
  assignedById: string;
}) {
  const { dateKey, start, end, dayOfWeek } = parseDateBounds(params.dateStr);

  return prisma.$transaction(async (tx) => {
    const entry = await tx.timetableEntry.findUnique({
      where: { id: params.timetableEntryId },
      include: {
        timetable: true,
        section: { include: { class: true } },
        subject: true,
        teacher: { include: { user: true } },
      },
    });

    if (!entry || entry.timetable?.status !== 'PUBLISHED') {
      throw new Error('Selected period does not belong to an active published timetable.');
    }
    if (entry.dayOfWeek !== dayOfWeek) {
      throw new Error(`Timetable slot is for ${entry.dayOfWeek}, not ${dayOfWeek}.`);
    }
    if (params.substituteTeacherId === entry.teacherId) {
      throw new Error('Substitute teacher cannot be the same as the absent teacher.');
    }

    const subTeacher = await tx.teacherProfile.findUnique({
      where: { id: params.substituteTeacherId },
      include: { user: true },
    });
    if (!subTeacher || subTeacher.status !== 'ACTIVE' || !subTeacher.user.isActive) {
      throw new Error('Selected substitute teacher is not active.');
    }

    // Verify substitute teacher is not absent or on approved leave on this date
    const [subAbsent, subLeave] = await Promise.all([
      tx.staffAttendanceRecord.findFirst({
        where: {
          teacherProfileId: subTeacher.id,
          date: { gte: start, lte: end },
          status: { in: ['ABSENT', 'HALF_DAY', 'ON_DUTY'] },
        },
      }),
      tx.leaveRequest.findFirst({
        where: {
          teacherId: subTeacher.id,
          status: 'APPROVED',
          startDate: { lte: end },
          endDate: { gte: start },
        },
      }),
    ]);
    if (subAbsent || subLeave) {
      throw new Error(`${subTeacher.user.firstName} ${subTeacher.user.lastName} is marked absent/on leave on ${dateKey}.`);
    }

    // Verify substitute teacher does not teach another published period at this exact slot
    const regularClash = await tx.timetableEntry.findFirst({
      where: {
        academicYearId: entry.academicYearId,
        dayOfWeek,
        periodIndex: entry.periodIndex,
        teacherId: subTeacher.id,
        timetable: { status: 'PUBLISHED' },
      },
      include: { section: { include: { class: true } } },
    });
    if (regularClash) {
      throw new Error(
        `${subTeacher.user.firstName} ${subTeacher.user.lastName} is already teaching ${regularClash.section.class.name}-${regularClash.section.name} in Period ${entry.periodIndex}.`
      );
    }

    // Verify substitute teacher does not already hold another substitution at the same date & period
    const subClash = await tx.substituteAssignment.findFirst({
      where: {
        substituteTeacherId: subTeacher.id,
        date: { gte: start, lte: end },
        periodIndex: entry.periodIndex,
        status: { not: 'CANCELLED' },
        NOT: {
          AND: [
            { absentTeacherId: entry.teacherId },
            { sectionId: entry.sectionId },
            { periodIndex: entry.periodIndex },
          ],
        },
      },
    });
    if (subClash) {
      throw new Error(
        `${subTeacher.user.firstName} ${subTeacher.user.lastName} is already assigned another substitution in Period ${entry.periodIndex} on ${dateKey}.`
      );
    }

    // Upsert substitution for this slot on this date
    const existingSlotSub = await tx.substituteAssignment.findFirst({
      where: {
        absentTeacherId: entry.teacherId,
        sectionId: entry.sectionId,
        periodIndex: entry.periodIndex,
        date: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
      },
    });

    const saved = existingSlotSub
      ? await tx.substituteAssignment.update({
          where: { id: existingSlotSub.id },
          data: {
            substituteTeacherId: subTeacher.id,
            timetableEntryId: entry.id,
            academicYearId: entry.academicYearId,
            subjectId: entry.subjectId,
            reason: params.reason || existingSlotSub.reason || 'Teacher absence coverage',
            assignedById: params.assignedById,
            status: 'ASSIGNED',
          },
        })
      : await tx.substituteAssignment.create({
          data: {
            absentTeacherId: entry.teacherId,
            substituteTeacherId: subTeacher.id,
            sectionId: entry.sectionId,
            timetableEntryId: entry.id,
            academicYearId: entry.academicYearId,
            subjectId: entry.subjectId,
            periodIndex: entry.periodIndex,
            date: start,
            status: 'ASSIGNED',
            reason: params.reason || 'Teacher absence coverage',
            assignedById: params.assignedById,
          },
        });

    // Notify substitute teacher in-app
    await tx.notification.create({
      data: {
        userId: subTeacher.user.id,
        title: `Substitution Assigned: ${entry.section.class.name}-${entry.section.name} (P${entry.periodIndex})`,
        message: `You have been assigned to cover ${entry.subject.name} for ${entry.teacher.user.firstName} ${entry.teacher.user.lastName} in ${entry.section.class.name}-${entry.section.name} on ${dateKey} (Period ${entry.periodIndex}, ${entry.startTime}–${entry.endTime}).`,
        type: 'ACADEMIC',
        link: '/dashboard/timetable',
      },
    });

    return saved;
  });
}

export async function markTeacherAbsentForDate(params: {
  teacherProfileId: string;
  dateStr: string;
  status?: 'ABSENT' | 'HALF_DAY' | 'ON_DUTY' | 'PRESENT';
}) {
  const { start, end } = parseDateBounds(params.dateStr);
  const status = params.status || 'ABSENT';

  const teacher = await prisma.teacherProfile.findUnique({ where: { id: params.teacherProfileId } });
  if (!teacher) throw new Error('Teacher profile not found.');

  const existing = await prisma.staffAttendanceRecord.findFirst({
    where: {
      teacherProfileId: params.teacherProfileId,
      date: { gte: start, lte: end },
    },
  });

  if (existing) {
    return prisma.staffAttendanceRecord.update({
      where: { id: existing.id },
      data: { status },
    });
  }

  return prisma.staffAttendanceRecord.create({
    data: {
      teacherProfileId: params.teacherProfileId,
      date: start,
      status,
      checkInTime: status === 'ABSENT' ? null : '08:15 AM',
      checkOutTime: status === 'ABSENT' ? null : '03:30 PM',
    },
  });
}
