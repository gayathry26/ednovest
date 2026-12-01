import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { homeworkId, submissionText, attachmentUrl, studentId: explicitStudentId } = await req.json();

    if (!homeworkId) {
      return NextResponse.json({ error: 'Homework ID is required.' }, { status: 400 });
    }

    let targetStudentId = explicitStudentId;

    if (!targetStudentId) {
      if (user.role === 'STUDENT') {
        const studentProfile = await prisma.studentProfile.findFirst({ where: { userId: user.id } });
        targetStudentId = studentProfile?.id;
      } else if (user.role === 'PARENT') {
        const parentProfile = await prisma.parentProfile.findFirst({
          where: { userId: user.id },
          include: { students: true },
        });
        targetStudentId = parentProfile?.students[0]?.studentId;
      }
    }

    if (!targetStudentId) {
      return NextResponse.json({ error: 'Student profile not resolved for submission.' }, { status: 400 });
    }

    const homework = await prisma.homework.findUnique({ where: { id: homeworkId } });
    if (!homework) {
      return NextResponse.json({ error: 'Homework assignment not found.' }, { status: 404 });
    }

    // Verify student is enrolled in this homework's section (prevents cross-class submission!)
    const enrollment = await prisma.studentEnrollment.findFirst({
      where: { studentId: targetStudentId, sectionId: homework.sectionId, status: 'ACTIVE' },
    });
    if (!enrollment) {
      return NextResponse.json(
        { error: 'Student is not actively enrolled in the assigned class/section for this homework.' },
        { status: 403 }
      );
    }

    const existing = await prisma.homeworkSubmission.findFirst({
      where: { homeworkId, studentId: targetStudentId },
    });

    const isLate = new Date() > new Date(homework.dueDate);

    const submission = existing
      ? await prisma.homeworkSubmission.update({
          where: { id: existing.id },
          data: {
            submissionText: submissionText || existing.submissionText || 'Online homework submission completed.',
            attachmentUrl: attachmentUrl !== undefined ? (String(attachmentUrl).trim() || null) : existing.attachmentUrl,
            status: 'RESUBMITTED',
            submittedDate: new Date(),
          },
        })
      : await prisma.homeworkSubmission.create({
          data: {
            homeworkId,
            studentId: targetStudentId,
            submissionText: submissionText || 'Online homework submission completed.',
            attachmentUrl: attachmentUrl ? String(attachmentUrl).trim() : null,
            status: isLate ? 'LATE' : 'SUBMITTED',
          },
        });

    await logAudit({
      schoolId: user.schoolId || 'edvonest-main-school',
      userId: user.id,
      action: 'SUBMIT_HOMEWORK',
      module: 'ACADEMICS',
      recordId: submission.id,
      newValue: `Submitted homework for assignment ${homework.title}`,
    });

    return NextResponse.json({ success: true, submission });
  } catch (error: any) {
    console.error('Homework submit error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

/**
 * PATCH /api/homework/submit — Teacher Evaluation & Grading (marks + feedback)
 */
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const FACULTY_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'TEACHER', 'CLASS_TEACHER'];
    if (!FACULTY_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Only faculty can evaluate and grade homework.' }, { status: 403 });
    }

    const { submissionId, marksAwarded, feedback } = await req.json();
    if (!submissionId || marksAwarded === undefined) {
      return NextResponse.json({ error: 'submissionId and marksAwarded are required.' }, { status: 400 });
    }

    const sub = await prisma.homeworkSubmission.findUnique({
      where: { id: submissionId },
      include: {
        homework: true,
        student: { include: { user: true } },
      },
    });
    if (!sub) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });

    const score = Number(marksAwarded);
    if (isNaN(score) || score < 0 || score > sub.homework.maxMarks) {
      return NextResponse.json(
        { error: `Marks awarded must be between 0 and ${sub.homework.maxMarks}.` },
        { status: 400 }
      );
    }

    const graded = await prisma.$transaction(async (tx) => {
      const updated = await tx.homeworkSubmission.update({
        where: { id: submissionId },
        data: {
          marksAwarded: score,
          feedback: feedback ? String(feedback).trim() : null,
          status: 'GRADED',
          gradedById: user.id,
          gradedAt: new Date(),
        },
      });

      await tx.notification.create({
        data: {
          userId: sub.student.user.id,
          title: `Homework Graded: ${sub.homework.title}`,
          message: `You scored ${score}/${sub.homework.maxMarks} on "${sub.homework.title}".${feedback ? ` Feedback: ${String(feedback).slice(0, 120)}` : ''}`,
          type: 'ACADEMIC',
          link: '/dashboard/homework',
        },
      });

      return updated;
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'GRADE_HOMEWORK',
      module: 'HOMEWORK',
      recordId: graded.id,
      newValue: JSON.stringify({ marksAwarded: score, maxMarks: sub.homework.maxMarks }),
    });

    return NextResponse.json({ success: true, submission: graded });
  } catch (error: any) {
    console.error('Homework grading error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
