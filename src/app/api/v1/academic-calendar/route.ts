import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  validateRequiredString,
} from '@/lib/api/foundation';

const MANAGE_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolWhere } = getInstitutionScope(user);
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category') || undefined;

    const events = await prisma.schoolEvent.findMany({
      where: {
        ...schoolWhere,
        ...(category ? { category: category.toUpperCase() } : {}),
      },
      orderBy: { startDate: 'asc' },
      take: 150,
    });

    return apiOk({
      events,
      canManage: MANAGE_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/academic-calendar');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!MANAGE_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only Principal or Admin can publish academic calendar events.');
    }

    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const title = validateRequiredString(body.title, 'Event title', 2, 160);
    const startDate = new Date(String(body.startDate || ''));
    if (isNaN(startDate.getTime())) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Valid startDate is required.');
    }
    const endDate = body.endDate ? new Date(String(body.endDate)) : startDate;

    const created = await prisma.schoolEvent.create({
      data: {
        schoolId,
        title,
        description: body.description ? String(body.description).trim() : null,
        startDate,
        endDate: isNaN(endDate.getTime()) ? startDate : endDate,
        category: String(body.category || 'ACADEMIC').toUpperCase(),
        venue: body.venue ? String(body.venue).trim() : 'School Campus',
        targetRole: String(body.targetRole || 'ALL').toUpperCase(),
        color: body.color || '#F2545B',
      },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'CREATE_CALENDAR_EVENT',
      module: 'ACADEMICS',
      recordId: created.id,
      newValue: JSON.stringify({ title: created.title, category: created.category }),
    });

    return apiOk({ event: created }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/academic-calendar');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!MANAGE_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only Principal or Admin can remove calendar events.');
    }
    const { searchParams } = new URL(req.url);
    const id = validateRequiredString(searchParams.get('id'), 'Event ID');
    await prisma.schoolEvent.delete({ where: { id } });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/academic-calendar');
  }
}
