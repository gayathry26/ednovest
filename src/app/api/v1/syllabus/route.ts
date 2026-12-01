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

const WRITE_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'];

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get('subjectId') || undefined;
    const classId = searchParams.get('classId') || undefined;

    const [chapters, lessonPlans] = await Promise.all([
      prisma.chapter.findMany({
        where: {
          ...(subjectId ? { subjectId } : {}),
          ...(classId ? { subject: { classId } } : {}),
        },
        include: {
          subject: { include: { class: { select: { id: true, name: true } } } },
          _count: { select: { lessonPlans: true } },
        },
        orderBy: [{ subjectId: 'asc' }, { chapterNumber: 'asc' }],
      }),
      prisma.lessonPlan.findMany({
        where: {
          ...(subjectId ? { subjectId } : {}),
          ...(classId ? { classId } : {}),
        },
        include: {
          teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
          subject: { select: { id: true, name: true } },
        },
      }),
    ]);

    // Subject syllabus completion summary
    const subjectMap = new Map<string, { subjectId: string; subjectName: string; className: string; totalChapters: number; completedChapters: number }>();
    for (const ch of chapters) {
      const cur = subjectMap.get(ch.subjectId) || {
        subjectId: ch.subjectId,
        subjectName: ch.subject.name,
        className: ch.subject.class?.name || 'General',
        totalChapters: 0,
        completedChapters: 0,
      };
      cur.totalChapters++;
      if (ch.isCompleted) cur.completedChapters++;
      subjectMap.set(ch.subjectId, cur);
    }

    // Faculty lesson completion progress
    const facultyMap = new Map<string, { teacherId: string; teacherName: string; totalPlans: number; completedPlans: number; approvedPlans: number }>();
    for (const lp of lessonPlans) {
      const cur = facultyMap.get(lp.teacherId) || {
        teacherId: lp.teacherId,
        teacherName: `${lp.teacher.user.firstName} ${lp.teacher.user.lastName}`,
        totalPlans: 0,
        completedPlans: 0,
        approvedPlans: 0,
      };
      cur.totalPlans++;
      if (lp.completionStatus === 'COMPLETED') cur.completedPlans++;
      if (lp.status === 'APPROVED') cur.approvedPlans++;
      facultyMap.set(lp.teacherId, cur);
    }

    const totalCh = chapters.length;
    const completedCh = chapters.filter((c) => c.isCompleted).length;

    return apiOk({
      chapters,
      subjectProgress: Array.from(subjectMap.values()).map((s) => ({
        ...s,
        completionPercent: s.totalChapters > 0 ? Math.round((s.completedChapters / s.totalChapters) * 100) : 0,
      })),
      facultyProgress: Array.from(facultyMap.values()).map((f) => ({
        ...f,
        completionPercent: f.totalPlans > 0 ? Math.round((f.completedPlans / f.totalPlans) * 100) : 0,
      })),
      summary: {
        totalChapters: totalCh,
        completedChapters: completedCh,
        overallCompletionPercent: totalCh > 0 ? Math.round((completedCh / totalCh) * 100) : 0,
      },
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/syllabus');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!WRITE_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can create syllabus units.');
    }

    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const subjectId = validateRequiredString(body.subjectId, 'Subject');
    const name = validateRequiredString(body.name, 'Unit / Chapter name', 2, 160);
    const chapterNumber = Number(body.chapterNumber || 1);
    const totalPeriods = Number(body.totalPeriods || 6);

    const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject || !subject.isActive) {
      throw new ApiError(400, 'INVALID_REFERENCE', 'Selected subject does not exist or is inactive.');
    }

    const chapter = await prisma.chapter.create({
      data: { subjectId, name, chapterNumber, totalPeriods, isCompleted: false },
      include: { subject: { include: { class: { select: { name: true } } } } },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'CREATE_SYLLABUS_CHAPTER',
      module: 'ACADEMICS',
      recordId: chapter.id,
      newValue: JSON.stringify({ subjectId, name, chapterNumber }),
    });

    return apiOk({ chapter }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/syllabus');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!WRITE_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can update syllabus progress.');
    }

    const body = await req.json();
    const id = validateRequiredString(body.id, 'Chapter ID');
    const existing = await prisma.chapter.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Syllabus chapter not found.');

    const isCompleted = body.isCompleted !== undefined ? Boolean(body.isCompleted) : existing.isCompleted;
    const updated = await prisma.chapter.update({
      where: { id },
      data: {
        name: body.name ? String(body.name).trim() : existing.name,
        totalPeriods: body.totalPeriods !== undefined ? Number(body.totalPeriods) : existing.totalPeriods,
        isCompleted,
        completedAt: isCompleted ? new Date() : null,
      },
    });

    return apiOk({ chapter: updated });
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/syllabus');
  }
}
