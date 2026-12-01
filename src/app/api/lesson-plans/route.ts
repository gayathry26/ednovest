import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const classId = searchParams.get('classId') || undefined;
    const sectionId = searchParams.get('sectionId') || undefined;
    const subjectId = searchParams.get('subjectId') || undefined;
    const teacherId = searchParams.get('teacherId') || undefined;

    const plans = await prisma.lessonPlan.findMany({
      where: {
        ...(classId ? { classId } : {}),
        ...(sectionId ? { sectionId } : {}),
        ...(subjectId ? { subjectId } : {}),
        ...(teacherId ? { teacherId } : {}),
        ...(user.role === 'TEACHER' && user.teacherProfileId ? { teacherId: user.teacherProfileId } : {}),
      },
      include: {
        teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
        chapter: { select: { id: true, name: true, chapterNumber: true, isCompleted: true } },
      },
      orderBy: { scheduledDate: 'desc' },
      take: 150,
    });

    return NextResponse.json({
      success: true,
      lessonPlans: plans,
      summary: {
        total: plans.length,
        planned: plans.filter((p) => p.completionStatus === 'PLANNED').length,
        inProgress: plans.filter((p) => p.completionStatus === 'IN_PROGRESS').length,
        completed: plans.filter((p) => p.completionStatus === 'COMPLETED').length,
        approved: plans.filter((p) => p.status === 'APPROVED').length,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const ACADEMIC_STAFF = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'TEACHER', 'CLASS_TEACHER'];
    if (!ACADEMIC_STAFF.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Only faculty can manage lesson plans.' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE') {
      const {
        classId,
        sectionId,
        subjectId,
        chapterId,
        topicTitle,
        learningObjectives,
        teachingMethod,
        materialsNeeded,
        scheduledDate,
      } = body;

      if (!classId || !sectionId || !subjectId || !topicTitle || !scheduledDate) {
        return NextResponse.json(
          { error: 'Class, section, subject, topic title, and scheduled date are required.' },
          { status: 400 }
        );
      }

      // Strict relational validation: section & subject must match class; chapter must match subject
      const [section, subject, chapter] = await Promise.all([
        prisma.section.findUnique({ where: { id: sectionId } }),
        prisma.subject.findUnique({ where: { id: subjectId } }),
        chapterId ? prisma.chapter.findUnique({ where: { id: chapterId } }) : Promise.resolve(null),
      ]);

      if (!section || section.classId !== classId) {
        return NextResponse.json({ error: 'Selected section does not belong to the chosen class.' }, { status: 400 });
      }
      if (!subject || !subject.isActive || (subject.classId && subject.classId !== classId)) {
        return NextResponse.json({ error: 'Selected subject is not mapped to the chosen class.' }, { status: 400 });
      }
      if (chapterId && (!chapter || chapter.subjectId !== subjectId)) {
        return NextResponse.json({ error: 'Selected syllabus unit does not belong to the chosen subject.' }, { status: 400 });
      }

      let teacherId = body.teacherId || user.teacherProfileId;
      if (!teacherId) {
        const t = await prisma.teacherProfile.findFirst({ where: { status: 'ACTIVE' } });
        teacherId = t?.id;
      }
      if (!teacherId) {
        return NextResponse.json({ error: 'No active teacher profile found' }, { status: 400 });
      }

      const plan = await prisma.lessonPlan.create({
        data: {
          teacherId,
          classId,
          sectionId,
          subjectId,
          chapterId: chapterId || undefined,
          topicTitle,
          learningObjectives: learningObjectives || 'Aligned to board curriculum outcomes',
          teachingMethod: teachingMethod || 'Interactive Lecture & Practical Demo',
          materialsNeeded,
          scheduledDate: new Date(scheduledDate),
          status: 'SUBMITTED',
          completionStatus: 'PLANNED',
        },
        include: {
          teacher: { include: { user: true } },
          class: true,
          section: true,
          subject: true,
          chapter: true,
        },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'SUBMIT_LESSON_PLAN',
        module: 'ACADEMICS',
        recordId: plan.id,
        newValue: `Submitted lesson plan: ${topicTitle}`,
      });

      return NextResponse.json({ success: true, lessonPlan: plan });
    }

    if (action === 'APPROVE') {
      const LEADERSHIP = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
      if (!LEADERSHIP.includes(user.role)) {
        return NextResponse.json({ error: 'Forbidden: Only school leadership can approve lesson plans.' }, { status: 403 });
      }

      const { planId, remarks } = body;
      const updated = await prisma.lessonPlan.update({
        where: { id: planId },
        data: {
          status: 'APPROVED',
          principalRemarks: remarks || 'Approved by academic leadership',
          approvedById: user.id,
        },
        include: {
          teacher: { include: { user: true } },
          class: true,
          section: true,
          subject: true,
          chapter: true,
        },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'APPROVE_LESSON_PLAN',
        module: 'ACADEMICS',
        recordId: planId,
        newValue: `Approved lesson plan ${updated.topicTitle}`,
      });

      return NextResponse.json({ success: true, lessonPlan: updated });
    }

    if (action === 'MARK_IN_PROGRESS' || action === 'MARK_COMPLETED') {
      const { planId } = body;
      const nextStatus = action === 'MARK_COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS';
      const updated = await prisma.lessonPlan.update({
        where: { id: planId },
        data: { completionStatus: nextStatus },
      });

      // If linked to a syllabus chapter and all plans for that chapter are COMPLETED, auto-mark chapter completed
      if (nextStatus === 'COMPLETED' && updated.chapterId) {
        const remaining = await prisma.lessonPlan.count({
          where: { chapterId: updated.chapterId, completionStatus: { not: 'COMPLETED' } },
        });
        if (remaining === 0) {
          await prisma.chapter.update({
            where: { id: updated.chapterId },
            data: { isCompleted: true, completedAt: new Date() },
          });
        }
      }

      return NextResponse.json({ success: true, lessonPlan: updated });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
