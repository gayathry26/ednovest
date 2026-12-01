import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  DEFAULT_BREAKS,
  DEFAULT_PERIOD_TIMES,
  DEFAULT_WORKING_DAYS,
  normalizeTime24,
  safeParseBreaks,
  safeParsePeriods,
  safeParseWorkingDays,
} from '@/lib/timetable/validation';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'ACCOUNTANT', 'RECEPTIONIST'];

function mapEntry(e: any) {
  return {
    id: e.id,
    dayOfWeek: e.dayOfWeek,
    periodIndex: e.periodIndex,
    startTime: normalizeTime24(e.startTime),
    endTime: normalizeTime24(e.endTime),
    classroomId: e.classroomId || null,
    roomNumber: e.classroom ? `${e.classroom.name} (${e.classroom.roomNumber})` : e.roomNumber || '',
    subjectName: e.subject?.name || 'Subject',
    subjectCode: e.subject?.code || '',
    teacherName: e.teacher?.user
      ? `${e.teacher.user.firstName} ${e.teacher.user.lastName}`.trim()
      : 'Faculty',
    teacherId: e.teacherId,
    className: e.section?.class?.name || '',
    sectionName: e.section?.name || '',
  };
}

/**
 * GET /api/timetable/published
 * Strictly returns ONLY PUBLISHED timetables (never DRAFT or ARCHIVED) with role-based access control:
 * - ADMIN / PRINCIPAL: can pick academicYearId + classId + sectionId
 * - TEACHER: automatically returns their own teaching timetable across published timetables
 *            (and optional advisor class toggle if they are a Class Advisor)
 * - CLASS_TEACHER: automatically returns their assigned advisor class timetable (with optional teaching toggle)
 * - STUDENT: automatically returns ONLY their enrolled class & section published timetable
 * - PARENT: automatically returns ONLY their ward's enrolled class & section published timetable
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const requestedYearId = searchParams.get('academicYearId');
    const requestedSectionId = searchParams.get('sectionId');
    const modeParam = searchParams.get('mode'); // 'teaching' | 'advisor' for teachers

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
        roleScope: user.role,
        canSelectSection: false,
        academicYears: [],
        classes: [],
        timetable: null,
        message: 'No active academic year configured.',
      });
    }

    // ---------------------------------------------------------
    // 1. STUDENT ROLE — Strictly locked to own enrolled section
    // ---------------------------------------------------------
    if (user.role === 'STUDENT') {
      const student = await prisma.studentProfile.findUnique({
        where: { userId: user.id },
        include: {
          enrollments: {
            include: { class: true, section: true, academicYear: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      const enrollment =
        student?.enrollments.find((e) => e.academicYearId === activeYear.id) ||
        student?.enrollments.find((e) => e.academicYear.isCurrent) ||
        student?.enrollments[0];

      if (!enrollment) {
        return NextResponse.json({
          roleScope: 'STUDENT',
          canSelectSection: false,
          selectedAcademicYearId: activeYear.id,
          academicYearName: activeYear.name.replace(/\?/g, '–'),
          timetable: null,
          message: 'You are not currently enrolled in an active class section.',
        });
      }

      const published = await prisma.timetable.findFirst({
        where: {
          schoolId,
          academicYearId: enrollment.academicYearId,
          sectionId: enrollment.sectionId,
          status: 'PUBLISHED',
        },
        include: {
          class: true,
          section: { include: { class: true } },
          academicYear: true,
          entries: {
            include: {
              subject: true,
              teacher: { include: { user: true } },
              classroom: true,
              section: { include: { class: true } },
            },
            orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
          },
        },
        orderBy: { version: 'desc' },
      });

      return NextResponse.json({
        roleScope: 'STUDENT',
        canSelectSection: false,
        selectedAcademicYearId: enrollment.academicYearId,
        academicYearName: enrollment.academicYear.name.replace(/\?/g, '–'),
        contextLabel: `${enrollment.class.name} – Section ${enrollment.section.name}`,
        timetable: published
          ? {
              id: published.id,
              timetableName: published.timetableName,
              version: published.version,
              status: published.status,
              publishedAt: published.publishedAt,
              updatedAt: published.updatedAt,
              className: published.class.name,
              sectionName: published.section.name,
              workingDays: safeParseWorkingDays(published.workingDaysJson),
              periods: safeParsePeriods(published.periodsJson),
              breaks: safeParseBreaks(published.breaksJson),
              entries: published.entries.map(mapEntry),
            }
          : null,
        message: published
          ? null
          : `No official timetable has been published for ${enrollment.class.name} – Section ${enrollment.section.name} yet.`,
      });
    }

    // ---------------------------------------------------------
    // 2. PARENT ROLE — Strictly locked to ward's enrolled section
    // ---------------------------------------------------------
    if (user.role === 'PARENT') {
      const ward = await prisma.studentProfile.findFirst({
        where: { isArchived: false },
        include: {
          user: true,
          enrollments: {
            include: { class: true, section: true, academicYear: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      const enrollment =
        ward?.enrollments.find((e) => e.academicYear.isCurrent) || ward?.enrollments[0];

      if (!enrollment) {
        return NextResponse.json({
          roleScope: 'PARENT',
          canSelectSection: false,
          timetable: null,
          message: 'No enrolled ward timetable available.',
        });
      }

      const published = await prisma.timetable.findFirst({
        where: {
          schoolId,
          academicYearId: enrollment.academicYearId,
          sectionId: enrollment.sectionId,
          status: 'PUBLISHED',
        },
        include: {
          class: true,
          section: { include: { class: true } },
          academicYear: true,
          entries: {
            include: {
              subject: true,
              teacher: { include: { user: true } },
              classroom: true,
              section: { include: { class: true } },
            },
            orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
          },
        },
        orderBy: { version: 'desc' },
      });

      return NextResponse.json({
        roleScope: 'PARENT',
        canSelectSection: false,
        academicYearName: enrollment.academicYear.name.replace(/\?/g, '–'),
        contextLabel: `${ward?.user.firstName}'s Class (${enrollment.class.name} – Section ${enrollment.section.name})`,
        timetable: published
          ? {
              id: published.id,
              timetableName: published.timetableName,
              version: published.version,
              status: published.status,
              publishedAt: published.publishedAt,
              updatedAt: published.updatedAt,
              className: published.class.name,
              sectionName: published.section.name,
              workingDays: safeParseWorkingDays(published.workingDaysJson),
              periods: safeParsePeriods(published.periodsJson),
              breaks: safeParseBreaks(published.breaksJson),
              entries: published.entries.map(mapEntry),
            }
          : null,
        message: published
          ? null
          : `No official timetable has been published for ${enrollment.class.name} – Section ${enrollment.section.name} yet.`,
      });
    }

    // ---------------------------------------------------------
    // 3. TEACHER / CLASS_TEACHER ROLE
    // ---------------------------------------------------------
    if (user.role === 'TEACHER' || user.role === 'CLASS_TEACHER') {
      const teacher = await prisma.teacherProfile.findUnique({
        where: { userId: user.id },
        include: {
          user: true,
          sections: { where: { isActive: true }, include: { class: true } },
        },
      });

      if (!teacher) {
        return NextResponse.json({
          roleScope: user.role,
          canSelectSection: false,
          timetable: null,
          message: 'Teacher profile not linked to this account.',
        });
      }

      const advisorSections = teacher.sections || [];
      const defaultMode =
        user.role === 'CLASS_TEACHER' && advisorSections.length > 0 ? 'advisor' : 'teaching';
      const activeMode =
        modeParam === 'advisor' && advisorSections.length > 0
          ? 'advisor'
          : modeParam === 'teaching'
          ? 'teaching'
          : defaultMode;

      // Mode A: Class Advisor viewing their own advisor class's published timetable
      if (activeMode === 'advisor' && advisorSections.length > 0) {
        const advisorSec =
          (requestedSectionId && advisorSections.find((s) => s.id === requestedSectionId)) ||
          advisorSections[0];

        const published = await prisma.timetable.findFirst({
          where: {
            schoolId,
            academicYearId: activeYear.id,
            sectionId: advisorSec.id,
            status: 'PUBLISHED',
          },
          include: {
            class: true,
            section: { include: { class: true } },
            academicYear: true,
            entries: {
              include: {
                subject: true,
                teacher: { include: { user: true } },
                classroom: true,
                section: { include: { class: true } },
              },
              orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
            },
          },
          orderBy: { version: 'desc' },
        });

        return NextResponse.json({
          roleScope: 'CLASS_ADVISOR',
          teacherViewMode: 'advisor',
          hasAdvisorSection: true,
          advisorSections: advisorSections.map((s) => ({
            id: s.id,
            label: `${s.class.name} – Section ${s.name}`,
          })),
          canSelectSection: false,
          academicYearName: activeYear.name.replace(/\?/g, '–'),
          contextLabel: `Class Advisor: ${advisorSec.class.name} – Section ${advisorSec.name}`,
          timetable: published
            ? {
                id: published.id,
                timetableName: published.timetableName,
                version: published.version,
                status: published.status,
                publishedAt: published.publishedAt,
                updatedAt: published.updatedAt,
                className: published.class.name,
                sectionName: published.section.name,
                workingDays: safeParseWorkingDays(published.workingDaysJson),
                periods: safeParsePeriods(published.periodsJson),
                breaks: safeParseBreaks(published.breaksJson),
                entries: published.entries.map(mapEntry),
              }
            : null,
          message: published
            ? null
            : `No official timetable has been published for your advisor class (${advisorSec.class.name} – Section ${advisorSec.name}) yet.`,
        });
      }

      // Mode B: Teacher's personal teaching schedule across ALL published timetables
      const myEntries = await prisma.timetableEntry.findMany({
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
          teacher: { include: { user: true } },
          classroom: true,
          section: { include: { class: true } },
          timetable: true,
        },
        orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
      });

      // Union working days & periods across timetables where this teacher teaches
      const daySet = new Set<string>(DEFAULT_WORKING_DAYS);
      const periodMap = new Map<number, { index: number; label: string; start: string; end: string }>();
      for (const p of DEFAULT_PERIOD_TIMES) periodMap.set(p.index, p);
      for (const e of myEntries) {
        if (e.dayOfWeek) daySet.add(e.dayOfWeek);
        if (e.timetable?.periodsJson) {
          for (const p of safeParsePeriods(e.timetable.periodsJson)) {
            if (!periodMap.has(p.index)) periodMap.set(p.index, p);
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
      const mergedPeriods = Array.from(periodMap.values()).sort((a, b) => a.index - b.index);

      return NextResponse.json({
        roleScope: 'TEACHER',
        teacherViewMode: 'teaching',
        hasAdvisorSection: advisorSections.length > 0,
        advisorSections: advisorSections.map((s) => ({
          id: s.id,
          label: `${s.class.name} – Section ${s.name}`,
        })),
        canSelectSection: false,
        academicYearName: activeYear.name.replace(/\?/g, '–'),
        contextLabel: `My Teaching Schedule (${teacher.user.firstName} ${teacher.user.lastName})`,
        timetable:
          myEntries.length > 0
            ? {
                id: `teacher-${teacher.id}`,
                timetableName: `${teacher.user.firstName} ${teacher.user.lastName} — Teaching Timetable`,
                version: 1,
                status: 'PUBLISHED',
                publishedAt: myEntries[0]?.timetable?.publishedAt || new Date(),
                updatedAt: myEntries[0]?.timetable?.updatedAt || new Date(),
                className: 'Assigned Classes',
                sectionName: '',
                workingDays: Array.from(daySet),
                periods: mergedPeriods,
                breaks: DEFAULT_BREAKS,
                entries: myEntries.map(mapEntry),
              }
            : null,
        message:
          myEntries.length > 0
            ? null
            : 'No published teaching periods are assigned to your profile for this academic year yet.',
      });
    }

    // ---------------------------------------------------------
    // 4. ADMIN / PRINCIPAL ROLE — Can select any Year, Class, Section
    // ---------------------------------------------------------
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const classes = await prisma.class.findMany({
      where: { isActive: true, OR: [{ schoolId }, { schoolId: null }] },
      include: {
        sections: { where: { isActive: true }, orderBy: { name: 'asc' } },
      },
      orderBy: { numericOrder: 'asc' },
    });

    // Find which sections currently have a PUBLISHED timetable in this year
    const publishedList = await prisma.timetable.findMany({
      where: { schoolId, academicYearId: activeYear.id, status: 'PUBLISHED' },
      select: { sectionId: true, classId: true, version: true, publishedAt: true },
    });
    const publishedSectionIds = new Set(publishedList.map((p) => p.sectionId));

    const allSections = classes.flatMap((c) => c.sections.map((s) => ({ ...s, className: c.name })));

    // If no section explicitly requested, default to the first section that HAS a published timetable
    const selectedSection =
      (requestedSectionId && allSections.find((s) => s.id === requestedSectionId)) ||
      allSections.find((s) => publishedSectionIds.has(s.id)) ||
      allSections[0] ||
      null;

    let published = null;
    if (selectedSection) {
      published = await prisma.timetable.findFirst({
        where: {
          schoolId,
          academicYearId: activeYear.id,
          sectionId: selectedSection.id,
          status: 'PUBLISHED',
        },
        include: {
          class: true,
          section: { include: { class: true } },
          academicYear: true,
          entries: {
            include: {
              subject: true,
              teacher: { include: { user: true } },
              classroom: true,
              section: { include: { class: true } },
            },
            orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
          },
        },
        orderBy: { version: 'desc' },
      });
    }

    return NextResponse.json({
      roleScope: 'ADMIN',
      canSelectSection: true,
      academicYears: academicYears.map((y) => ({
        id: y.id,
        name: y.name.replace(/\?/g, '–'),
        isCurrent: y.isCurrent,
      })),
      selectedAcademicYearId: activeYear.id,
      academicYearName: activeYear.name.replace(/\?/g, '–'),
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        sections: c.sections.map((s) => ({
          id: s.id,
          name: s.name,
          hasPublished: publishedSectionIds.has(s.id),
        })),
      })),
      selectedClassId: selectedSection?.classId || '',
      selectedSectionId: selectedSection?.id || '',
      contextLabel: selectedSection
        ? `${selectedSection.className} – Section ${selectedSection.name}`
        : 'Select a Class',
      timetable: published
        ? {
            id: published.id,
            timetableName: published.timetableName,
            version: published.version,
            status: published.status,
            publishedAt: published.publishedAt,
            updatedAt: published.updatedAt,
            className: published.class.name,
            sectionName: published.section.name,
            workingDays: safeParseWorkingDays(published.workingDaysJson),
            periods: safeParsePeriods(published.periodsJson),
            breaks: safeParseBreaks(published.breaksJson),
            entries: published.entries.map(mapEntry),
          }
        : null,
      message: published
        ? null
        : selectedSection
        ? `No official timetable has been published for ${selectedSection.className} – Section ${selectedSection.name} (${activeYear.name.replace(/\?/g, '–')}) yet.`
        : 'No class sections configured.',
    });
  } catch (error: any) {
    console.error('[Timetable Published GET]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load published timetable' },
      { status: 500 }
    );
  }
}
