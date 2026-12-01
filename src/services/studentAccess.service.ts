import { prisma } from '@/lib/db';
import { SessionUser } from '@/lib/auth';
import { ApiError, getInstitutionScope } from '@/lib/api/foundation';

const FULL_STUDENT_ACCESS_ROLES = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'PRINCIPAL',
  'VICE_PRINCIPAL',
  'NURSE',
  'COUNSELLOR',
  'ACCOUNTANT',
  'RECEPTIONIST',
];

/**
 * Computes a strict Prisma `where` clause for `StudentProfile` based on the caller's role:
 * - Admin/Principal/VP/Nurse/Counsellor: all students in their institution
 * - Teacher / Class Teacher: ONLY students enrolled in sections assigned to this teacher
 * - Parent: ONLY linked children via StudentParentMap
 * - Student: ONLY self
 */
export async function getScopedStudentWhere(user: SessionUser): Promise<Record<string, any>> {
  const { schoolId, isSuperAdmin } = getInstitutionScope(user);
  const baseTenant = isSuperAdmin ? {} : { user: { schoolId } };

  if (FULL_STUDENT_ACCESS_ROLES.includes(user.role)) {
    return baseTenant;
  }

  if (user.role === 'STUDENT') {
    if (!user.studentProfileId) return { id: '__NO_STUDENT__' };
    return { id: user.studentProfileId };
  }

  if (user.role === 'PARENT') {
    if (!user.parentProfileId) return { id: '__NO_PARENT__' };
    return {
      parents: { some: { parentId: user.parentProfileId } },
    };
  }

  if (['TEACHER', 'CLASS_TEACHER'].includes(user.role)) {
    if (!user.teacherProfileId) return { id: '__NO_TEACHER__' };
    const [advisorSections, allocations, ttEntries] = await Promise.all([
      prisma.section.findMany({
        where: { classTeacherId: user.teacherProfileId },
        select: { id: true },
      }),
      prisma.teacherAllocation.findMany({
        where: { teacherId: user.teacherProfileId },
        select: { sectionId: true },
      }),
      prisma.timetableEntry.findMany({
        where: { teacherId: user.teacherProfileId },
        select: { sectionId: true },
      }),
    ]);

    const sectionIds = Array.from(
      new Set([
        ...advisorSections.map((s) => s.id),
        ...allocations.map((a) => a.sectionId),
        ...ttEntries.map((t) => t.sectionId),
      ])
    );

    if (sectionIds.length === 0) return { id: '__NO_ASSIGNED_SECTION__' };

    return {
      ...baseTenant,
      enrollments: {
        some: { sectionId: { in: sectionIds }, status: 'ACTIVE' },
      },
    };
  }

  return { id: '__UNAUTHORIZED__' };
}

/**
 * Verifies that `user` is permitted to view/access the specific `studentId`.
 * Throws ApiError(403) if outside their role/class/parent/institution scope.
 */
export async function assertStudentAccess(user: SessionUser, studentId: string): Promise<void> {
  const scopeWhere = await getScopedStudentWhere(user);
  const found = await prisma.studentProfile.findFirst({
    where: {
      AND: [{ id: studentId }, scopeWhere],
    },
    select: { id: true },
  });
  if (!found) {
    throw new ApiError(
      403,
      'STUDENT_ACCESS_DENIED',
      'You are not authorized to access this student record.'
    );
  }
}
