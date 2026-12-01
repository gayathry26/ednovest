import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  validateRequiredString,
} from '@/lib/api/foundation';
import { assertStudentAccess } from '@/services/studentAccess.service';
import { getStudentReportCardPayload } from '@/services/examinations.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const { searchParams } = new URL(req.url);

    const examId = validateRequiredString(searchParams.get('examId'), 'examId');
    const studentId = validateRequiredString(searchParams.get('studentId'), 'studentId');

    await assertStudentAccess(user, studentId);

    const exam = await prisma.exam.findUnique({ where: { id: examId }, select: { isPublished: true } });
    if (!exam) throw new ApiError(404, 'NOT_FOUND', 'Examination not found.');

    if (['STUDENT', 'PARENT'].includes(user.role) && !exam.isPublished) {
      throw new ApiError(403, 'NOT_PUBLISHED', 'Report card is available only after official result publishing.');
    }

    const reportCard = await getStudentReportCardPayload(examId, studentId, schoolId);
    return apiOk({ reportCard });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/exams/report-card');
  }
}
