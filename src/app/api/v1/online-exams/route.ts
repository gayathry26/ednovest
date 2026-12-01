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

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const examId = searchParams.get('examId');
    const takeMode = searchParams.get('take') === '1';

    if (examId && takeMode) {
      const test = await prisma.mockTest.findUnique({
        where: { id: examId },
        include: { subject: true, class: true },
      });
      if (!test) throw new ApiError(404, 'NOT_FOUND', 'Online exam not found.');

      let qIds: string[] = [];
      try {
        qIds = JSON.parse(test.questionIdsJson || '[]');
      } catch {
        qIds = [];
      }

      const rawQuestions = qIds.length
        ? await prisma.question.findMany({
            where: { id: { in: qIds } },
            include: { options: true },
          })
        : await prisma.question.findMany({
            where: { subjectId: test.subjectId },
            include: { options: true },
            take: 15,
          });

      const ordered = test.randomizeQuestions ? shuffleArray(rawQuestions) : rawQuestions;
      const isStudent = user.role === 'STUDENT' || user.role === 'PARENT';

      // Never leak isCorrect to students during active exam!
      const safeQuestions = ordered.map((q) => ({
        id: q.id,
        questionType: q.questionType,
        difficulty: q.difficulty,
        marks: q.marks,
        topic: q.topic,
        questionText: q.questionText,
        options: (test.randomizeOptions ? shuffleArray(q.options) : q.options).map((o) => ({
          id: o.id,
          optionKey: o.optionKey,
          optionText: o.optionText,
          ...(isStudent ? {} : { isCorrect: o.isCorrect }),
        })),
      }));

      return apiOk({ exam: test, questions: safeQuestions });
    }

    const tests = await prisma.mockTest.findMany({
      where: user.role === 'STUDENT' ? { isPublished: true } : undefined,
      include: {
        subject: { select: { id: true, name: true } },
        class: { select: { id: true, name: true } },
        submissions: {
          where: user.role === 'STUDENT' && user.studentProfileId ? { studentId: user.studentProfileId } : undefined,
          include: {
            student: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
          orderBy: { submittedAt: 'desc' },
          take: 30,
        },
        _count: { select: { submissions: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });

    return apiOk({
      exams: tests,
      canManage: FACULTY_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/online-exams');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_CBT') {
      if (!FACULTY_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can create online CBT exams.');
      }

      const title = validateRequiredString(body.title, 'Exam title', 3, 180);
      const subjectId = validateRequiredString(body.subjectId, 'Subject');
      const classId = validateRequiredString(body.classId, 'Class');
      const durationMinutes = Math.max(5, Number(body.durationMinutes || 30));
      const passingPercent = Number(body.passingPercent ?? 33);
      let questionIds: string[] = Array.isArray(body.questionIds) ? body.questionIds : [];

      if (questionIds.length === 0) {
        const autoQs = await prisma.question.findMany({
          where: { subjectId },
          select: { id: true, marks: true },
          take: Math.max(1, Number(body.questionCount || 10)),
        });
        questionIds = autoQs.map((q) => q.id);
      }

      const qs = questionIds.length
        ? await prisma.question.findMany({ where: { id: { in: questionIds } }, select: { id: true, marks: true } })
        : [];
      const computedMax = qs.reduce((sum, q) => sum + (q.marks || 1), 0) || Number(body.totalMarks || 50);

      const created = await prisma.mockTest.create({
        data: {
          title,
          subjectId,
          classId,
          totalMarks: computedMax,
          durationMinutes,
          passingPercent,
          questionIdsJson: JSON.stringify(questionIds),
          randomizeQuestions: Boolean(body.randomizeQuestions ?? true),
          randomizeOptions: Boolean(body.randomizeOptions ?? true),
          allowTabSwitchLimit: Number(body.allowTabSwitchLimit ?? 3),
          isPublished: Boolean(body.isPublished ?? true),
          createdById: user.id,
          startTime: body.startTime ? new Date(body.startTime) : new Date(),
          endTime: body.endTime ? new Date(body.endTime) : null,
        },
        include: { subject: true, class: true },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'CREATE_CBT_EXAM',
        module: 'EXAMS',
        recordId: created.id,
        newValue: JSON.stringify({ title, questionCount: questionIds.length, totalMarks: computedMax }),
      });

      return apiOk({ exam: created }, 201);
    }

    if (action === 'SUBMIT_CBT') {
      const mockTestId = validateRequiredString(body.mockTestId, 'Online Exam ID');
      const studentId = body.studentId || user.studentProfileId;
      if (!studentId) throw new ApiError(400, 'VALIDATION_ERROR', 'Student profile required for CBT submission.');

      const test = await prisma.mockTest.findUnique({ where: { id: mockTestId } });
      if (!test) throw new ApiError(404, 'NOT_FOUND', 'Online exam not found.');

      let qIds: string[] = [];
      try {
        qIds = JSON.parse(test.questionIdsJson || '[]');
      } catch {
        qIds = [];
      }

      const questions = qIds.length
        ? await prisma.question.findMany({ where: { id: { in: qIds } }, include: { options: true } })
        : await prisma.question.findMany({ where: { subjectId: test.subjectId }, include: { options: true }, take: 15 });

      const answers: Record<string, any> = body.answers || {};
      let totalScore = 0;
      let maxScore = 0;
      let hasManualQuestions = false;

      for (const q of questions) {
        maxScore += q.marks || 1;
        const ans = answers[q.id];
        if (ans === undefined || ans === null) continue;

        if (q.questionType === 'MCQ' || q.questionType === 'TRUE_FALSE') {
          const correct = q.options.find((o) => o.isCorrect);
          if (correct && String(ans).toUpperCase() === correct.optionKey.toUpperCase()) {
            totalScore += q.marks || 1;
          }
        } else if (q.questionType === 'MULTI_SELECT') {
          const correctKeys = q.options
            .filter((o) => o.isCorrect)
            .map((o) => o.optionKey.toUpperCase())
            .sort();
          const chosen = (Array.isArray(ans) ? ans : [ans])
            .map((a) => String(a).toUpperCase())
            .sort();
          if (
            correctKeys.length > 0 &&
            correctKeys.length === chosen.length &&
            correctKeys.every((k, i) => k === chosen[i])
          ) {
            totalScore += q.marks || 1;
          }
        } else {
          hasManualQuestions = true;
        }
      }

      if (maxScore === 0) maxScore = test.totalMarks || 50;
      const percentage = Number(((totalScore / maxScore) * 100).toFixed(2));
      const grade =
        percentage >= 91 ? 'A1' : percentage >= 81 ? 'A2' : percentage >= 71 ? 'B1' : percentage >= 61 ? 'B2' : percentage >= 51 ? 'C1' : percentage >= 33 ? 'D' : 'E';

      const tabSwitchCount = Number(body.tabSwitchCount || 0);
      const isFlagged = tabSwitchCount > test.allowTabSwitchLimit;
      const status = isFlagged ? 'FLAGGED' : hasManualQuestions ? 'SUBMITTED' : 'EVALUATED';

      const submission = await prisma.mockTestSubmission.create({
        data: {
          mockTestId,
          studentId,
          totalScore,
          maxScore,
          percentage,
          grade,
          status,
          tabSwitchCount,
          securityEventsJson: body.securityEvents ? JSON.stringify(body.securityEvents) : null,
          answersJson: JSON.stringify(answers),
          startedAt: body.startedAt ? new Date(body.startedAt) : null,
          timeSpentSeconds: body.timeSpentSeconds ? Number(body.timeSpentSeconds) : null,
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'CBT_SUBMISSION',
        module: 'EXAMS',
        recordId: submission.id,
        newValue: JSON.stringify({ mockTestId, totalScore, maxScore, percentage, tabSwitchCount, status }),
      });

      return apiOk({ submission }, 201);
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown online exam action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/online-exams');
  }
}
