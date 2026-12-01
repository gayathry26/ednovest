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
  validateDateRange,
  validateRequiredString,
} from '@/lib/api/foundation';

export async function GET() {
  try {
    const user = await requireAuth();
    const { schoolWhere } = getInstitutionScope(user);

    const academicYears = await prisma.academicYear.findMany({
      where: schoolWhere,
      include: {
        _count: { select: { enrollments: true, classes: true, timetables: true, exams: true } },
      },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });

    return apiOk({ academicYears });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/academic-years');
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'CREATE');
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const name = validateRequiredString(body.name, 'Academic year name', 4, 40);
    const { startDate, endDate } = validateDateRange(body.startDate, body.endDate);
    const setAsCurrent = Boolean(body.isCurrent);

    const created = await prisma.$transaction(async (tx) => {
      if (setAsCurrent) {
        await tx.academicYear.updateMany({
          where: { OR: [{ schoolId }, { schoolId: null }], isCurrent: true },
          data: { isCurrent: false },
        });
      }
      return tx.academicYear.create({
        data: {
          schoolId,
          name,
          startDate,
          endDate,
          isCurrent: setAsCurrent,
          status: setAsCurrent ? 'ACTIVE' : 'UPCOMING',
          isLocked: false,
        },
      });
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'CREATE_ACADEMIC_YEAR',
      module: 'SETTINGS',
      recordId: created.id,
      newValue: JSON.stringify({ name: created.name, isCurrent: created.isCurrent }),
    });

    return apiOk({ academicYear: created }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/academic-years');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'SETTINGS', 'EDIT');
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const id = validateRequiredString(body.id, 'Academic Year ID');
    const action = String(body.action || 'UPDATE').toUpperCase();

    const existing = await prisma.academicYear.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Academic year not found.');
    assertInstitutionAccess(admin, existing.schoolId);

    const updated = await prisma.$transaction(async (tx) => {
      if (action === 'SET_CURRENT') {
        if (existing.isLocked) {
          throw new ApiError(400, 'LOCKED_YEAR', 'Cannot activate a locked historical academic year.');
        }
        await tx.academicYear.updateMany({
          where: { OR: [{ schoolId }, { schoolId: null }], isCurrent: true },
          data: { isCurrent: false },
        });
        return tx.academicYear.update({
          where: { id },
          data: { isCurrent: true, status: 'ACTIVE' },
        });
      }

      if (action === 'LOCK') {
        if (existing.isCurrent) {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Activate another academic year before locking the current session.');
        }
        return tx.academicYear.update({
          where: { id },
          data: { isLocked: true, status: 'CLOSED', closedAt: new Date(), closedById: admin.id },
        });
      }

      if (action === 'UNLOCK') {
        return tx.academicYear.update({
          where: { id },
          data: { isLocked: false, status: 'ACTIVE' },
        });
      }

      const data: any = {};
      if (body.name) data.name = validateRequiredString(body.name, 'Academic year name', 4, 40);
      if (body.startDate && body.endDate) {
        const range = validateDateRange(body.startDate, body.endDate);
        data.startDate = range.startDate;
        data.endDate = range.endDate;
      }
      return tx.academicYear.update({ where: { id }, data });
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: `ACADEMIC_YEAR_${action}`,
      module: 'SETTINGS',
      recordId: updated.id,
      newValue: JSON.stringify({ name: updated.name, isCurrent: updated.isCurrent, isLocked: updated.isLocked }),
    });

    return apiOk({ academicYear: updated });
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/academic-years');
  }
}
