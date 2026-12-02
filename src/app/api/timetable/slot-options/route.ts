import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  DEFAULT_PERIOD_TIMES,
  getActiveOtherSectionEntries,
  parseTimeToMinutes,
  safeParsePeriods,
  timesOverlap,
} from '@/lib/timetable/validation';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];

/**
 * GET /api/timetable/slot-options
 * Returns strictly master-data-filtered options for a specific clicked timetable cell:
 * - Read-only day, period label, startTime, endTime from Period Configuration
 * - Active subjects mapped ONLY to the selected class
 * - Active teachers allocated ONLY to each subject + selected class (with live availability)
 * - Active registered classrooms/labs (filtered for live availability during this period)
 * NEVER creates sample records or bypasses missing master data.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const academicYearId = searchParams.get('academicYearId') || '';
    const sectionId = searchParams.get('sectionId') || '';
    const dayOfWeek = searchParams.get('dayOfWeek') || '';
    const periodIndex = Number(searchParams.get('periodIndex') || 0);

    if (!academicYearId || !sectionId || !dayOfWeek || !periodIndex) {
      return NextResponse.json(
        { error: 'academicYearId, sectionId, dayOfWeek, and periodIndex are required.' },
        { status: 400 }
      );
    }

    const section = await prisma.section.findUnique({
      where: { id: sectionId },
      include: { class: true },
    });
    if (!section || !section.isActive || (section.class.schoolId && section.class.schoolId !== schoolId)) {
      return NextResponse.json({ error: 'Invalid class section.' }, { status: 404 });
    }

    // Resolve configured period timing from section's active draft or published timetable
    const activeTimetable =
      (await prisma.timetable.findFirst({
        where: { schoolId, academicYearId, sectionId, status: 'DRAFT' },
        orderBy: { updatedAt: 'desc' },
      })) ||
      (await prisma.timetable.findFirst({
        where: { schoolId, academicYearId, sectionId, status: 'PUBLISHED' },
        orderBy: { version: 'desc' },
      }));

    const configuredPeriods = activeTimetable
      ? safeParsePeriods(activeTimetable.periodsJson)
      : DEFAULT_PERIOD_TIMES;

    const periodDef = configuredPeriods.find((p) => p.index === periodIndex);
    if (!periodDef) {
      return NextResponse.json(
        { error: `Period ${periodIndex} is not configured in Period Configuration.` },
        { status: 400 }
      );
    }

    const startMin = parseTimeToMinutes(periodDef.start) ?? 0;
    const endMin = parseTimeToMinutes(periodDef.end) ?? 0;

    // Fetch strictly preconfigured master data in parallel
    const [classSubjects, allocations, teacherSubjects, activeTeachers, allClassrooms, otherEntries] =
      await Promise.all([
        // 1. ONLY active subjects explicitly mapped to this class
        prisma.subject.findMany({
          where: { classId: section.classId, isActive: true },
          orderBy: { name: 'asc' },
        }),
        // 2. Active teachers allocated to this class (subject-specific OR class-wide General/Class Teacher)
        prisma.teacherAllocation.findMany({
          where: {
            classId: section.classId,
            academicYearId,
            teacher: { status: 'ACTIVE', user: { isActive: true } },
          },
          include: {
            teacher: {
              include: {
                user: { select: { id: true, firstName: true, lastName: true, email: true } },
              },
            },
            section: { select: { id: true, name: true } },
          },
        }),
        // 2b. Active TeacherSubject mappings for subjects of this class
        prisma.teacherSubject.findMany({
          where: {
            subject: { classId: section.classId, isActive: true },
            teacher: { status: 'ACTIVE', user: { isActive: true } },
          },
          include: {
            teacher: {
              include: {
                user: { select: { id: true, firstName: true, lastName: true, email: true } },
              },
            },
          },
        }),
        // 2c. All active master faculty in this institution (for quick master-data allocation)
        prisma.teacherProfile.findMany({
          where: {
            status: 'ACTIVE',
            user: { schoolId, isActive: true },
          },
          include: {
            user: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
          orderBy: { employeeCode: 'asc' },
        }),
        // 3. ONLY active registered classrooms/labs for this institution
        prisma.classroom.findMany({
          where: { schoolId, isActive: true },
          orderBy: [{ roomType: 'asc' }, { roomNumber: 'asc' }],
        }),
        // 4. Other sections' entries on the same day to compute real-time teacher & room availability
        getActiveOtherSectionEntries(schoolId, academicYearId, sectionId, dayOfWeek),
      ]);

    // Determine busy teachers and busy classrooms during this exact period window
    const busyTeachers = new Map<string, string>();
    const busyClassroomIds = new Map<string, string>();
    const busyRoomNumbers = new Map<string, string>();

    for (const other of otherEntries) {
      const oStart = parseTimeToMinutes(other.startTime);
      const oEnd = parseTimeToMinutes(other.endTime);
      const overlaps =
        other.periodIndex === periodIndex ||
        (oStart !== null && oEnd !== null && timesOverlap(startMin, endMin, oStart, oEnd));

      if (!overlaps) continue;
      const label = `${other.section.class.name} – Sec ${other.section.name} (${other.subject.name})`;
      busyTeachers.set(other.teacherId, label);
      if (other.classroomId) busyClassroomIds.set(other.classroomId, label);
      if (other.roomNumber) busyRoomNumbers.set(other.roomNumber.trim().toLowerCase(), label);
    }

    // Group eligible allocated teachers by subjectId (deduplicating per teacher, preferring exact section allocation)
    const teachersBySubject: Record<
      string,
      Array<{
        id: string;
        name: string;
        specialization: string;
        sectionMatch: boolean;
        isAvailable: boolean;
        busyReason: string | null;
      }>
    > = {};

    for (const sub of classSubjects) {
      // Eligible: exact subject allocation, class-wide (subjectId === null) allocation, OR TeacherSubject mapping
      const subAllocs = allocations.filter(
        (a) => a.subjectId === sub.id || a.subjectId === null
      );
      const subMappings = teacherSubjects.filter((ts) => ts.subjectId === sub.id);
      const dedup = new Map<
        string,
        {
          id: string;
          name: string;
          specialization: string;
          sectionMatch: boolean;
          isAvailable: boolean;
          busyReason: string | null;
        }
      >();

      for (const alloc of subAllocs) {
        const t = alloc.teacher;
        const isExactSection = alloc.sectionId === sectionId;
        const existing = dedup.get(t.id);
        if (existing && existing.sectionMatch && !isExactSection) continue;

        const busyReason = busyTeachers.get(t.id) || null;
        dedup.set(t.id, {
          id: t.id,
          name: `${t.user.firstName} ${t.user.lastName}`.trim(),
          specialization: t.specialization || 'Faculty',
          sectionMatch: isExactSection,
          isAvailable: !busyReason,
          busyReason,
        });
      }

      for (const mapping of subMappings) {
        const t = mapping.teacher;
        if (dedup.has(t.id)) continue;
        const busyReason = busyTeachers.get(t.id) || null;
        dedup.set(t.id, {
          id: t.id,
          name: `${t.user.firstName} ${t.user.lastName}`.trim(),
          specialization: t.specialization || 'Faculty',
          sectionMatch: false,
          isAvailable: !busyReason,
          busyReason,
        });
      }

      // Sort: exact section match first, available first, then alphabetical
      teachersBySubject[sub.id] = Array.from(dedup.values()).sort((a, b) => {
        if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
        if (a.sectionMatch !== b.sectionMatch) return a.sectionMatch ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }

    const allActiveTeachers = activeTeachers
      .map((t) => {
        const busyReason = busyTeachers.get(t.id) || null;
        return {
          id: t.id,
          employeeCode: t.employeeCode,
          name: `${t.user.firstName} ${t.user.lastName}`.trim(),
          specialization: t.specialization || 'Faculty',
          isAvailable: !busyReason,
          busyReason,
        };
      })
      .sort((a, b) => {
        if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    // Filter & annotate registered classrooms with live period availability
    const classrooms = allClassrooms.map((room) => {
      const busyReason =
        busyClassroomIds.get(room.id) ||
        busyRoomNumbers.get(room.roomNumber.trim().toLowerCase()) ||
        busyRoomNumbers.get(room.name.trim().toLowerCase()) ||
        null;
      return {
        id: room.id,
        name: room.name,
        roomNumber: room.roomNumber,
        roomType: room.roomType,
        building: room.building,
        floor: room.floor,
        capacity: room.capacity,
        isAvailable: !busyReason,
        busyReason,
      };
    });

    const availableClassrooms = classrooms.filter((r) => r.isAvailable);

    return NextResponse.json({
      slotInfo: {
        dayOfWeek,
        periodIndex: periodDef.index,
        periodLabel: periodDef.label,
        startTime: periodDef.start,
        endTime: periodDef.end,
        className: section.class.name,
        sectionName: section.name,
      },
      subjects: classSubjects.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        type: s.type,
      })),
      teachersBySubject,
      allActiveTeachers,
      classrooms: availableClassrooms,
      allClassroomsCount: allClassrooms.length,
      occupiedClassroomsCount: allClassrooms.length - availableClassrooms.length,
    });
  } catch (error: any) {
    console.error('[Timetable Slot Options GET]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load slot master options' },
      { status: 500 }
    );
  }
}
