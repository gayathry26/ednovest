import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  validateEmail,
  validateRequiredString,
} from '@/lib/api/foundation';
import { assertStudentAccess } from '@/services/studentAccess.service';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: studentId } = await context.params;
    await assertStudentAccess(user, studentId);

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        parents: { include: { parent: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } } } } },
        enrollments: { include: { class: true, section: true, academicYear: true }, orderBy: { createdAt: 'desc' } },
        previousSchools: { orderBy: { createdAt: 'desc' } },
        documents: { orderBy: { createdAt: 'desc' } },
        achievements: { orderBy: { achievementDate: 'desc' } },
        housePoints: { orderBy: { awardedDate: 'desc' } },
        disciplineIncidents: { orderBy: { incidentDate: 'desc' } },
        healthProfile: true,
        clinicVisits: { orderBy: { visitDate: 'desc' }, take: 20 },
        alumniRecord: true,
        _count: { select: { attendance: true, invoices: true } },
      },
    });

    if (!student) throw new ApiError(404, 'NOT_FOUND', 'Student profile not found.');

    return apiOk({ student });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/students/[id]/lifecycle-records');
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    await requireEffectivePermission(user, 'STUDENTS', 'EDIT');
    const { id: studentId } = await context.params;
    await assertStudentAccess(user, studentId);
    const { schoolId } = getInstitutionScope(user);

    const body = await req.json();
    const { action } = body;

    if (action === 'LINK_GUARDIAN') {
      const email = validateEmail(body.email);
      const firstName = validateRequiredString(body.firstName || 'Parent', 'Guardian first name');
      const lastName = String(body.lastName || 'Guardian').trim();
      const relation = String(body.relation || 'Father').trim();
      const phone = body.phone ? String(body.phone).trim() : null;
      const occupation = body.occupation ? String(body.occupation).trim() : 'Professional';
      const isPrimary = Boolean(body.isPrimary ?? true);

      const passHash = await hashPassword('password123');

      const mapRecord = await prisma.$transaction(async (tx) => {
        let parentUser = await tx.user.findUnique({
          where: { email },
          include: { parentProfile: true },
        });

        let parentProfileId = parentUser?.parentProfile?.id;

        if (!parentUser) {
          parentUser = await tx.user.create({
            data: {
              schoolId,
              email,
              username: `par_${email.split('@')[0].replace(/[^a-z0-9]/gi, '')}_${Date.now().toString().slice(-4)}`,
              passwordHash: passHash,
              role: 'PARENT',
              firstName,
              lastName,
              phone,
            },
            include: { parentProfile: true },
          });
        }

        if (!parentProfileId) {
          const pp = await tx.parentProfile.create({
            data: {
              userId: parentUser.id,
              relation,
              occupation,
              phone,
            },
          });
          parentProfileId = pp.id;
        }

        return tx.studentParentMap.upsert({
          where: { studentId_parentId: { studentId, parentId: parentProfileId } },
          update: { isPrimary },
          create: { studentId, parentId: parentProfileId, isPrimary },
          include: { parent: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } } },
        });
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'LINK_STUDENT_GUARDIAN',
        module: 'STUDENTS',
        recordId: studentId,
        newValue: JSON.stringify({ guardianEmail: email, relation }),
      });

      return apiOk({ guardianLink: mapRecord }, 201);
    }

    if (action === 'ADD_PREVIOUS_SCHOOL') {
      const schoolName = validateRequiredString(body.schoolName, 'Previous school name');
      const created = await prisma.previousSchoolRecord.create({
        data: {
          studentId,
          schoolName,
          board: String(body.board || 'CBSE').trim(),
          lastClassAttended: body.lastClassAttended ? String(body.lastClassAttended).trim() : null,
          yearOfLeaving: body.yearOfLeaving ? String(body.yearOfLeaving).trim() : null,
          tcNumber: body.tcNumber ? String(body.tcNumber).trim() : null,
          percentageOrGrade: body.percentageOrGrade ? String(body.percentageOrGrade).trim() : null,
          city: body.city ? String(body.city).trim() : null,
          remarks: body.remarks ? String(body.remarks).trim() : null,
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'ADD_PREVIOUS_SCHOOL',
        module: 'STUDENTS',
        recordId: created.id,
        newValue: JSON.stringify({ studentId, schoolName }),
      });

      return apiOk({ previousSchool: created }, 201);
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown lifecycle record action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/students/[id]/lifecycle-records');
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    await requireEffectivePermission(user, 'STUDENTS', 'EDIT');
    const { id: studentId } = await context.params;
    await assertStudentAccess(user, studentId);

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const recordId = validateRequiredString(searchParams.get('recordId'), 'recordId');

    if (type === 'guardian') {
      await prisma.studentParentMap.delete({ where: { id: recordId } });
      return apiOk({ unlinked: true, id: recordId });
    }
    if (type === 'previousSchool') {
      await prisma.previousSchoolRecord.delete({ where: { id: recordId } });
      return apiOk({ deleted: true, id: recordId });
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Specify type=guardian or type=previousSchool');
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/students/[id]/lifecycle-records');
  }
}
