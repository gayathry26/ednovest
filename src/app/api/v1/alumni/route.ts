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

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId, isSuperAdmin } = getInstitutionScope(user);
    const tenantWhere = isSuperAdmin ? {} : { student: { user: { schoolId } } };

    const { searchParams } = new URL(req.url);
    const year = searchParams.get('graduationYear') || undefined;
    const q = searchParams.get('q')?.trim() || '';

    const [alumni, activeStudents] = await Promise.all([
      prisma.alumniRecord.findMany({
        where: {
          ...tenantWhere,
          ...(year ? { graduationYear: year } : {}),
          ...(q
            ? {
                OR: [
                  { currentPursuit: { contains: q } },
                  { student: { admissionNumber: { contains: q } } },
                  { student: { user: { firstName: { contains: q } } } },
                  { student: { user: { lastName: { contains: q } } } },
                ],
              }
            : {}),
        },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true, email: true, phone: true } },
              _count: { select: { achievements: true } },
            },
          },
        },
        orderBy: [{ graduationYear: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.studentProfile.findMany({
        where: {
          ...(isSuperAdmin ? {} : { user: { schoolId } }),
          isArchived: false,
          alumniRecord: null,
        },
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          enrollments: {
            where: { status: 'ACTIVE' },
            include: { class: true, section: true },
            take: 1,
          },
        },
        orderBy: { user: { firstName: 'asc' } },
        take: 200,
      }),
    ]);

    const years = Array.from(new Set(alumni.map((a) => a.graduationYear))).sort().reverse();

    return apiOk({
      alumni,
      graduationYears: years,
      eligibleStudents: activeStudents.map((s) => ({
        id: s.id,
        admissionNumber: s.admissionNumber,
        name: `${s.user.firstName} ${s.user.lastName}`,
        email: s.user.email,
        currentClass: s.enrollments[0]
          ? `${s.enrollments[0].class.name}-${s.enrollments[0].section.name}`
          : 'Unassigned',
      })),
      canManage: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/alumni');
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'LIFECYCLE', 'CREATE');
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const studentId = validateRequiredString(body.studentId, 'Student');
    const graduationYear = validateRequiredString(body.graduationYear || String(new Date().getFullYear()), 'Graduation year');

    const record = await prisma.$transaction(async (tx) => {
      const student = await tx.studentProfile.findUnique({
        where: { id: studentId },
        include: {
          user: true,
          enrollments: { where: { status: 'ACTIVE' }, include: { class: true }, take: 1 },
          alumniRecord: true,
        },
      });
      if (!student) throw new ApiError(404, 'NOT_FOUND', 'Student not found.');
      if (student.alumniRecord) {
        throw new ApiError(409, 'CONFLICT', 'This student already has an Alumni record.');
      }

      const finalClass =
        body.finalClass || student.enrollments[0]?.class?.name || 'Class 12';

      await tx.studentProfile.update({
        where: { id: studentId },
        data: {
          lifecycleStage: 'ALUMNI',
          leavingReason: body.leavingReason || 'Graduated',
        },
      });

      await tx.studentEnrollment.updateMany({
        where: { studentId, status: 'ACTIVE' },
        data: { status: 'GRADUATED' },
      });

      return tx.alumniRecord.create({
        data: {
          studentId,
          graduationYear,
          finalClass,
          passingMarksPercent:
            body.passingMarksPercent !== undefined && body.passingMarksPercent !== ''
              ? Number(body.passingMarksPercent)
              : null,
          conduct: String(body.conduct || 'EXCELLENT').toUpperCase(),
          currentPursuit: body.currentPursuit ? String(body.currentPursuit).trim() : null,
          contactEmail: body.contactEmail ? String(body.contactEmail).trim() : student.user.email,
          contactPhone: body.contactPhone ? String(body.contactPhone).trim() : student.emergencyContact,
          notes: body.notes ? String(body.notes).trim() : null,
        },
      });
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'GRADUATE_TO_ALUMNI',
      module: 'LIFECYCLE',
      recordId: record.id,
      newValue: JSON.stringify({ studentId, graduationYear, finalClass: record.finalClass }),
    });

    return apiOk({ alumni: record }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/alumni');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'LIFECYCLE', 'EDIT');

    const body = await req.json();
    const id = validateRequiredString(body.id, 'Alumni record ID');

    const updated = await prisma.alumniRecord.update({
      where: { id },
      data: {
        currentPursuit: body.currentPursuit !== undefined ? String(body.currentPursuit).trim() : undefined,
        contactEmail: body.contactEmail !== undefined ? String(body.contactEmail).trim() : undefined,
        contactPhone: body.contactPhone !== undefined ? String(body.contactPhone).trim() : undefined,
        conduct: body.conduct ? String(body.conduct).toUpperCase() : undefined,
        notes: body.notes !== undefined ? String(body.notes).trim() : undefined,
      },
    });

    return apiOk({ alumni: updated });
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/alumni');
  }
}
