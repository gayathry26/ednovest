import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  assertInstitutionAccess,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  validateRequiredString,
} from '@/lib/api/foundation';

export async function GET() {
  try {
    const user = await requireAuth();
    const { schoolWhere } = getInstitutionScope(user);

    const departments = await prisma.department.findMany({
      where: { ...schoolWhere, isActive: true },
      include: {
        _count: { select: { teachers: true, staffProfiles: true } },
      },
      orderBy: { name: 'asc' },
    });

    return apiOk({ departments });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/departments');
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'CREATE');
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const name = validateRequiredString(body.name, 'Department name', 2, 100);
    const code = body.code ? String(body.code).trim().toUpperCase().slice(0, 20) : null;
    const headName = body.headName ? String(body.headName).trim().slice(0, 100) : null;

    const existing = await prisma.department.findFirst({
      where: { name, OR: [{ schoolId }, { schoolId: null }], isActive: true },
    });
    if (existing) {
      throw new ApiError(409, 'CONFLICT', `Department "${name}" already exists.`);
    }

    const created = await prisma.department.create({
      data: { schoolId, name, code, headName, isActive: true },
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'CREATE_DEPARTMENT',
      module: 'SETTINGS',
      recordId: created.id,
      newValue: JSON.stringify({ name: created.name, code: created.code }),
    });

    return apiOk({ department: created }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/departments');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'EDIT');

    const body = await req.json();
    const id = validateRequiredString(body.id, 'Department ID');

    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Department not found.');
    assertInstitutionAccess(admin, existing.schoolId);

    const updated = await prisma.department.update({
      where: { id },
      data: {
        name: body.name ? validateRequiredString(body.name, 'Department name', 2, 100) : existing.name,
        code: body.code !== undefined ? (String(body.code).trim().toUpperCase() || null) : existing.code,
        headName: body.headName !== undefined ? (String(body.headName).trim() || null) : existing.headName,
      },
    });

    await logAudit({
      schoolId: admin.schoolId,
      userId: admin.id,
      action: 'UPDATE_DEPARTMENT',
      module: 'SETTINGS',
      recordId: updated.id,
      newValue: JSON.stringify({ name: updated.name, code: updated.code }),
    });

    return apiOk({ department: updated });
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/departments');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'DELETE');

    const { searchParams } = new URL(req.url);
    const id = validateRequiredString(searchParams.get('id'), 'Department ID');

    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Department not found.');
    assertInstitutionAccess(admin, existing.schoolId);

    await prisma.department.update({ where: { id }, data: { isActive: false } });

    await logAudit({
      schoolId: admin.schoolId,
      userId: admin.id,
      action: 'ARCHIVE_DEPARTMENT',
      module: 'SETTINGS',
      recordId: id,
      previousValue: existing.name,
    });

    return apiOk({ archived: true, id });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/departments');
  }
}
