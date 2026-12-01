import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const FACULTY_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'TEACHER', 'CLASS_TEACHER'];
    if (!FACULTY_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Only faculty can manage the question bank.' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    // 1. Create Question (supports MCQ, MULTI_SELECT, TRUE_FALSE, SHORT_ANSWER, LONG_ANSWER + topic & tags)
    if (action === 'CREATE_QUESTION') {
      const {
        subjectId,
        chapterId,
        topic,
        questionType,
        difficulty,
        marks,
        questionText,
        explanation,
        sampleAnswer,
        tags,
        optA,
        optB,
        optC,
        optD,
        correctOpt,
        correctOpts,
      } = body;

      const qType = String(questionType || 'MCQ').toUpperCase();
      const correctSet = new Set(
        Array.isArray(correctOpts)
          ? correctOpts.map((c: any) => String(c).toUpperCase())
          : [String(correctOpt || 'A').toUpperCase()]
      );

      let optionsCreate: Array<{ optionKey: string; optionText: string; isCorrect: boolean }> | undefined;
      if (qType === 'TRUE_FALSE') {
        optionsCreate = [
          { optionKey: 'TRUE', optionText: 'True', isCorrect: correctSet.has('TRUE') || correctSet.has('A') },
          { optionKey: 'FALSE', optionText: 'False', isCorrect: correctSet.has('FALSE') || correctSet.has('B') },
        ];
      } else if ((qType === 'MCQ' || qType === 'MULTI_SELECT') && optA) {
        optionsCreate = [
          { optionKey: 'A', optionText: optA, isCorrect: correctSet.has('A') },
          { optionKey: 'B', optionText: optB || '', isCorrect: correctSet.has('B') },
          ...(optC ? [{ optionKey: 'C', optionText: optC, isCorrect: correctSet.has('C') }] : []),
          ...(optD ? [{ optionKey: 'D', optionText: optD, isCorrect: correctSet.has('D') }] : []),
        ];
      }

      const q = await prisma.question.create({
        data: {
          subjectId,
          chapterId: chapterId || undefined,
          topic: topic ? String(topic).trim() : null,
          questionType: qType,
          difficulty: difficulty || 'MEDIUM',
          marks: Number(marks) || 1,
          questionText,
          explanation,
          sampleAnswer: sampleAnswer || null,
          tagsJson: Array.isArray(tags) ? JSON.stringify(tags) : null,
          createdById: user.id,
          isApproved: true,
          options: optionsCreate ? { create: optionsCreate } : undefined,
        },
        include: { subject: true, chapter: true, options: true },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_QUESTION',
        module: 'ACADEMICS',
        recordId: q.id,
        newValue: `Created ${questionType} question in ${q.subject.name}`,
      });

      return NextResponse.json({ success: true, question: q });
    }

    // 2. Generate Question Paper
    if (action === 'GENERATE_PAPER') {
      const { title, subjectId, classId, totalMarks, durationMinutes, instructions } = body;

      const paper = await prisma.questionPaper.create({
        data: {
          title,
          subjectId,
          classId,
          totalMarks: Number(totalMarks) || 80,
          durationMinutes: Number(durationMinutes) || 180,
          instructions,
          generatedById: user.id,
          isApproved: false,
        },
        include: { subject: true, class: true },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'GENERATE_QUESTION_PAPER',
        module: 'ACADEMICS',
        recordId: paper.id,
        newValue: `Generated question paper ${title}`,
      });

      return NextResponse.json({ success: true, paper });
    }

    // 3. Approve Question Paper
    if (action === 'APPROVE_PAPER') {
      const { paperId } = body;
      const updated = await prisma.questionPaper.update({
        where: { id: paperId },
        data: {
          isApproved: true,
          approvedById: user.id,
        },
        include: { subject: true, class: true },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'APPROVE_QUESTION_PAPER',
        module: 'ACADEMICS',
        recordId: paperId,
        newValue: `Approved question paper ${updated.title}`,
      });

      return NextResponse.json({ success: true, paper: updated });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Question bank error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
