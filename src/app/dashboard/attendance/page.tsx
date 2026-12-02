import React from 'react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { redirect } from 'next/navigation';
import { AttendanceClient } from './AttendanceClient';

export const dynamic = 'force-dynamic';

export default async function AttendancePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const rbac = await resolveUserRbacContext(user);
  if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'attendance.view')) {
    return (
      <AccessDenied
        title="Attendance Module Restricted"
        message="You do not have permission to access the Attendance workspace."
        requiredPermission="attendance.view"
        currentRole={rbac.roleLabels.join(', ')}
      />
    );
  }

  const schoolId = rbac.schoolId;
  const isTeacherScoped = rbac.dataScope.level === 'ASSIGNED_CLASSES';
  const assignedSectionIds = rbac.dataScope.assignedSectionIds;

  const [academicYearsData, classesData] = await Promise.all([
    prisma.academicYear.findMany({
      where: { OR: [{ schoolId }, { schoolId: null }] },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    }),
    prisma.class.findMany({
      where: {
        isActive: true,
        OR: [{ schoolId }, { schoolId: null }],
        ...(isTeacherScoped
          ? {
              sections: {
                some: {
                  isActive: true,
                  id: { in: assignedSectionIds.length > 0 ? assignedSectionIds : ['__NONE__'] },
                },
              },
            }
          : {}),
      },
      include: {
        sections: {
          where: {
            isActive: true,
            ...(isTeacherScoped
              ? { id: { in: assignedSectionIds.length > 0 ? assignedSectionIds : ['__NONE__'] } }
              : {}),
          },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { numericOrder: 'asc' },
    }),
  ]);

  const currentYear = academicYearsData.find((y) => y.isCurrent) || academicYearsData[0] || null;

  const enrollments = await prisma.studentEnrollment.findMany({
    where: {
      status: 'ACTIVE',
      ...(currentYear ? { academicYearId: currentYear.id } : {}),
      ...(isTeacherScoped
        ? { sectionId: { in: assignedSectionIds.length > 0 ? assignedSectionIds : ['__NONE__'] } }
        : {}),
      student: { isArchived: false },
    },
    include: {
      student: {
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          parents: {
            include: { parent: { select: { phone: true } } },
            take: 1,
          },
        },
      },
      class: { select: { id: true, name: true } },
      section: { select: { id: true, name: true } },
    },
    orderBy: [{ rollNumber: 'asc' }, { createdAt: 'asc' }],
  });

  const academicYears = academicYearsData.map((y) => ({
    id: y.id,
    name: y.name,
    isCurrent: y.isCurrent,
  }));

  const classes = classesData.map((c) => ({
    id: c.id,
    name: c.name,
    numericOrder: c.numericOrder,
    stream: c.stream,
    sections: c.sections.map((s) => ({ id: s.id, name: s.name, capacity: s.capacity })),
  }));

  const initialStudents = enrollments.map((enr) => ({
    id: enr.student.id,
    admissionNumber: enr.student.admissionNumber,
    rollNumber: enr.rollNumber || enr.student.rollNumber || '-',
    name: `${enr.student.user.firstName} ${enr.student.user.lastName}`.trim(),
    email: enr.student.user.email,
    parentPhone: enr.student.parents[0]?.parent?.phone || null,
    emergencyContact: enr.student.emergencyContact || null,
    classId: enr.classId,
    sectionId: enr.sectionId,
    className: enr.class.name,
    sectionName: enr.section.name,
  }));

  return (
    <AttendanceClient
      academicYears={academicYears}
      defaultAcademicYearId={currentYear?.id || ''}
      classes={classes}
      initialStudents={initialStudents}
      userRole={user.role}
    />
  );
}
