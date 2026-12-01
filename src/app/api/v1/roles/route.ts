import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { ALL_APP_MODULES, AppModule, getEffectiveRoleMatrix } from '@/lib/permissions';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  VALID_ROLES,
  validateRole,
} from '@/lib/api/foundation';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    await requireEffectivePermission(user, 'SETTINGS', 'VIEW');
    const { schoolId } = getInstitutionScope(user);

    const { searchParams } = new URL(req.url);
    const roleParam = searchParams.get('role');

    if (roleParam) {
      const role = validateRole(roleParam);
      const matrix = await getEffectiveRoleMatrix(schoolId, role);
      return apiOk({ role, permissions: matrix });
    }

    const [userCounts, overridesCount] = await Promise.all([
      prisma.user.groupBy({
        by: ['role'],
        where: user.role === 'SUPER_ADMIN' ? {} : { schoolId },
        _count: { id: true },
      }),
      prisma.rolePermissionOverride.groupBy({
        by: ['role'],
        where: { schoolId },
        _count: { id: true },
      }),
    ]);

    const countMap = new Map(userCounts.map((c) => [c.role, c._count.id]));
    const overrideMap = new Map(overridesCount.map((c) => [c.role, c._count.id]));

    const roles = VALID_ROLES.map((role) => ({
      role,
      label: role.replace(/_/g, ' '),
      userCount: countMap.get(role) || 0,
      overrideCount: overrideMap.get(role) || 0,
      isSystemProtected: role === 'SUPER_ADMIN',
    }));

    return apiOk({
      roles,
      modules: ALL_APP_MODULES,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/roles');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'EDIT');
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const role = validateRole(body.role);
    if (role === 'SUPER_ADMIN') {
      throw new ApiError(400, 'VALIDATION_ERROR', 'SUPER_ADMIN permissions are protected and cannot be restricted.');
    }

    const entries = Array.isArray(body.permissions) ? body.permissions : [];
    if (entries.length === 0) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'permissions array is required.');
    }

    await prisma.$transaction(async (tx) => {
      for (const item of entries) {
        const mod = String(item.module || '').toUpperCase() as AppModule;
        if (!ALL_APP_MODULES.includes(mod)) {
          throw new ApiError(400, 'VALIDATION_ERROR', `Invalid module: ${item.module}`);
        }
        await tx.rolePermissionOverride.upsert({
          where: {
            schoolId_role_module: { schoolId, role, module: mod },
          },
          update: {
            canView: Boolean(item.canView),
            canCreate: Boolean(item.canCreate),
            canEdit: Boolean(item.canEdit),
            canDelete: Boolean(item.canDelete),
            canApprove: Boolean(item.canApprove),
            updatedById: admin.id,
          },
          create: {
            schoolId,
            role,
            module: mod,
            canView: Boolean(item.canView),
            canCreate: Boolean(item.canCreate),
            canEdit: Boolean(item.canEdit),
            canDelete: Boolean(item.canDelete),
            canApprove: Boolean(item.canApprove),
            updatedById: admin.id,
          },
        });
      }
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'UPDATE_ROLE_PERMISSIONS',
      module: 'SETTINGS',
      recordId: role,
      newValue: `Updated ${entries.length} module permission override(s) for ${role}`,
    });

    const matrix = await getEffectiveRoleMatrix(schoolId, role);
    return apiOk({ role, permissions: matrix });
  } catch (error) {
    return handleApiError(error, 'PUT /api/v1/roles');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'EDIT');
    const { schoolId } = getInstitutionScope(admin);

    const { searchParams } = new URL(req.url);
    const role = validateRole(searchParams.get('role'));

    const deleted = await prisma.rolePermissionOverride.deleteMany({
      where: { schoolId, role },
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'RESET_ROLE_PERMISSIONS',
      module: 'SETTINGS',
      recordId: role,
      newValue: `Reset ${deleted.count} permission override(s) for ${role} to system defaults`,
    });

    const matrix = await getEffectiveRoleMatrix(schoolId, role);
    return apiOk({ role, resetCount: deleted.count, permissions: matrix });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/roles');
  }
}
