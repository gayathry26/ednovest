import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { assertTeacherScopeAccess, requireRbacPermission } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireRbacPermission(['my_classes.view', 'academics.view'], {
    mode: 'any',
    resourceLabel: 'TEACHER_MY_CLASSES',
  });
  if (auth.error) return auth.error;

  const { rbac } = auth;
  const { searchParams } = new URL(req.url);
  const requestedSectionId = searchParams.get('sectionId');

  // If teacher requested a specific section, enforce Level 3 scope strictly
  if (requestedSectionId) {
    const scopeError = assertTeacherScopeAccess(rbac, { sectionId: requestedSectionId });
    if (scopeError) return scopeError;
  }

  const schoolId = rbac.schoolId;
  const currentYear = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
    select: { id: true, name: true },
  });

  // Determine sections visible to this user
  const sectionIds =
    rbac.dataScope.level === 'ASSIGNED_CLASSES'
      ? rbac.dataScope.assignedSectionIds
      : undefined;

  if (sectionIds && sectionIds.length === 0) {
    return NextResponse.json({
      academicYear: currentYear,
      isClassAdvisor: rbac.isClassAdvisor,
      classes: [],
      students: [],
      summary: {
        totalSections: 0,
        advisorSections: 0,
        totalStudents: 0,
        totalSubjects: rbac.dataScope.assignedSubjectIds.length,
      },
    });
  }

  const sections = await prisma.section.findMany({
    where: {
      isActive: true,
      ...(sectionIds ? { id: { in: sectionIds } } : {}),
    },
    include: {
      class: { select: { id: true, name: true, numericOrder: true } },
      classTeacher: {
        include: { user: { select: { firstName: true, lastName: true } } },
      },
      enrollments: {
        where: {
          status: 'ACTIVE',
          ...(currentYear ? { academicYearId: currentYear.id } : {}),
        },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true, email: true, phone: true } },
            },
          },
        },
        orderBy: [{ rollNumber: 'asc' }],
      },
    },
    orderBy: [{ class: { numericOrder: 'asc' } }, { name: 'asc' }],
  });

  // Find which subjects this teacher teaches in each section (from TeacherAllocation + published TimetableEntry)
  const sectionSubjectsMap = new Map<string, Set<string>>();
  if (rbac.dataScope.teacherProfileId) {
    const [allocs, ttEntries] = await Promise.all([
      prisma.teacherAllocation.findMany({
        where: { teacherId: rbac.dataScope.teacherProfileId },
        include: { subject: { select: { name: true, code: true } } },
      }),
      prisma.timetableEntry.findMany({
        where: {
          teacherId: rbac.dataScope.teacherProfileId,
          timetable: { schoolId, status: 'PUBLISHED' },
        },
        include: {
          subject: { select: { name: true, code: true } },
          timetable: { select: { sectionId: true } },
        },
      }),
    ]);

    for (const a of allocs) {
      if (a.sectionId && a.subject) {
        if (!sectionSubjectsMap.has(a.sectionId)) sectionSubjectsMap.set(a.sectionId, new Set());
        sectionSubjectsMap.get(a.sectionId)!.add(a.subject.name);
      }
    }
    for (const e of ttEntries) {
      const secId = e.timetable?.sectionId;
      if (secId && e.subject) {
        if (!sectionSubjectsMap.has(secId)) sectionSubjectsMap.set(secId, new Set());
        sectionSubjectsMap.get(secId)!.add(e.subject.name);
      }
    }
  }

  const advisorSet = new Set(rbac.dataScope.advisorSectionIds);

  const classes = sections.map((sec) => ({
    sectionId: sec.id,
    sectionName: sec.name,
    classId: sec.class.id,
    className: sec.class.name,
    roomNumber: sec.roomNo || 'Assigned Room',
    capacity: sec.capacity,
    isAdvisor: advisorSet.has(sec.id),
    classTeacherName: sec.classTeacher
      ? `${sec.classTeacher.user.firstName} ${sec.classTeacher.user.lastName}`.trim()
      : 'Not Assigned',
    subjectsTaught: Array.from(sectionSubjectsMap.get(sec.id) || []),
    studentCount: sec.enrollments.length,
    students: sec.enrollments.map((enr) => ({
      id: enr.student.id,
      admissionNo: enr.student.admissionNumber,
      rollNumber: enr.rollNumber || '-',
      name: `${enr.student.user.firstName} ${enr.student.user.lastName}`.trim(),
      email: enr.student.user.email,
      gender: enr.student.gender,
      sectionId: sec.id,
      sectionName: sec.name,
      className: sec.class.name,
    })),
  }));

  const filteredClasses = requestedSectionId
    ? classes.filter((c) => c.sectionId === requestedSectionId)
    : classes;

  return NextResponse.json({
    academicYear: currentYear,
    isClassAdvisor: rbac.isClassAdvisor,
    classes: filteredClasses,
    summary: {
      totalSections: classes.length,
      advisorSections: classes.filter((c) => c.isAdvisor).length,
      totalStudents: classes.reduce((acc, c) => acc + c.studentCount, 0),
      totalSubjects: rbac.dataScope.assignedSubjectIds.length,
    },
  });
}
