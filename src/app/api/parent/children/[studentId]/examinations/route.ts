import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/examinations
 * Returns examination schedules relevant to the verified linked child's class and academic year.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, 'parent.exams.view', { studentId });
    if (auth.error) return auth.error;
    const { child } = auth;

    const exams = await prisma.exam.findMany({
      where: child!.academicYearId
        ? { OR: [{ academicYearId: child!.academicYearId }, { academicYearId: null }] }
        : undefined,
      include: {
        schedules: {
          where: child!.classId ? { subject: { classId: child!.classId } } : undefined,
          include: { subject: { select: { id: true, name: true, code: true } } },
          orderBy: { examDate: 'asc' },
        },
      },
      orderBy: { startDate: 'desc' },
      take: 15,
    });

    return NextResponse.json({
      child,
      examinations: exams.map((e) => ({
        id: e.id,
        name: e.name,
        term: e.term,
        category: e.category,
        startDate: e.startDate.toISOString(),
        endDate: e.endDate.toISOString(),
        status: e.status,
        isPublished: e.isPublished,
        schedules: e.schedules.map((s) => ({
          id: s.id,
          subjectName: s.subject.name,
          subjectCode: s.subject.code,
          examDate: s.examDate.toISOString(),
          maxMarks: s.maxMarks,
          passingMarks: s.passMarks,
        })),
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/examinations]', error);
    return NextResponse.json({ error: error.message || 'Failed to load examinations' }, { status: 500 });
  }
}
