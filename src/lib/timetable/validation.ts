import { prisma } from '@/lib/db';

export const VALID_DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

export type DayOfWeek = (typeof VALID_DAYS)[number];

export interface TimetableBreak {
  afterPeriod: number;
  label: string;
  startTime: string;
  endTime: string;
}

export interface TimetablePeriod {
  index: number;
  label: string;
  start: string;
  end: string;
}

export const DEFAULT_WORKING_DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
];

export const DEFAULT_BREAKS: TimetableBreak[] = [
  { afterPeriod: 2, label: 'Morning Break', startTime: '10:00', endTime: '10:15' },
  { afterPeriod: 4, label: 'Lunch Break', startTime: '11:45', endTime: '12:15' },
];

export const DEFAULT_PERIOD_TIMES: TimetablePeriod[] = [
  { index: 1, label: 'Period 1', start: '08:30', end: '09:15' },
  { index: 2, label: 'Period 2', start: '09:15', end: '10:00' },
  { index: 3, label: 'Period 3', start: '10:15', end: '11:00' },
  { index: 4, label: 'Period 4', start: '11:00', end: '11:45' },
  { index: 5, label: 'Period 5', start: '12:15', end: '13:00' },
  { index: 6, label: 'Period 6', start: '13:00', end: '13:45' },
];

export interface TimetableConflict {
  code:
    | 'MISSING_FIELD'
    | 'INVALID_TIME'
    | 'TIME_OVERLAP'
    | 'TEACHER_CLASH'
    | 'ROOM_CLASH'
    | 'TEACHER_INACTIVE'
    | 'TEACHER_INELIGIBLE'
    | 'SUBJECT_CURRICULUM'
    | 'DUPLICATE_PERIOD'
    | 'INVALID_SECTION'
    | 'INVALID_YEAR';
  dayOfWeek?: string;
  periodIndex?: number;
  message: string;
  conflictingSection?: string;
}

/**
 * Converts "HH:MM" (24h) or "hh:mm" (school hours) into minutes from midnight.
 * Note: handles legacy 12h afternoon values like "01:00" / "01:45" as 13:00 / 13:45
 * when hour is between 1 and 6 so legacy rows never cause false overlap errors.
 */
export function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();

  if (mins < 0 || mins > 59) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  } else {
    if (hours < 0 || hours > 23) return null;
    // Normalize school afternoon legacy strings like "01:00" -> 13:00
    if (hours >= 1 && hours <= 6) hours += 12;
  }
  return hours * 60 + mins;
}

export function normalizeTime24(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function timesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function safeParseWorkingDays(json?: string | null): DayOfWeek[] {
  try {
    const arr = JSON.parse(json || '[]');
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.filter((d) => VALID_DAYS.includes(d)) as DayOfWeek[];
    }
  } catch {}
  return DEFAULT_WORKING_DAYS;
}

export function safeParseBreaks(json?: string | null): TimetableBreak[] {
  try {
    const arr = JSON.parse(json || '[]');
    if (Array.isArray(arr)) return arr;
  } catch {}
  return DEFAULT_BREAKS;
}

export function safeParsePeriods(json?: string | null): TimetablePeriod[] {
  try {
    const arr = JSON.parse(json || '[]');
    if (Array.isArray(arr) && arr.length > 0) {
      return arr
        .map((p: any, idx: number) => ({
          index: Number(p.index) || idx + 1,
          label: String(p.label || `Period ${Number(p.index) || idx + 1}`).trim(),
          start: normalizeTime24(String(p.start || '08:30')),
          end: normalizeTime24(String(p.end || '09:15')),
        }))
        .sort((a, b) => a.index - b.index);
    }
  } catch {}
  return DEFAULT_PERIOD_TIMES;
}

/**
 * Validates custom period schedule definitions:
 * - Between 1 and 12 periods
 * - Every period has valid start < end
 * - No two periods overlap in time
 */
export function validatePeriodDefinitions(periods: TimetablePeriod[]): TimetableConflict[] {
  const conflicts: TimetableConflict[] = [];
  if (!Array.isArray(periods) || periods.length === 0) {
    conflicts.push({
      code: 'MISSING_FIELD',
      message: 'At least 1 period is required in a timetable.',
    });
    return conflicts;
  }
  if (periods.length > 12) {
    conflicts.push({
      code: 'INVALID_TIME',
      message: 'A maximum of 12 periods per day is supported.',
    });
    return conflicts;
  }

  const parsed: Array<{ index: number; label: string; startMin: number; endMin: number; start: string; end: string }> = [];
  for (const p of periods) {
    const s = parseTimeToMinutes(p.start);
    const e = parseTimeToMinutes(p.end);
    if (s === null || e === null || s >= e) {
      conflicts.push({
        code: 'INVALID_TIME',
        periodIndex: p.index,
        message: `${p.label || `Period ${p.index}`}: Start time (${p.start}) must be earlier than end time (${p.end}).`,
      });
      continue;
    }
    parsed.push({ index: p.index, label: p.label, startMin: s, endMin: e, start: p.start, end: p.end });
  }

  for (let i = 0; i < parsed.length; i++) {
    for (let j = i + 1; j < parsed.length; j++) {
      if (timesOverlap(parsed[i].startMin, parsed[i].endMin, parsed[j].startMin, parsed[j].endMin)) {
        conflicts.push({
          code: 'TIME_OVERLAP',
          periodIndex: parsed[j].index,
          message: `Period definition overlap: ${parsed[i].label} (${formatTime12h(parsed[i].start)}–${formatTime12h(parsed[i].end)}) overlaps with ${parsed[j].label} (${formatTime12h(parsed[j].start)}–${formatTime12h(parsed[j].end)}).`,
        });
      }
    }
  }

  return conflicts;
}

export interface SlotValidationInput {
  schoolId: string;
  academicYearId: string;
  sectionId: string;
  timetableId?: string | null;
  subjectId: string;
  teacherId: string;
  dayOfWeek: string;
  periodIndex: number;
  startTime: string;
  endTime: string;
  roomNumber?: string | null;
}

/**
 * Validates a single timetable slot against ALL rules:
 * 1. Mandatory fields & valid time window
 * 2. Academic year & section validity + school isolation
 * 3. Subject curriculum match (when class has mapped subjects)
 * 4. Teacher active & subject eligibility check
 * 5. No time overlap with other periods in the same timetable on the same day
 * 6. Teacher clash across OTHER sections' active timetables (same period or overlapping time)
 * 7. Classroom clash across OTHER sections' active timetables (same period or overlapping time)
 */
export async function validateTimetableSlot(
  input: SlotValidationInput,
  siblingEntriesOverride?: Array<{
    periodIndex: number;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
  }>
): Promise<TimetableConflict[]> {
  const conflicts: TimetableConflict[] = [];
  const {
    schoolId,
    academicYearId,
    sectionId,
    timetableId,
    subjectId,
    teacherId,
    dayOfWeek,
    periodIndex,
    startTime,
    endTime,
    roomNumber,
  } = input;

  // 1. Mandatory fields
  if (!academicYearId || !sectionId || !subjectId || !teacherId || !dayOfWeek || !periodIndex) {
    conflicts.push({
      code: 'MISSING_FIELD',
      dayOfWeek,
      periodIndex,
      message: 'Academic year, section, subject, teacher, day, and period are all mandatory.',
    });
    return conflicts;
  }

  if (!VALID_DAYS.includes(dayOfWeek as DayOfWeek)) {
    conflicts.push({
      code: 'MISSING_FIELD',
      dayOfWeek,
      periodIndex,
      message: `Invalid day "${dayOfWeek}". Must be MONDAY through SATURDAY.`,
    });
    return conflicts;
  }

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin === null || endMin === null || startMin >= endMin) {
    conflicts.push({
      code: 'INVALID_TIME',
      dayOfWeek,
      periodIndex,
      message: `Invalid period timing (${startTime} – ${endTime}). Start time must be strictly earlier than end time.`,
    });
    return conflicts;
  }

  // 2. Validate Academic Year, Section, Subject, Teacher in parallel
  const [year, section, subject, teacher] = await Promise.all([
    prisma.academicYear.findUnique({ where: { id: academicYearId } }),
    prisma.section.findUnique({
      where: { id: sectionId },
      include: { class: { include: { subjects: true } } },
    }),
    prisma.subject.findUnique({ where: { id: subjectId } }),
    prisma.teacherProfile.findUnique({
      where: { id: teacherId },
      include: {
        user: true,
        teacherSubjects: { include: { subject: true } },
      },
    }),
  ]);

  if (!year || (year.schoolId && year.schoolId !== schoolId)) {
    conflicts.push({
      code: 'INVALID_YEAR',
      dayOfWeek,
      periodIndex,
      message: 'Selected Academic Year is invalid or does not belong to your institution.',
    });
    return conflicts;
  }

  if (!section || !section.isActive || (section.class.schoolId && section.class.schoolId !== schoolId)) {
    conflicts.push({
      code: 'INVALID_SECTION',
      dayOfWeek,
      periodIndex,
      message: 'Selected Class & Section is invalid, inactive, or outside your institution.',
    });
    return conflicts;
  }

  if (!subject) {
    conflicts.push({
      code: 'SUBJECT_CURRICULUM',
      dayOfWeek,
      periodIndex,
      message: 'Selected subject does not exist.',
    });
    return conflicts;
  }

  // 3. Subject belongs to class curriculum (where applicable: if this class has dedicated subjects)
  const classSubjects = section.class.subjects || [];
  if (classSubjects.length > 0) {
    const matchesByIdOrName = classSubjects.some(
      (cs) => cs.id === subject.id || cs.name.toLowerCase() === subject.name.toLowerCase()
    );
    if (!matchesByIdOrName) {
      conflicts.push({
        code: 'SUBJECT_CURRICULUM',
        dayOfWeek,
        periodIndex,
        message: `Subject "${subject.name}" is not mapped to ${section.class.name}'s curriculum.`,
      });
    }
  }

  // 4. Teacher active & eligible check
  if (!teacher || !teacher.user) {
    conflicts.push({
      code: 'TEACHER_INACTIVE',
      dayOfWeek,
      periodIndex,
      message: 'Selected teacher record was not found.',
    });
    return conflicts;
  }

  if (!teacher.user.isActive) {
    conflicts.push({
      code: 'TEACHER_INACTIVE',
      dayOfWeek,
      periodIndex,
      message: `Teacher ${teacher.user.firstName} ${teacher.user.lastName} is currently inactive and cannot be assigned.`,
    });
  }

  // Check subject eligibility only when teacher has explicit TeacherSubject mappings AND another active teacher covers this subject
  if (teacher.teacherSubjects.length > 0) {
    const eligible = teacher.teacherSubjects.some(
      (ts) =>
        ts.subjectId === subject.id ||
        ts.subject.name.toLowerCase() === subject.name.toLowerCase()
    );
    // Allow teachers whose specialization mentions "All" or if no other teacher is explicitly mapped to this subject
    if (!eligible) {
      const otherEligibleCount = await prisma.teacherSubject.count({
        where: {
          subject: { name: subject.name },
          teacher: { user: { isActive: true } },
        },
      });
      if (otherEligibleCount > 0) {
        const eligibleNames = Array.from(
          new Set(teacher.teacherSubjects.map((ts) => ts.subject.name))
        ).join(', ');
        conflicts.push({
          code: 'TEACHER_INELIGIBLE',
          dayOfWeek,
          periodIndex,
          message: `Teacher ${teacher.user.firstName} ${teacher.user.lastName} is mapped for [${eligibleNames}] and is not eligible for "${subject.name}".`,
        });
      }
    }
  }

  // 5. Same-timetable period time overlap check
  const siblingEntries =
    siblingEntriesOverride ??
    (timetableId
      ? await prisma.timetableEntry.findMany({
          where: { timetableId, dayOfWeek },
          select: { periodIndex: true, dayOfWeek: true, startTime: true, endTime: true },
        })
      : []);

  for (const sib of siblingEntries) {
    if (sib.dayOfWeek !== dayOfWeek || sib.periodIndex === Number(periodIndex)) continue;
    const sStart = parseTimeToMinutes(sib.startTime);
    const sEnd = parseTimeToMinutes(sib.endTime);
    if (sStart !== null && sEnd !== null && timesOverlap(startMin, endMin, sStart, sEnd)) {
      conflicts.push({
        code: 'TIME_OVERLAP',
        dayOfWeek,
        periodIndex,
        message: `Time overlap on ${dayOfWeek}: Period ${periodIndex} (${formatTime12h(startTime)}–${formatTime12h(endTime)}) overlaps with Period ${sib.periodIndex} (${formatTime12h(sib.startTime)}–${formatTime12h(sib.endTime)}).`,
      });
    }
  }

  // 6 & 7. Cross-section Teacher Clash & Classroom Clash
  // Compare against OTHER sections' active timetables (PUBLISHED or DRAFT, excluding ARCHIVED)
  // in the same academic year & institution.
  const otherSectionEntries = await prisma.timetableEntry.findMany({
    where: {
      academicYearId,
      dayOfWeek,
      sectionId: { not: sectionId },
      timetable: {
        schoolId,
        status: { in: ['PUBLISHED', 'DRAFT'] },
      },
    },
    include: {
      section: { include: { class: true } },
      teacher: { include: { user: true } },
      subject: true,
      timetable: { select: { id: true, status: true, version: true } },
    },
  });

  // Deduplicate by other section: if another section has BOTH a PUBLISHED and a newer DRAFT,
  // check against its PUBLISHED version (and if only DRAFT exists, check against that DRAFT)
  // so archived/superseded drafts don't cause phantom conflicts.
  const relevantOtherEntries = otherSectionEntries.filter((e) => {
    const secHasPublished = otherSectionEntries.some(
      (o) => o.sectionId === e.sectionId && o.timetable?.status === 'PUBLISHED'
    );
    if (secHasPublished) return e.timetable?.status === 'PUBLISHED';
    return true;
  });

  const cleanRoom = roomNumber?.trim().toLowerCase() || '';

  for (const other of relevantOtherEntries) {
    const oStart = parseTimeToMinutes(other.startTime);
    const oEnd = parseTimeToMinutes(other.endTime);
    const samePeriod = other.periodIndex === Number(periodIndex);
    const overlapsTime =
      oStart !== null && oEnd !== null && timesOverlap(startMin, endMin, oStart, oEnd);

    if (!samePeriod && !overlapsTime) continue;

    const otherLabel = `${other.section.class.name} – Section ${other.section.name}`;

    // Teacher clash
    if (other.teacherId === teacherId) {
      conflicts.push({
        code: 'TEACHER_CLASH',
        dayOfWeek,
        periodIndex,
        conflictingSection: otherLabel,
        message: `Teacher clash: ${teacher.user.firstName} ${teacher.user.lastName} is already assigned to ${otherLabel} (${other.subject.name}) on ${dayOfWeek} during Period ${other.periodIndex} (${formatTime12h(other.startTime)}–${formatTime12h(other.endTime)}).`,
      });
    }

    // Classroom clash
    const otherRoom = other.roomNumber?.trim().toLowerCase() || '';
    if (cleanRoom && otherRoom && cleanRoom === otherRoom) {
      conflicts.push({
        code: 'ROOM_CLASH',
        dayOfWeek,
        periodIndex,
        conflictingSection: otherLabel,
        message: `Classroom clash: "${roomNumber?.trim()}" is already occupied by ${otherLabel} (${other.subject.name}) on ${dayOfWeek} during Period ${other.periodIndex} (${formatTime12h(other.startTime)}–${formatTime12h(other.endTime)}).`,
      });
    }
  }

  return conflicts;
}

/**
 * Validates an entire timetable before publishing.
 * Ensures at least 1 period is assigned, no duplicate periods, no overlaps, and zero cross-section clashes.
 */
export async function validateTimetableForPublish(timetableId: string, schoolId: string) {
  const tt = await prisma.timetable.findUnique({
    where: { id: timetableId },
    include: {
      entries: true,
      section: { include: { class: true } },
    },
  });

  if (!tt || tt.schoolId !== schoolId) {
    return {
      valid: false,
      conflicts: [
        {
          code: 'INVALID_SECTION' as const,
          message: 'Timetable not found or outside your institution.',
        },
      ],
    };
  }

  if (tt.entries.length === 0) {
    return {
      valid: false,
      conflicts: [
        {
          code: 'MISSING_FIELD' as const,
          message: 'Cannot publish an empty timetable. Please assign at least one period first.',
        },
      ],
    };
  }

  const allConflicts: TimetableConflict[] = [];
  const seenKeys = new Set<string>();

  for (const entry of tt.entries) {
    const slotKey = `${entry.dayOfWeek}::${entry.periodIndex}`;
    if (seenKeys.has(slotKey)) {
      allConflicts.push({
        code: 'DUPLICATE_PERIOD',
        dayOfWeek: entry.dayOfWeek,
        periodIndex: entry.periodIndex,
        message: `Duplicate assignment detected on ${entry.dayOfWeek} Period ${entry.periodIndex}.`,
      });
      continue;
    }
    seenKeys.add(slotKey);

    const slotConflicts = await validateTimetableSlot(
      {
        schoolId,
        academicYearId: tt.academicYearId,
        sectionId: tt.sectionId,
        timetableId: tt.id,
        subjectId: entry.subjectId,
        teacherId: entry.teacherId,
        dayOfWeek: entry.dayOfWeek,
        periodIndex: entry.periodIndex,
        startTime: entry.startTime,
        endTime: entry.endTime,
        roomNumber: entry.roomNumber,
      },
      tt.entries.map((e) => ({
        periodIndex: e.periodIndex,
        dayOfWeek: e.dayOfWeek,
        startTime: e.startTime,
        endTime: e.endTime,
      }))
    );
    allConflicts.push(...slotConflicts);
  }

  return {
    valid: allConflicts.length === 0,
    conflicts: allConflicts,
    timetable: tt,
  };
}
