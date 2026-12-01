import React from 'react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { redirect } from 'next/navigation';
import { AcademicsClient } from './AcademicsClient';

export default async function AcademicsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'ACADEMICS')) redirect('/dashboard');

  const schoolId = user.schoolId || 'edvonest-main-school';

  const [yearsData, classesData, subjectsData, materialsData, teachersData, classroomsData] =
    await Promise.all([
      prisma.academicYear.findMany({
        where: { OR: [{ schoolId }, { schoolId: null }] },
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      }),
      prisma.class.findMany({
        where: { isActive: true, OR: [{ schoolId }, { schoolId: null }] },
        include: {
          sections: {
            where: { isActive: true },
            include: {
              classTeacher: { include: { user: true } },
              _count: { select: { enrollments: true } },
            },
            orderBy: { name: 'asc' },
          },
          _count: { select: { enrollments: true } },
        },
        orderBy: { numericOrder: 'asc' },
      }),
      prisma.subject.findMany({
        include: {
          class: true,
          teacherSubjects: { include: { teacher: { include: { user: true } } } },
          teacherAllocations: {
            include: {
              teacher: { include: { user: true } },
              section: true,
            },
          },
        },
        orderBy: [{ class: { numericOrder: 'asc' } }, { name: 'asc' }],
      }),
      prisma.studyMaterial.findMany({
        where: { isActive: true },
        include: {
          subject: { include: { class: { select: { id: true, name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.teacherProfile.findMany({
        where: { status: 'ACTIVE', user: { isActive: true } },
        include: { user: true },
        orderBy: { user: { firstName: 'asc' } },
      }),
      prisma.classroom.findMany({
        where: { schoolId },
        orderBy: [{ roomType: 'asc' }, { roomNumber: 'asc' }],
      }),
    ]);

  return (
    <AcademicsClient
      academicYears={yearsData}
      classes={classesData}
      subjects={subjectsData}
      studyMaterials={materialsData}
      teachers={teachersData}
      initialClassrooms={classroomsData}
      userRole={user.role}
    />
  );
}
