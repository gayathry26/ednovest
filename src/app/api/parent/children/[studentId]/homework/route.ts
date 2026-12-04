import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/homework
 * Returns homework, assignments, study materials & class activities strictly for the verified child's section.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, ['parent.homework.view', 'parent.activities.view'], {
      studentId,
    });
    if (auth.error) return auth.error;
    const { child } = auth;

    if (!child!.sectionId) {
      return NextResponse.json({ child, homeworks: [], studyMaterials: [], achievements: [] });
    }

    const [homeworks, studyMaterials, achievements] = await Promise.all([
      prisma.homework.findMany({
        where: { sectionId: child!.sectionId },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          submissions: {
            where: { studentId: child!.id },
            select: {
              id: true,
              status: true,
              submittedDate: true,
            },
          },
        },
        orderBy: { dueDate: 'desc' },
        take: 40,
      }),
      child!.classId
        ? prisma.studyMaterial.findMany({
            where: { subject: { classId: child!.classId } },
            include: { subject: { select: { name: true, code: true } } },
            orderBy: { createdAt: 'desc' },
            take: 20,
          })
        : Promise.resolve([]),
      prisma.studentAchievement.findMany({
        where: { studentId: child!.id },
        orderBy: { achievementDate: 'desc' },
        take: 15,
      }),
    ]);

    return NextResponse.json({
      child,
      homeworks: homeworks.map((h) => ({
        id: h.id,
        title: h.title,
        description: h.description,
        subjectName: h.subject?.name || 'General',
        subjectCode: h.subject?.code || null,
        dueDate: h.dueDate.toISOString(),
        maxMarks: h.maxMarks,
        attachmentUrl: h.attachmentUrl,
        submission: h.submissions[0] || null,
      })),
      studyMaterials: studyMaterials.map((m) => ({
        id: m.id,
        title: m.title,
        chapterName: m.chapterName,
        description: m.description,
        subjectName: m.subject?.name || 'General',
        fileType: m.fileType,
        fileUrl: m.fileUrl,
        createdAt: m.createdAt.toISOString(),
      })),
      achievements,
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/homework]', error);
    return NextResponse.json({ error: error.message || 'Failed to load child homework' }, { status: 500 });
  }
}
