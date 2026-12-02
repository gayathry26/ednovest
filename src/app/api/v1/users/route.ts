import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  assertInstitutionAccess,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  validateEmail,
  validatePasswordStrength,
  validateRequiredString,
  validateRole,
} from '@/lib/api/foundation';
import { assertLastSuperAdminSafe, invalidateRbacCache } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    await requireEffectivePermission(user, 'SETTINGS', 'VIEW');
    const { strictSchoolWhere } = getInstitutionScope(user);

    const { searchParams } = new URL(req.url);
    const role = searchParams.get('role') || undefined;
    const status = searchParams.get('status') || undefined; // active | inactive
    const q = searchParams.get('q')?.trim() || '';

    const users = await prisma.user.findMany({
      where: {
        ...strictSchoolWhere,
        ...(role ? { role } : {}),
        ...(status === 'active' ? { isActive: true } : status === 'inactive' ? { isActive: false } : {}),
        ...(q
          ? {
              OR: [
                { email: { contains: q } },
                { username: { contains: q } },
                { firstName: { contains: q } },
                { lastName: { contains: q } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        schoolId: true,
        branchId: true,
        preferredLanguage: true,
        lastLoginAt: true,
        createdAt: true,
        studentProfile: { select: { id: true, admissionNumber: true } },
        teacherProfile: { select: { id: true, employeeCode: true } },
        staffProfile: { select: { id: true, employeeCode: true } },
        parentProfile: { select: { id: true } },
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });

    return apiOk({ users, total: users.length });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/users');
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'CREATE');
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const email = validateEmail(body.email);
    const firstName = validateRequiredString(body.firstName, 'First name', 1, 80);
    const lastName = validateRequiredString(body.lastName, 'Last name', 1, 80);
    const role = validateRole(body.role);
    const password = validatePasswordStrength(body.password);
    const username =
      String(body.username || '').trim() ||
      email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') + '_' + Date.now().toString().slice(-4);
    const phone = body.phone ? String(body.phone).trim() : null;
    const branchId = body.branchId ? String(body.branchId).trim() : null;

    // Non-SUPER_ADMIN cannot create SUPER_ADMIN accounts
    if (role === 'SUPER_ADMIN' && admin.role !== 'SUPER_ADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Only SUPER_ADMIN can provision SUPER_ADMIN accounts.');
    }

    if (branchId) {
      const branch = await prisma.campusBranch.findUnique({ where: { id: branchId } });
      if (!branch) throw new ApiError(400, 'INVALID_REFERENCE', 'Selected branch does not exist.');
      assertInstitutionAccess(admin, branch.schoolId);
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.user.create({
      data: {
        email,
        username,
        passwordHash,
        role,
        firstName,
        lastName,
        phone,
        schoolId,
        branchId,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        schoolId: true,
        branchId: true,
        createdAt: true,
      },
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'CREATE_USER',
      module: 'SETTINGS',
      recordId: created.id,
      newValue: JSON.stringify({ email: created.email, role: created.role }),
    });

    return apiOk({ user: created }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/users');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'EDIT');

    const body = await req.json();
    const id = validateRequiredString(body.id, 'User ID');

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    assertInstitutionAccess(admin, existing.schoolId);

    const nextRole = body.role ? validateRole(body.role) : existing.role;
    if (nextRole === 'SUPER_ADMIN' && admin.role !== 'SUPER_ADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Only SUPER_ADMIN can assign SUPER_ADMIN role.');
    }

    const nextIsActive = body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;
    if (existing.id === admin.id && !nextIsActive) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'You cannot deactivate your own active account.');
    }

    const lastAdminErr = await assertLastSuperAdminSafe(id, { nextRole, nextIsActive });
    if (lastAdminErr) return lastAdminErr;

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id },
        data: {
          firstName: body.firstName !== undefined ? validateRequiredString(body.firstName, 'First name') : existing.firstName,
          lastName: body.lastName !== undefined ? validateRequiredString(body.lastName, 'Last name') : existing.lastName,
          phone: body.phone !== undefined ? (String(body.phone).trim() || null) : existing.phone,
          role: nextRole,
          branchId: body.branchId !== undefined ? (String(body.branchId).trim() || null) : existing.branchId,
          isActive: nextIsActive,
        },
        select: {
          id: true,
          email: true,
          username: true,
          role: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          schoolId: true,
          branchId: true,
        },
      });

      // Immediately revoke sessions if user was deactivated
      if (!nextIsActive) {
        await tx.userSession.updateMany({
          where: { userId: id, isActive: true },
          data: { isActive: false, revokedAt: new Date() },
        });
      }
      return u;
    });

    await logAudit({
      schoolId: admin.schoolId,
      userId: admin.id,
      action: 'UPDATE_USER',
      module: 'SETTINGS',
      recordId: updated.id,
      previousValue: JSON.stringify({ role: existing.role, isActive: existing.isActive }),
      newValue: JSON.stringify({ role: updated.role, isActive: updated.isActive }),
    });

    invalidateRbacCache(existing.schoolId || undefined, id);

    return apiOk({ user: updated });
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/users');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'DELETE');

    const { searchParams } = new URL(req.url);
    const id = validateRequiredString(searchParams.get('id'), 'User ID');
    if (id === admin.id) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Cannot deactivate your own account.');
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    assertInstitutionAccess(admin, existing.schoolId);

    const lastAdminErr = await assertLastSuperAdminSafe(id, { nextIsActive: false });
    if (lastAdminErr) return lastAdminErr;

    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { isActive: false } }),
      prisma.userSession.updateMany({
        where: { userId: id, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      }),
    ]);

    invalidateRbacCache(existing.schoolId || undefined, id);

    await logAudit({
      schoolId: admin.schoolId,
      userId: admin.id,
      action: 'DEACTIVATE_USER',
      module: 'SETTINGS',
      recordId: id,
      newValue: `Deactivated ${existing.email} and revoked active sessions`,
    });

    return apiOk({ deactivated: true, id });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/users');
  }
}
