import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/results
 * Returns published examination marks and term-wise academic progress for the verified linked child ONLY.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, ['parent.results.view', 'parent.progress.view'], {
      studentId,
    });
    if (auth.error) return auth.error;
    const { child } = auth;

    const marks = await prisma.studentExamMark.findMany({
      where: {
        studentId: child!.id,
        status: { in: ['PUBLISHED', 'FINALIZED'] },
      },
      include: {
        exam: { select: { id: true, name: true, term: true, startDate: true } },
        subject: { select: { id: true, name: true, code: true } },
      },
      orderBy: [{ exam: { startDate: 'desc' } }, { subject: { name: 'asc' } }],
    });

    // Group by exam for term-wise academic progress
    const examMap = new Map<
      string,
      {
        examId: string;
        examName: string;
        term: string;
        date: string;
        subjects: Array<{
          subjectName: string;
          subjectCode: string | null;
          totalMarks: number | null;
          maxMarks: number;
          percentage: number | null;
          grade: string;
          isPassed: boolean | null;
          remarks: string | null;
        }>;
        obtainedTotal: number;
        maxTotal: number;
      }
    >();

    for (const m of marks) {
      let grp = examMap.get(m.examId);
      if (!grp) {
        grp = {
          examId: m.examId,
          examName: m.exam.name,
          term: m.exam.term || 'TERM',
          date: m.exam.startDate.toISOString().split('T')[0],
          subjects: [],
          obtainedTotal: 0,
          maxTotal: 0,
        };
        examMap.set(m.examId, grp);
      }
      grp.subjects.push({
        subjectName: m.subject.name,
        subjectCode: m.subject.code || null,
        totalMarks: m.totalMarks,
        maxMarks: m.maxMarks,
        percentage: m.percentage,
        grade: m.grade || '-',
        isPassed: m.isPassed,
        remarks: m.remarks || null,
      });
      if (m.totalMarks !== null) {
        grp.obtainedTotal += m.totalMarks;
        grp.maxTotal += m.maxMarks;
      }
    }

    const examResults = Array.from(examMap.values()).map((g) => ({
      ...g,
      overallPercentage: g.maxTotal > 0 ? Number(((g.obtainedTotal / g.maxTotal) * 100).toFixed(2)) : 0,
    }));

    return NextResponse.json({
      child,
      examResults,
      totalEvaluatedSubjects: marks.length,
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/results]', error);
    return NextResponse.json({ error: error.message || 'Failed to load exam results' }, { status: 500 });
  }
}
