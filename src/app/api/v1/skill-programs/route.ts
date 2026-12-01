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

const FACULTY_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'];

export async function GET() {
  try {
    const user = await requireAuth();
    const { strictSchoolWhere } = getInstitutionScope(user);

    const [programs, students] = await Promise.all([
      prisma.skillProgram.findMany({
        where: { ...strictSchoolWhere, isActive: true },
        include: {
          enrollments: {
            include: {
              student: { include: { user: { select: { firstName: true, lastName: true } } } },
            },
            orderBy: { enrolledAt: 'desc' },
          },
          sessions: { orderBy: { sessionDate: 'desc' }, take: 15 },
          _count: { select: { enrollments: true, sessions: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.studentProfile.findMany({
        where: { isArchived: false },
        select: { id: true, admissionNumber: true, user: { select: { firstName: true, lastName: true } } },
        take: 200,
      }),
    ]);

    return apiOk({
      programs,
      students: students.map((s) => ({
        id: s.id,
        admissionNumber: s.admissionNumber,
        name: `${s.user.firstName} ${s.user.lastName}`,
      })),
      canManage: FACULTY_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/skill-programs');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_PROGRAM') {
      if (!FACULTY_ROLES.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'Faculty/Admin only.');
      const name = validateRequiredString(body.name, 'Program / Club name', 2, 160);
      const instructorName = validateRequiredString(body.instructorName || `${user.firstName} ${user.lastName}`, 'Instructor');

      const program = await prisma.skillProgram.create({
        data: {
          schoolId,
          name,
          category: String(body.category || 'CLUB').toUpperCase(),
          description: body.description ? String(body.description).trim() : null,
          instructorName,
          scheduleText: body.scheduleText ? String(body.scheduleText).trim() : 'Every Friday, 3:00 PM',
          maxCapacity: Math.max(5, Number(body.maxCapacity || 40)),
          isActive: true,
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'CREATE_SKILL_PROGRAM',
        module: 'ACADEMICS',
        recordId: program.id,
        newValue: JSON.stringify({ name, category: program.category }),
      });

      return apiOk({ program }, 201);
    }

    if (action === 'ENROLL_STUDENT') {
      const programId = validateRequiredString(body.programId, 'Program ID');
      const studentId = body.studentId || user.studentProfileId;
      if (!studentId) throw new ApiError(400, 'VALIDATION_ERROR', 'Student ID required.');

      const prog = await prisma.skillProgram.findUnique({
        where: { id: programId },
        include: { _count: { select: { enrollments: true } } },
      });
      if (!prog) throw new ApiError(404, 'NOT_FOUND', 'Skill program not found.');
      if (prog._count.enrollments >= prog.maxCapacity) {
        throw new ApiError(409, 'CAPACITY_FULL', `Program "${prog.name}" has reached max capacity (${prog.maxCapacity}).`);
      }

      const enrollment = await prisma.skillProgramEnrollment.upsert({
        where: { programId_studentId: { programId, studentId } },
        update: {},
        create: { programId, studentId, status: 'ACTIVE' },
      });
      return apiOk({ enrollment }, 201);
    }

    if (action === 'LOG_SESSION_ATTENDANCE') {
      if (!FACULTY_ROLES.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'Faculty/Admin only.');
      const programId = validateRequiredString(body.programId, 'Program ID');
      const topic = validateRequiredString(body.topic, 'Session topic', 2, 200);
      const attendedIds: string[] = Array.isArray(body.attendedStudentIds) ? body.attendedStudentIds : [];

      const session = await prisma.$transaction(async (tx) => {
        const s = await tx.skillProgramSession.create({
          data: {
            programId,
            sessionDate: body.sessionDate ? new Date(body.sessionDate) : new Date(),
            topic,
            attendedStudentIdsJson: JSON.stringify(attendedIds),
            notes: body.notes || null,
          },
        });

        await tx.skillProgramEnrollment.updateMany({
          where: { programId },
          data: { sessionsTotal: { increment: 1 } },
        });

        if (attendedIds.length > 0) {
          await tx.skillProgramEnrollment.updateMany({
            where: { programId, studentId: { in: attendedIds } },
            data: { attendanceCount: { increment: 1 } },
          });
        }

        return s;
      });

      return apiOk({ session }, 201);
    }

    if (action === 'SAVE_ASSESSMENT') {
      if (!FACULTY_ROLES.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'Faculty/Admin only.');
      const enrollmentId = validateRequiredString(body.enrollmentId, 'Enrollment ID');
      const assessmentGrade = validateRequiredString(body.assessmentGrade, 'Assessment grade', 1, 16);

      const updated = await prisma.skillProgramEnrollment.update({
        where: { id: enrollmentId },
        data: {
          assessmentGrade,
          remarks: body.remarks ? String(body.remarks).trim() : null,
          status: body.status || 'COMPLETED',
        },
      });
      return apiOk({ enrollment: updated });
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown skill program action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/skill-programs');
  }
}
