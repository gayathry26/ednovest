import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRbacPermission } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRbacPermission(['my_subjects.view', 'academics.view'], {
    mode: 'any',
    resourceLabel: 'TEACHER_MY_SUBJECTS',
  });
  if (auth.error) return auth.error;

  const { rbac } = auth;
  const schoolId = rbac.schoolId;
  const teacherId = rbac.dataScope.teacherProfileId;

  const currentYear = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
    select: { id: true, name: true },
  });

  const subjectIds =
    rbac.dataScope.level === 'ASSIGNED_CLASSES'
      ? rbac.dataScope.assignedSubjectIds
      : undefined;

  if (subjectIds && subjectIds.length === 0) {
    return NextResponse.json({
      academicYear: currentYear,
      subjects: [],
      summary: { totalSubjects: 0, totalWeeklyPeriods: 0, totalClasses: 0 },
    });
  }

  const subjects = await prisma.subject.findMany({
    where: {
      isActive: true,
      ...(subjectIds ? { id: { in: subjectIds } } : {}),
    },
    include: {
      class: { select: { id: true, name: true, numericOrder: true } },
      _count: {
        select: {
          lessonPlans: true,
          studyMaterials: true,
          homeworks: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  // Load weekly period counts & mapped sections for this teacher
  const ttEntries = teacherId
    ? await prisma.timetableEntry.findMany({
        where: {
          teacherId,
          timetable: { schoolId, status: 'PUBLISHED' },
        },
        include: {
          timetable: {
            include: {
              class: { select: { id: true, name: true } },
              section: { select: { id: true, name: true } },
            },
          },
        },
      })
    : [];

  const allocs = teacherId
    ? await prisma.teacherAllocation.findMany({
        where: { teacherId },
        include: {
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
        },
      })
    : [];

  const result = subjects.map((subj) => {
    const subjEntries = ttEntries.filter((e) => e.subjectId === subj.id);
    const subjAllocs = allocs.filter((a) => a.subjectId === subj.id);

    const assignmentsMap = new Map<
      string,
      { classId: string; className: string; sectionId: string; sectionName: string; periodsPerWeek: number }
    >();

    for (const a of subjAllocs) {
      if (a.class && a.section) {
        const key = `${a.class.id}:${a.section.id}`;
        if (!assignmentsMap.has(key)) {
          assignmentsMap.set(key, {
            classId: a.class.id,
            className: a.class.name,
            sectionId: a.section.id,
            sectionName: a.section.name,
            periodsPerWeek: a.periodsPerWeek || 0,
          });
        }
      }
    }

    for (const e of subjEntries) {
      const cls = e.timetable?.class;
      const sec = e.timetable?.section;
      if (cls && sec) {
        const key = `${cls.id}:${sec.id}`;
        const existing = assignmentsMap.get(key) || {
          classId: cls.id,
          className: cls.name,
          sectionId: sec.id,
          sectionName: sec.name,
          periodsPerWeek: 0,
        };
        existing.periodsPerWeek += 1;
        assignmentsMap.set(key, existing);
      }
    }

    const assignedClasses = Array.from(assignmentsMap.values());

    return {
      id: subj.id,
      name: subj.name,
      code: subj.code || 'SUB',
      type: subj.type,
      description: subj.class ? `${subj.class.name} Curriculum` : null,
      assignedClasses,
      weeklyPeriods: subjEntries.length,
      lessonPlansCount: subj._count.lessonPlans,
      studyMaterialsCount: subj._count.studyMaterials,
      assignmentsCount: subj._count.homeworks,
    };
  });

  return NextResponse.json({
    academicYear: currentYear,
    subjects: result,
    summary: {
      totalSubjects: result.length,
      totalWeeklyPeriods: result.reduce((s, x) => s + x.weeklyPeriods, 0),
      totalClasses: rbac.dataScope.assignedSectionIds.length,
    },
  });
}
