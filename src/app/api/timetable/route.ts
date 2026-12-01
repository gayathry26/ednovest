import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  DEFAULT_BREAKS,
  DEFAULT_PERIOD_TIMES,
  DEFAULT_WORKING_DAYS,
  normalizeTime24,
  safeParseBreaks,
  safeParsePeriods,
  safeParseWorkingDays,
  validateTimetableSlot,
} from '@/lib/timetable/validation';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
const VIEW_ROLES = [...ADMIN_ROLES, 'TEACHER', 'CLASS_TEACHER'];

function formatTimetablePayload(tt: any) {
  if (!tt) return null;
  return {
    id: tt.id,
    schoolId: tt.schoolId,
    academicYearId: tt.academicYearId,
    classId: tt.classId,
    sectionId: tt.sectionId,
    timetableName: tt.timetableName,
    status: tt.status,
    version: tt.version,
    workingDays: safeParseWorkingDays(tt.workingDaysJson),
    periods: safeParsePeriods(tt.periodsJson),
    breaks: safeParseBreaks(tt.breaksJson),
    publishedAt: tt.publishedAt,
    createdAt: tt.createdAt,
    updatedAt: tt.updatedAt,
    className: tt.class?.name || tt.section?.class?.name || '',
    sectionName: tt.section?.name || '',
    academicYearName: tt.academicYear?.name || '',
    entries: (tt.entries || []).map((e: any) => ({
      id: e.id,
      timetableId: e.timetableId,
      academicYearId: e.academicYearId,
      sectionId: e.sectionId,
      subjectId: e.subjectId,
      teacherId: e.teacherId,
      dayOfWeek: e.dayOfWeek,
      periodIndex: e.periodIndex,
      startTime: normalizeTime24(e.startTime),
      endTime: normalizeTime24(e.endTime),
      classroomId: e.classroomId || null,
      roomNumber: e.classroom ? `${e.classroom.name} (${e.classroom.roomNumber})` : e.roomNumber || '',
      classroom: e.classroom
        ? {
            id: e.classroom.id,
            name: e.classroom.name,
            roomNumber: e.classroom.roomNumber,
            roomType: e.classroom.roomType,
          }
        : null,
      subject: e.subject
        ? { id: e.subject.id, name: e.subject.name, code: e.subject.code }
        : null,
      teacher: e.teacher
        ? {
            id: e.teacher.id,
            specialization: e.teacher.specialization,
            user: e.teacher.user
              ? {
                  id: e.teacher.user.id,
                  firstName: e.teacher.user.firstName,
                  lastName: e.teacher.user.lastName,
                  email: e.teacher.user.email,
                }
              : null,
          }
        : null,
    })),
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!VIEW_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const requestedYearId = searchParams.get('academicYearId');
    const requestedSectionId = searchParams.get('sectionId');

    const [academicYears, classes, subjects, teachers] = await Promise.all([
      prisma.academicYear.findMany({
        where: { OR: [{ schoolId }, { schoolId: null }] },
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      }),
      prisma.class.findMany({
        where: { isActive: true, OR: [{ schoolId }, { schoolId: null }] },
        include: {
          sections: { where: { isActive: true }, orderBy: { name: 'asc' } },
          subjects: { select: { id: true, name: true, code: true } },
        },
        orderBy: { numericOrder: 'asc' },
      }),
      prisma.subject.findMany({ orderBy: { name: 'asc' } }),
      prisma.teacherProfile.findMany({
        where: { user: { isActive: true, OR: [{ schoolId }, { schoolId: null }] } },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
              isActive: true,
            },
          },
          teacherSubjects: { include: { subject: { select: { id: true, name: true } } } },
        },
        orderBy: { user: { firstName: 'asc' } },
      }),
    ]);

    const activeYear =
      (requestedYearId && academicYears.find((y) => y.id === requestedYearId)) ||
      academicYears.find((y) => y.isCurrent) ||
      academicYears[0] ||
      null;

    const allSections = classes.flatMap((c) => c.sections.map((s) => ({ ...s, className: c.name })));
    const activeSection =
      (requestedSectionId && allSections.find((s) => s.id === requestedSectionId)) ||
      allSections[0] ||
      null;

    // Collect real registered active classrooms from Classroom Management (NO mock fallback rooms)
    const registeredClassrooms = await prisma.classroom.findMany({
      where: { schoolId, isActive: true },
      orderBy: [{ roomType: 'asc' }, { roomNumber: 'asc' }],
    });

    let draftTimetable = null;
    let publishedTimetable = null;
    const sectionStatusMap = new Map<
      string,
      { hasPublished: boolean; hasDraft: boolean; publishedVersion: number; periodCount: number; entryCount: number }
    >();

    if (activeYear) {
      const yearTimetables = await prisma.timetable.findMany({
        where: { schoolId, academicYearId: activeYear.id, status: { in: ['PUBLISHED', 'DRAFT'] } },
        select: {
          sectionId: true,
          status: true,
          version: true,
          periodsJson: true,
          _count: { select: { entries: true } },
        },
      });
      for (const yt of yearTimetables) {
        const cur = sectionStatusMap.get(yt.sectionId) || {
          hasPublished: false,
          hasDraft: false,
          publishedVersion: 0,
          periodCount: 6,
          entryCount: 0,
        };
        if (yt.status === 'PUBLISHED') {
          cur.hasPublished = true;
          cur.publishedVersion = Math.max(cur.publishedVersion, yt.version);
          cur.periodCount = safeParsePeriods(yt.periodsJson).length;
          cur.entryCount = yt._count.entries;
        } else if (yt.status === 'DRAFT') {
          cur.hasDraft = true;
          if (!cur.hasPublished) {
            cur.periodCount = safeParsePeriods(yt.periodsJson).length;
            cur.entryCount = yt._count.entries;
          }
        }
        sectionStatusMap.set(yt.sectionId, cur);
      }
    }

    if (activeYear && activeSection) {
      const includeShape = {
        class: true,
        section: { include: { class: true } },
        academicYear: true,
        entries: {
          include: {
            subject: true,
            teacher: { include: { user: true } },
            classroom: true,
          },
          orderBy: [{ dayOfWeek: 'asc' as const }, { periodIndex: 'asc' as const }],
        },
      };

      const [draft, published] = await Promise.all([
        prisma.timetable.findFirst({
          where: {
            schoolId,
            academicYearId: activeYear.id,
            sectionId: activeSection.id,
            status: 'DRAFT',
          },
          include: includeShape,
          orderBy: { updatedAt: 'desc' },
        }),
        prisma.timetable.findFirst({
          where: {
            schoolId,
            academicYearId: activeYear.id,
            sectionId: activeSection.id,
            status: 'PUBLISHED',
          },
          include: includeShape,
          orderBy: { version: 'desc' },
        }),
      ]);

      draftTimetable = formatTimetablePayload(draft);
      publishedTimetable = formatTimetablePayload(published);
    }

    // Deduplicate subjects by (name + code) while preserving class-specific IDs if matched
    const seenSubjectKeys = new Set<string>();
    const uniqueSubjects = subjects.filter((sub) => {
      const key = `${sub.name.toLowerCase()}::${(sub.code || '').toLowerCase()}`;
      if (seenSubjectKeys.has(key)) return false;
      seenSubjectKeys.add(key);
      return true;
    });

    return NextResponse.json({
      canEdit: ADMIN_ROLES.includes(user.role),
      academicYears: academicYears.map((y) => ({
        id: y.id,
        name: y.name.replace(/\?/g, '–'),
        isCurrent: y.isCurrent,
      })),
      selectedAcademicYearId: activeYear?.id || '',
      selectedSectionId: activeSection?.id || '',
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        numericOrder: c.numericOrder,
        sections: c.sections.map((s) => {
          const st = sectionStatusMap.get(s.id);
          return {
            id: s.id,
            name: s.name,
            roomNo: s.roomNo,
            classId: s.classId,
            hasPublished: st?.hasPublished || false,
            hasDraft: st?.hasDraft || false,
            publishedVersion: st?.publishedVersion || 0,
            periodCount: st?.periodCount || 6,
            entryCount: st?.entryCount || 0,
          };
        }),
        subjectIds: c.subjects.map((s) => s.id),
      })),
      subjects: uniqueSubjects.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        classId: s.classId,
      })),
      teachers: teachers.map((t) => ({
        id: t.id,
        specialization: t.specialization,
        user: t.user,
        eligibleSubjects: t.teacherSubjects.map((ts) => ts.subject.name),
      })),
      classrooms: registeredClassrooms.map((r) => ({
        id: r.id,
        name: r.name,
        roomNumber: r.roomNumber,
        roomType: r.roomType,
        capacity: r.capacity,
      })),
      draftTimetable,
      publishedTimetable,
    });
  } catch (error: any) {
    console.error('[Timetable GET]', error);
    return NextResponse.json({ error: error.message || 'Failed to load timetable' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only school administrators and principals can modify timetables.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const body = await req.json();
    const {
      academicYearId: rawYearId,
      sectionId,
      subjectId,
      teacherId,
      classroomId,
      dayOfWeek,
      periodIndex,
      workingDays,
      periods,
      breaks,
    } = body;

    // Resolve academic year
    const activeYear = rawYearId
      ? await prisma.academicYear.findUnique({ where: { id: rawYearId } })
      : await prisma.academicYear.findFirst({
          where: { isCurrent: true, OR: [{ schoolId }, { schoolId: null }] },
        });
    if (!activeYear) {
      return NextResponse.json({ error: 'Active academic year not found.' }, { status: 400 });
    }

    const section = await prisma.section.findUnique({
      where: { id: sectionId },
      include: { class: true },
    });
    if (!section || (section.class.schoolId && section.class.schoolId !== schoolId)) {
      return NextResponse.json({ error: 'Invalid class section.' }, { status: 400 });
    }

    // Find existing DRAFT or PUBLISHED timetable for this section & year
    const [existingDraft, existingPublished] = await Promise.all([
      prisma.timetable.findFirst({
        where: {
          schoolId,
          academicYearId: activeYear.id,
          sectionId,
          status: 'DRAFT',
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.timetable.findFirst({
        where: {
          schoolId,
          academicYearId: activeYear.id,
          sectionId,
          status: 'PUBLISHED',
        },
        orderBy: { version: 'desc' },
      }),
    ]);

    // Prevent accidental overwrite of a PUBLISHED timetable without explicit Edit Timetable action
    if (!existingDraft && existingPublished) {
      return NextResponse.json(
        {
          error:
            'This timetable is currently PUBLISHED and locked. Click "Edit Timetable" to open a new draft version before making changes.',
          code: 'PUBLISHED_LOCKED',
        },
        { status: 409 }
      );
    }

    // Authoritative configured periods (from existing draft or default Period Configuration)
    const configuredPeriods = existingDraft
      ? safeParsePeriods(existingDraft.periodsJson)
      : Array.isArray(periods) && periods.length > 0
      ? periods
      : DEFAULT_PERIOD_TIMES;

    // Strict master-data & clash validation (derives startTime/endTime ONLY from Period Configuration)
    const validation = await validateTimetableSlot({
      schoolId,
      academicYearId: activeYear.id,
      sectionId,
      timetableId: existingDraft?.id || null,
      subjectId,
      teacherId,
      classroomId: classroomId || null,
      dayOfWeek,
      periodIndex: Number(periodIndex),
      configuredPeriods,
      strictMasterData: true,
    });

    if (validation.conflicts.length > 0 || !validation.resolvedPeriod || !validation.resolvedClassroom) {
      return NextResponse.json(
        {
          error: validation.conflicts[0]?.message || 'Invalid timetable assignment.',
          conflicts: validation.conflicts,
        },
        { status: 409 }
      );
    }

    const normStart = validation.resolvedPeriod.start;
    const normEnd = validation.resolvedPeriod.end;
    const resolvedClassroom = validation.resolvedClassroom;

    let draft = existingDraft;
    if (!draft) {
      draft = await prisma.timetable.create({
        data: {
          schoolId,
          academicYearId: activeYear.id,
          classId: section.classId,
          sectionId: section.id,
          timetableName: `${section.class.name} - Section ${section.name} Timetable`,
          status: 'DRAFT',
          version: 1,
          workingDaysJson: JSON.stringify(workingDays || DEFAULT_WORKING_DAYS),
          periodsJson: JSON.stringify(configuredPeriods),
          breaksJson: JSON.stringify(breaks || DEFAULT_BREAKS),
          createdById: user.id,
        },
      });
    }

    // Upsert entry inside this draft timetable saving actual foreign-key IDs
    const existingSlot = await prisma.timetableEntry.findFirst({
      where: {
        timetableId: draft.id,
        dayOfWeek,
        periodIndex: Number(periodIndex),
      },
    });

    const entryInclude = {
      subject: true,
      teacher: { include: { user: true } },
      classroom: true,
    };

    const entry = existingSlot
      ? await prisma.timetableEntry.update({
          where: { id: existingSlot.id },
          data: {
            subjectId,
            teacherId,
            classroomId: resolvedClassroom.id,
            startTime: normStart,
            endTime: normEnd,
            roomNumber: resolvedClassroom.roomNumber,
          },
          include: entryInclude,
        })
      : await prisma.timetableEntry.create({
          data: {
            timetableId: draft.id,
            academicYearId: activeYear.id,
            sectionId: section.id,
            subjectId,
            teacherId,
            classroomId: resolvedClassroom.id,
            dayOfWeek,
            periodIndex: Number(periodIndex),
            startTime: normStart,
            endTime: normEnd,
            roomNumber: resolvedClassroom.roomNumber,
          },
          include: entryInclude,
        });

    // Touch parent draft updatedAt
    const updatedDraft = await prisma.timetable.update({
      where: { id: draft.id },
      data: { updatedAt: new Date() },
      include: {
        class: true,
        section: { include: { class: true } },
        academicYear: true,
        entries: {
          include: entryInclude,
          orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
        },
      },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: existingSlot ? 'UPDATE_TIMETABLE_SLOT' : 'CREATE_TIMETABLE_SLOT',
      module: 'TIMETABLE',
      recordId: entry.id,
      newValue: JSON.stringify({
        section: `${section.class.name}-${section.name}`,
        dayOfWeek,
        periodIndex,
        startTime: normStart,
        endTime: normEnd,
        subject: entry.subject.name,
        teacher: `${entry.teacher.user.firstName} ${entry.teacher.user.lastName}`,
        roomNumber: entry.roomNumber,
      }),
    });

    return NextResponse.json({
      success: true,
      entry,
      timetable: formatTimetablePayload(updatedDraft),
    });
  } catch (error: any) {
    console.error('[Timetable POST]', error);
    return NextResponse.json({ error: error.message || 'Failed to save timetable slot' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const entryId = searchParams.get('entryId');

    if (!entryId) {
      return NextResponse.json({ error: 'entryId is required' }, { status: 400 });
    }

    const entry = await prisma.timetableEntry.findUnique({
      where: { id: entryId },
      include: { timetable: true },
    });

    if (!entry) {
      return NextResponse.json({ error: 'Timetable entry not found' }, { status: 404 });
    }

    if (entry.timetable && entry.timetable.schoolId !== schoolId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (entry.timetable && entry.timetable.status === 'PUBLISHED') {
      return NextResponse.json(
        { error: 'Cannot delete entries directly from a PUBLISHED timetable. Click "Edit Timetable" first.' },
        { status: 409 }
      );
    }

    await prisma.timetableEntry.delete({ where: { id: entryId } });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'DELETE_TIMETABLE_SLOT',
      module: 'TIMETABLE',
      recordId: entryId,
      newValue: JSON.stringify({ dayOfWeek: entry.dayOfWeek, periodIndex: entry.periodIndex }),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Timetable DELETE]', error);
    return NextResponse.json({ error: error.message || 'Failed to delete slot' }, { status: 500 });
  }
}
