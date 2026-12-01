import { prisma } from '@/lib/db';
import { getEffectiveRoleMatrix } from '@/lib/permissions';
import { apiOk, handleApiError, requireAuth, getInstitutionScope } from '@/lib/api/foundation';

export async function GET() {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);

    const [school, currentYear, permissions] = await Promise.all([
      prisma.school.findFirst({ where: { id: schoolId } }).then((s) => s || prisma.school.findFirst()),
      prisma.academicYear.findFirst({
        where: { isCurrent: true, OR: [{ schoolId }, { schoolId: null }] },
      }),
      getEffectiveRoleMatrix(schoolId, user.role),
    ]);

    return apiOk({
      user,
      school: school
        ? {
            id: school.id,
            tenantCode: school.tenantCode,
            name: school.name,
            board: school.board,
            affiliationNo: school.affiliationNo,
            currencySymbol: school.currencySymbol,
          }
        : null,
      academicYear: currentYear
        ? {
            id: currentYear.id,
            name: currentYear.name,
            status: currentYear.status,
            isCurrent: currentYear.isCurrent,
          }
        : null,
      permissions,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/auth/me');
  }
}
