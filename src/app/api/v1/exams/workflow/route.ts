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
import {
  ensureDefaultGradingSchemes,
  publishExamResultsAtomic,
} from '@/services/examinations.service';

const VERIFY_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'];
const LEADERSHIP_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
const PUBLISH_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'];

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const { searchParams } = new URL(req.url);
    const examId = searchParams.get('examId') || undefined;

    const [gradingSchemes, exams] = await Promise.all([
      ensureDefaultGradingSchemes(schoolId),
      prisma.exam.findMany({
        where: {
          ...(examId ? { id: examId } : {}),
          ...(['STUDENT', 'PARENT'].includes(user.role) ? { isPublished: true } : {}),
        },
        include: {
          academicYear: { select: { id: true, name: true } },
          gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
          schedules: {
            include: {
              subject: { include: { class: { select: { id: true, name: true } } } },
              _count: { select: { markEntries: true } },
            },
            orderBy: { examDate: 'asc' },
          },
          results: {
            include: {
              student: { include: { user: { select: { firstName: true, lastName: true } } } },
            },
            orderBy: { classRank: 'asc' },
          },
          _count: { select: { coScholasticGrades: true, results: true } },
        },
        orderBy: { startDate: 'desc' },
      }),
    ]);

    return apiOk({
      gradingSchemes,
      exams,
      canVerify: VERIFY_ROLES.includes(user.role),
      canApprove: LEADERSHIP_ROLES.includes(user.role),
      canPublish: PUBLISH_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/exams/workflow');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    // 1. VERIFY_MARKS
    if (action === 'VERIFY_MARKS') {
      if (!VERIFY_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only faculty or leadership can verify marks.');
      }
      const examId = validateRequiredString(body.examId, 'Exam ID');
      const exam = await prisma.exam.update({
        where: { id: examId },
        data: { status: 'VERIFIED', verifiedById: user.id, verifiedAt: new Date() },
      });
      await logAudit({
        schoolId,
        userId: user.id,
        action: 'VERIFY_EXAM_MARKS',
        module: 'EXAMS',
        recordId: examId,
        newValue: `Marks verified for ${exam.name}`,
      });
      return apiOk({ exam });
    }

    // 2. APPROVE_EXAM (Principal / VP / Admin)
    if (action === 'APPROVE_EXAM') {
      if (!LEADERSHIP_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only Principal, Vice Principal, or Admin can approve exam results.');
      }
      const examId = validateRequiredString(body.examId, 'Exam ID');
      const exam = await prisma.exam.update({
        where: { id: examId },
        data: { status: 'APPROVED', approvedById: user.id, approvedAt: new Date() },
      });
      await logAudit({
        schoolId,
        userId: user.id,
        action: 'APPROVE_EXAM',
        module: 'EXAMS',
        recordId: examId,
        newValue: `Principal approved ${exam.name} for result publishing`,
      });
      return apiOk({ exam });
    }

    // 3. PUBLISH_RESULTS (Atomic ranking, grade calculation, lock & parent/student notification)
    if (action === 'PUBLISH_RESULTS') {
      if (!PUBLISH_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only Principal or Admin can publish and lock final results.');
      }
      const examId = validateRequiredString(body.examId, 'Exam ID');
      const res = await publishExamResultsAtomic({
        examId,
        publisherId: user.id,
        publisherLabel: `${user.firstName} ${user.lastName} (${user.role})`,
        schoolId,
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'PUBLISH_EXAM_RESULTS',
        module: 'EXAMS',
        recordId: examId,
        newValue: `Published & locked ${res.exam.name} (${res.publishedCount} student report cards generated)`,
      });

      return apiOk(res);
    }

    // 4. REOPEN_EXAM (Authorized Reopening of a Published Exam)
    if (action === 'REOPEN_EXAM') {
      if (!PUBLISH_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only Principal or Admin can authorize reopening published results.');
      }
      const examId = validateRequiredString(body.examId, 'Exam ID');
      const reason = validateRequiredString(body.reason, 'Reopening reason', 5, 300);

      const exam = await prisma.exam.update({
        where: { id: examId },
        data: {
          status: 'REOPENED',
          isLocked: false,
          isPublished: false,
          reopenReason: reason,
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'REOPEN_PUBLISHED_EXAM',
        module: 'EXAMS',
        recordId: examId,
        newValue: `Authorized reopening of ${exam.name}: ${reason}`,
      });

      return apiOk({ exam });
    }

    // 5. SAVE_COSCHOLASTIC (CCE Grades)
    if (action === 'SAVE_COSCHOLASTIC') {
      if (!VERIFY_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can record co-scholastic CCE grades.');
      }
      const examId = validateRequiredString(body.examId, 'Exam ID');
      const studentId = validateRequiredString(body.studentId, 'Student ID');
      const grades = Array.isArray(body.grades) ? body.grades : [];
      if (grades.length === 0) throw new ApiError(400, 'VALIDATION_ERROR', 'grades array is required.');

      const exam = await prisma.exam.findUnique({ where: { id: examId } });
      if (!exam) throw new ApiError(404, 'NOT_FOUND', 'Exam not found.');
      if (exam.isLocked || exam.isPublished) {
        throw new ApiError(403, 'EXAM_LOCKED', 'Cannot modify co-scholastic grades after results are published.');
      }

      await prisma.$transaction(async (tx) => {
        for (const g of grades) {
          const areaName = validateRequiredString(g.areaName, 'CCE area name', 2, 64);
          const grade = validateRequiredString(g.grade, 'CCE grade', 1, 8).toUpperCase();
          await tx.coScholasticGrade.upsert({
            where: { examId_studentId_areaName: { examId, studentId, areaName } },
            update: { grade, teacherRemarks: g.teacherRemarks || null },
            create: { examId, studentId, areaName, grade, teacherRemarks: g.teacherRemarks || null },
          });
        }
      });

      return apiOk({ savedCount: grades.length });
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown examination workflow action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/exams/workflow');
  }
}
