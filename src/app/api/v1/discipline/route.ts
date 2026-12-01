import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  validateRequiredString,
} from '@/lib/api/foundation';
import { assertStudentAccess, getScopedStudentWhere } from '@/services/studentAccess.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const studentWhere = await getScopedStudentWhere(user);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || undefined;
    const severity = searchParams.get('severity') || undefined;
    const studentId = searchParams.get('studentId') || undefined;

    const [incidents, students] = await Promise.all([
      prisma.disciplineIncident.findMany({
        where: {
          student: studentWhere,
          ...(status ? { status } : {}),
          ...(severity ? { severity } : {}),
          ...(studentId ? { studentId } : {}),
        },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true } },
              enrollments: {
                where: { status: 'ACTIVE' },
                include: { class: true, section: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { incidentDate: 'desc' },
        take: 100,
      }),
      prisma.studentProfile.findMany({
        where: { ...studentWhere, isArchived: false },
        include: {
          user: { select: { firstName: true, lastName: true } },
          enrollments: {
            where: { status: 'ACTIVE' },
            include: { class: true, section: true },
            take: 1,
          },
        },
        orderBy: { user: { firstName: 'asc' } },
        take: 150,
      }),
    ]);

    return apiOk({
      incidents,
      students: students.map((s) => ({
        id: s.id,
        admissionNumber: s.admissionNumber,
        name: `${s.user.firstName} ${s.user.lastName}`,
        house: s.house || 'Emerald',
        classSection: s.enrollments[0]
          ? `${s.enrollments[0].class.name}-${s.enrollments[0].section.name}`
          : 'Unassigned',
      })),
      summary: {
        total: incidents.length,
        open: incidents.filter((i) => i.status === 'OPEN').length,
        counselling: incidents.filter((i) => i.status === 'COUNSELLING').length,
        resolved: incidents.filter((i) => i.status === 'RESOLVED').length,
        highSeverity: incidents.filter((i) => ['MAJOR', 'CRITICAL'].includes(i.severity)).length,
      },
      canManage: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER', 'COUNSELLOR'].includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/discipline');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER', 'COUNSELLOR'].includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only staff, faculty, or counsellors can record discipline incidents.');
    }

    const body = await req.json();
    const studentId = validateRequiredString(body.studentId, 'Student');
    const description = validateRequiredString(body.description, 'Incident description', 5, 2000);
    await assertStudentAccess(user, studentId);

    const { schoolId } = getInstitutionScope(user);
    const category = String(body.category || 'BEHAVIOUR').toUpperCase();
    const severity = String(body.severity || 'MINOR').toUpperCase();
    const actionTaken = body.actionTaken ? String(body.actionTaken).trim() : null;
    const meritPointsDelta = Number(body.meritPointsDelta || 0);
    const notifyParent = Boolean(body.notifyParent ?? true);
    const incidentDate = body.incidentDate ? new Date(body.incidentDate) : new Date();

    const incident = await prisma.$transaction(async (tx) => {
      const student = await tx.studentProfile.findUnique({
        where: { id: studentId },
        include: {
          user: true,
          parents: { include: { parent: { include: { user: true } } }, take: 1 },
        },
      });
      if (!student) throw new ApiError(404, 'NOT_FOUND', 'Student not found.');

      const created = await tx.disciplineIncident.create({
        data: {
          studentId,
          incidentDate,
          category,
          severity,
          description,
          actionTaken,
          meritPointsDelta,
          parentNotified: notifyParent,
          status: 'OPEN',
          reportedById: user.id,
        },
      });

      // Optionally deduct/adjust house points atomically
      if (meritPointsDelta !== 0) {
        await tx.housePointRecord.create({
          data: {
            studentId,
            house: student.house || 'Emerald',
            points: meritPointsDelta,
            category: 'DISCIPLINE',
            reason: `Discipline (${category}): ${description.slice(0, 120)}`,
            awardedById: user.id,
          },
        });
      }

      // Optionally notify linked guardian in-app
      if (notifyParent && student.parents[0]?.parent?.user) {
        await tx.notification.create({
          data: {
            userId: student.parents[0].parent.user.id,
            title: `Behaviour & Conduct Notice (${severity}): ${student.user.firstName}`,
            message: `A ${severity.toLowerCase()} ${category.toLowerCase()} note was recorded for ${student.user.firstName} ${student.user.lastName}: ${description.slice(0, 180)}`,
            type: 'ACADEMIC',
            link: `/dashboard/students/${studentId}`,
          },
        });
      }

      return created;
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'LOG_DISCIPLINE_INCIDENT',
      module: 'CAMPUS_SAFETY',
      recordId: incident.id,
      newValue: JSON.stringify({ studentId, category, severity, meritPointsDelta }),
    });

    return apiOk({ incident }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/discipline');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'COUNSELLOR', 'CLASS_TEACHER'].includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Insufficient permissions to update incident status.');
    }

    const body = await req.json();
    const id = validateRequiredString(body.id, 'Incident ID');
    const existing = await prisma.disciplineIncident.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Incident not found.');
    await assertStudentAccess(user, existing.studentId);

    const status = body.status ? String(body.status).toUpperCase() : existing.status;
    const updated = await prisma.disciplineIncident.update({
      where: { id },
      data: {
        status,
        actionTaken: body.actionTaken !== undefined ? String(body.actionTaken).trim() : existing.actionTaken,
        resolvedAt: status === 'RESOLVED' ? new Date() : existing.resolvedAt,
      },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'UPDATE_DISCIPLINE_INCIDENT',
      module: 'CAMPUS_SAFETY',
      recordId: id,
      previousValue: existing.status,
      newValue: status,
    });

    return apiOk({ incident: updated });
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/discipline');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    await requireEffectivePermission(user, 'CAMPUS_SAFETY', 'DELETE');
    const { searchParams } = new URL(req.url);
    const id = validateRequiredString(searchParams.get('id'), 'Incident ID');

    const existing = await prisma.disciplineIncident.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Incident not found.');

    await prisma.disciplineIncident.delete({ where: { id } });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/discipline');
  }
}
