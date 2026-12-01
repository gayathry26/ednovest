import { prisma } from '@/lib/db';
import { apiOk, getInstitutionScope, handleApiError, requireAuth } from '@/lib/api/foundation';

/**
 * GET /api/v1/hierarchy
 * Unified Academic Hierarchy API:
 * Institution -> Branches -> Academic Years -> Departments -> Classes (LKG-12) -> Sections -> Subjects
 */
export async function GET() {
  try {
    const user = await requireAuth();
    const { schoolId, schoolWhere } = getInstitutionScope(user);

    const [school, branches, academicYears, departments, classes] = await Promise.all([
      prisma.school.findFirst({ where: { id: schoolId } }).then((s) => s || prisma.school.findFirst()),
      prisma.campusBranch.findMany({
        where: { schoolId, isActive: true },
        orderBy: { name: 'asc' },
      }),
      prisma.academicYear.findMany({
        where: schoolWhere,
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      }),
      prisma.department.findMany({
        where: { ...schoolWhere, isActive: true },
        include: { _count: { select: { teachers: true, staffProfiles: true } } },
        orderBy: { name: 'asc' },
      }),
      prisma.class.findMany({
        where: { ...schoolWhere, isActive: true },
        include: {
          sections: {
            where: { isActive: true },
            include: {
              classTeacher: { include: { user: { select: { firstName: true, lastName: true } } } },
              _count: { select: { enrollments: true } },
            },
            orderBy: { name: 'asc' },
          },
          subjects: {
            where: { isActive: true },
            select: { id: true, name: true, code: true, type: true },
            orderBy: { name: 'asc' },
          },
        },
        orderBy: { numericOrder: 'asc' },
      }),
    ]);

    return apiOk({
      institution: school
        ? {
            id: school.id,
            tenantCode: school.tenantCode,
            name: school.name,
            board: school.board,
            affiliationNo: school.affiliationNo,
            city: school.city,
            state: school.state,
          }
        : null,
      branches,
      academicYears,
      departments,
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        numericOrder: c.numericOrder,
        stream: c.stream,
        sections: c.sections.map((s) => ({
          id: s.id,
          name: s.name,
          capacity: s.capacity,
          enrolledCount: s._count.enrollments,
          classTeacher: s.classTeacher
            ? `${s.classTeacher.user.firstName} ${s.classTeacher.user.lastName}`
            : null,
        })),
        subjects: c.subjects,
      })),
      totals: {
        branches: branches.length,
        academicYears: academicYears.length,
        departments: departments.length,
        classes: classes.length,
        sections: classes.reduce((acc, c) => acc + c.sections.length, 0),
        subjects: classes.reduce((acc, c) => acc + c.subjects.length, 0),
      },
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/hierarchy');
  }
}
