import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  DEFAULT_ROLE_PERMISSIONS,
  MATRIX_ACTIONS,
  MATRIX_MODULES,
  MATRIX_ROLES,
  assertLastSuperAdminSafe,
  ensureRbacSeeded,
  invalidateRbacCache,
  logRbacAudit,
  requireRbacPermission,
} from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRbacPermission('roles.view', {
    resourceLabel: 'RBAC_MATRIX_VIEW',
  });
  if (auth.error) return auth.error;

  const schoolId = auth.rbac.schoolId;
  await ensureRbacSeeded(schoolId);

  const [roles, permissions, users, auditLogs] = await Promise.all([
    prisma.rbacRole.findMany({
      where: { schoolId },
      include: {
        rolePermissions: {
          where: { isAllowed: true },
          include: { permission: { select: { permissionCode: true } } },
        },
        _count: { select: { userRoles: true } },
      },
      orderBy: { roleName: 'asc' },
    }),
    prisma.rbacPermission.findMany({
      orderBy: [{ moduleName: 'asc' }, { permissionCode: 'asc' }],
    }),
    prisma.user.findMany({
      where: { schoolId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        rbacUserRoles: {
          where: { institutionId: schoolId },
          include: { role: { select: { id: true, roleCode: true, roleName: true } } },
        },
        rbacUserPermissions: {
          include: { permission: { select: { id: true, permissionCode: true, moduleName: true, description: true } } },
          orderBy: { updatedAt: 'desc' },
        },
      },
      orderBy: [{ role: 'asc' }, { firstName: 'asc' }],
    }),
    prisma.auditLog.findMany({
      where: {
        schoolId,
        action: {
          in: [
            'RBAC_ROLE_PERMISSIONS_UPDATED',
            'RBAC_USER_OVERRIDE_SET',
            'RBAC_USER_OVERRIDE_REMOVED',
            'RBAC_USER_ROLE_ASSIGNED',
            'RBAC_USER_ROLE_REMOVED',
            'RBAC_ROLE_RESET',
            'ACCESS_DENIED',
          ],
        },
      },
      include: {
        user: { select: { firstName: true, lastName: true, email: true, role: true } },
      },
      orderBy: { timestamp: 'desc' },
      take: 25,
    }),
  ]);

  const rolePermissionMap: Record<string, string[]> = {};
  for (const r of roles) {
    rolePermissionMap[r.roleCode] = r.rolePermissions.map((rp) => rp.permission.permissionCode).sort();
  }

  return NextResponse.json({
    schoolId,
    matrixModules: MATRIX_MODULES,
    matrixActions: MATRIX_ACTIONS,
    matrixRoles: MATRIX_ROLES,
    roles: roles.map((r) => ({
      id: r.id,
      roleCode: r.roleCode,
      roleName: r.roleName,
      description: r.description,
      isSystemRole: r.isSystemRole,
      status: r.status,
      extraAssignedCount: r._count.userRoles,
      permissions: rolePermissionMap[r.roleCode] || [],
    })),
    rolePermissionMap,
    allPermissions: permissions.map((p) => ({
      id: p.id,
      permissionCode: p.permissionCode,
      moduleName: p.moduleName,
      action: p.action,
      description: p.description,
    })),
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: `${u.firstName} ${u.lastName}`.trim(),
      role: u.role,
      isActive: u.isActive,
      extraRoles: u.rbacUserRoles.map((ur) => ({
        id: ur.id,
        roleId: ur.role.id,
        roleCode: ur.role.roleCode,
        roleName: ur.role.roleName,
      })),
      overrides: u.rbacUserPermissions.map((ov) => ({
        id: ov.id,
        permissionCode: ov.permission.permissionCode,
        moduleName: ov.permission.moduleName,
        description: ov.permission.description,
        isAllowed: ov.isAllowed,
        reason: ov.reason,
        updatedAt: ov.updatedAt,
      })),
    })),
    auditLogs: auditLogs.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.module,
      entityId: a.recordId,
      details: a.newValue,
      createdAt: a.timestamp,
      actorName: a.user ? `${a.user.firstName} ${a.user.lastName}`.trim() : 'System',
      actorRole: a.user?.role || 'SYSTEM',
    })),
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireRbacPermission('roles.edit', {
    resourceLabel: 'RBAC_MATRIX_UPDATE',
  });
  if (auth.error) return auth.error;

  const schoolId = auth.rbac.schoolId;
  await ensureRbacSeeded(schoolId);

  try {
    const body = await req.json();
    const roleCode = String(body.roleCode || '').trim().toUpperCase();
    const permissions: string[] = Array.isArray(body.permissions)
      ? body.permissions.map((p: unknown) => String(p).trim()).filter(Boolean)
      : [];

    if (!roleCode) {
      return NextResponse.json({ error: 'roleCode is required.' }, { status: 400 });
    }

    // Prevent locking out Super Admin
    if (roleCode === 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'SUPER_ADMIN permissions are locked and always unrestricted.' },
        { status: 400 }
      );
    }

    // Prevent School Admin from stripping their own RBAC edit capability
    if (
      roleCode === 'SCHOOL_ADMIN' &&
      !auth.rbac.isSuperAdmin &&
      (!permissions.includes('roles.view') || !permissions.includes('roles.edit') || !permissions.includes('settings.view'))
    ) {
      return NextResponse.json(
        {
          error:
            'Safety check: School Admin must retain settings.view, roles.view, and roles.edit to prevent administrative lockout.',
        },
        { status: 400 }
      );
    }

    const dbRole = await prisma.rbacRole.findUnique({
      where: { schoolId_roleCode: { schoolId, roleCode } },
    });
    if (!dbRole) {
      return NextResponse.json({ error: `Role ${roleCode} not found.` }, { status: 404 });
    }

    const validPerms = await prisma.rbacPermission.findMany({
      where: { permissionCode: { in: permissions } },
      select: { id: true, permissionCode: true },
    });

    await prisma.$transaction([
      prisma.rbacRolePermission.deleteMany({
        where: { roleId: dbRole.id },
      }),
      prisma.rbacRolePermission.createMany({
        data: validPerms.map((p) => ({
          roleId: dbRole.id,
          permissionId: p.id,
          isAllowed: true,
        })),
        skipDuplicates: true,
      }),
    ]);

    invalidateRbacCache(schoolId);

    await logRbacAudit(auth.user, 'RBAC_ROLE_PERMISSIONS_UPDATED', 'RbacRole', dbRole.id, {
      roleCode,
      permissionCount: validPerms.length,
      samplePermissions: validPerms.slice(0, 12).map((p) => p.permissionCode),
    });

    return NextResponse.json({
      success: true,
      roleCode,
      permissions: validPerms.map((p) => p.permissionCode).sort(),
    });
  } catch (error: unknown) {
    console.error('[PUT /api/v1/rbac/matrix]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update role permissions' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRbacPermission('roles.edit', {
    resourceLabel: 'RBAC_OVERRIDE_OR_ROLE_UPDATE',
  });
  if (auth.error) return auth.error;

  const schoolId = auth.rbac.schoolId;
  await ensureRbacSeeded(schoolId);

  try {
    const body = await req.json();
    const action = String(body.action || '').trim().toUpperCase();

    if (action === 'SET_USER_OVERRIDE') {
      const targetUserId = String(body.userId || '').trim();
      const permissionCode = String(body.permissionCode || '').trim();
      const mode = String(body.mode || '').trim().toUpperCase(); // ALLOW | DENY | REMOVE
      const reason = body.reason ? String(body.reason).trim() : null;

      if (!targetUserId || !permissionCode || !['ALLOW', 'DENY', 'REMOVE'].includes(mode)) {
        return NextResponse.json(
          { error: 'userId, permissionCode, and mode (ALLOW | DENY | REMOVE) are required.' },
          { status: 400 }
        );
      }

      const targetUser = await prisma.user.findFirst({
        where: { id: targetUserId, schoolId },
        select: { id: true, email: true, role: true },
      });
      if (!targetUser) {
        return NextResponse.json({ error: 'User not found in this institution.' }, { status: 404 });
      }
      if (targetUser.role === 'SUPER_ADMIN' && !auth.rbac.isSuperAdmin) {
        return NextResponse.json(
          { error: 'Only a Super Admin can modify overrides for a Super Admin account.' },
          { status: 403 }
        );
      }

      const perm = await prisma.rbacPermission.findUnique({
        where: { permissionCode },
        select: { id: true, permissionCode: true },
      });
      if (!perm) {
        return NextResponse.json({ error: `Unknown permission code: ${permissionCode}` }, { status: 400 });
      }

      if (mode === 'REMOVE') {
        await prisma.rbacUserPermission.deleteMany({
          where: { userId: targetUserId, permissionId: perm.id },
        });
        invalidateRbacCache(schoolId, targetUserId);
        await logRbacAudit(auth.user, 'RBAC_USER_OVERRIDE_REMOVED', 'RbacUserPermission', targetUserId, {
          targetEmail: targetUser.email,
          permissionCode,
        });
        return NextResponse.json({ success: true, removed: true });
      }

      const isAllowed = mode === 'ALLOW';
      await prisma.rbacUserPermission.upsert({
        where: { userId_permissionId: { userId: targetUserId, permissionId: perm.id } },
        create: {
          userId: targetUserId,
          permissionId: perm.id,
          isAllowed,
          reason,
          grantedById: auth.user.id,
        },
        update: {
          isAllowed,
          reason,
          grantedById: auth.user.id,
        },
      });

      invalidateRbacCache(schoolId, targetUserId);

      await logRbacAudit(auth.user, 'RBAC_USER_OVERRIDE_SET', 'RbacUserPermission', targetUserId, {
        targetEmail: targetUser.email,
        permissionCode,
        isAllowed,
        reason,
      });

      return NextResponse.json({ success: true, permissionCode, isAllowed });
    }

    if (action === 'ASSIGN_USER_ROLE' || action === 'REMOVE_USER_ROLE') {
      const targetUserId = String(body.userId || '').trim();
      const roleCode = String(body.roleCode || '').trim().toUpperCase();

      if (!targetUserId || !roleCode) {
        return NextResponse.json({ error: 'userId and roleCode are required.' }, { status: 400 });
      }

      // Prevent privilege escalation to SUPER_ADMIN by non-Super Admin
      if (roleCode === 'SUPER_ADMIN' && !auth.rbac.isSuperAdmin) {
        return NextResponse.json(
          { error: 'Privilege escalation blocked: Only a Super Admin can assign or remove SUPER_ADMIN.' },
          { status: 403 }
        );
      }

      const targetUser = await prisma.user.findFirst({
        where: { id: targetUserId, schoolId },
        select: { id: true, email: true, role: true },
      });
      if (!targetUser) {
        return NextResponse.json({ error: 'User not found in this institution.' }, { status: 404 });
      }

      const dbRole = await prisma.rbacRole.findUnique({
        where: { schoolId_roleCode: { schoolId, roleCode } },
      });
      if (!dbRole) {
        return NextResponse.json({ error: `Role ${roleCode} not found.` }, { status: 404 });
      }

      if (action === 'ASSIGN_USER_ROLE') {
        await prisma.rbacUserRole.upsert({
          where: {
            userId_roleId_institutionId: {
              userId: targetUserId,
              roleId: dbRole.id,
              institutionId: schoolId,
            },
          },
          create: {
            userId: targetUserId,
            roleId: dbRole.id,
            institutionId: schoolId,
            assignedById: auth.user.id,
          },
          update: {
            assignedById: auth.user.id,
          },
        });
        invalidateRbacCache(schoolId, targetUserId);
        await logRbacAudit(auth.user, 'RBAC_USER_ROLE_ASSIGNED', 'RbacUserRole', targetUserId, {
          targetEmail: targetUser.email,
          roleCode,
        });
        return NextResponse.json({ success: true, assigned: roleCode });
      } else {
        const lastAdminCheck = await assertLastSuperAdminSafe(targetUserId, {
          nextRole: targetUser.role === roleCode ? 'TEACHER' : targetUser.role,
        });
        if (lastAdminCheck) return lastAdminCheck;

        await prisma.rbacUserRole.deleteMany({
          where: { userId: targetUserId, roleId: dbRole.id, institutionId: schoolId },
        });
        invalidateRbacCache(schoolId, targetUserId);
        await logRbacAudit(auth.user, 'RBAC_USER_ROLE_REMOVED', 'RbacUserRole', targetUserId, {
          targetEmail: targetUser.email,
          roleCode,
        });
        return NextResponse.json({ success: true, removed: roleCode });
      }
    }

    if (action === 'RESET_ROLE_DEFAULTS') {
      const roleCode = String(body.roleCode || '').trim().toUpperCase();
      if (!roleCode || roleCode === 'SUPER_ADMIN') {
        return NextResponse.json({ error: 'Valid non-SUPER_ADMIN roleCode is required.' }, { status: 400 });
      }
      const dbRole = await prisma.rbacRole.findUnique({
        where: { schoolId_roleCode: { schoolId, roleCode } },
      });
      if (!dbRole) {
        return NextResponse.json({ error: `Role ${roleCode} not found.` }, { status: 404 });
      }

      const defaults = DEFAULT_ROLE_PERMISSIONS[roleCode] || ['dashboard.view'];
      const validPerms = await prisma.rbacPermission.findMany({
        where: { permissionCode: { in: defaults } },
        select: { id: true, permissionCode: true },
      });

      await prisma.$transaction([
        prisma.rbacRolePermission.deleteMany({ where: { roleId: dbRole.id } }),
        prisma.rbacRolePermission.createMany({
          data: validPerms.map((p) => ({
            roleId: dbRole.id,
            permissionId: p.id,
            isAllowed: true,
          })),
          skipDuplicates: true,
        }),
      ]);

      invalidateRbacCache(schoolId);
      await logRbacAudit(auth.user, 'RBAC_ROLE_RESET', 'RbacRole', dbRole.id, { roleCode });
      return NextResponse.json({
        success: true,
        roleCode,
        permissions: validPerms.map((p) => p.permissionCode).sort(),
      });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: unknown) {
    console.error('[POST /api/v1/rbac/matrix]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update RBAC assignment' },
      { status: 500 }
    );
  }
}
