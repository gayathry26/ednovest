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

export async function GET() {
  try {
    const user = await requireAuth();
    const { strictSchoolWhere } = getInstitutionScope(user);

    const courses = await prisma.lmsCourse.findMany({
      where: {
        ...strictSchoolWhere,
        ...(user.role === 'STUDENT' ? { status: 'PUBLISHED' } : {}),
      },
      include: {
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: { lessons: { orderBy: { sortOrder: 'asc' } } },
        },
        enrollments: {
          where: user.role === 'STUDENT' && user.studentProfileId ? { studentId: user.studentProfileId } : undefined,
          include: {
            student: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
        _count: { select: { enrollments: true, modules: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return apiOk({
      courses,
      canManage: FACULTY_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/lms');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_COURSE') {
      if (!FACULTY_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can author LMS courses.');
      }
      const title = validateRequiredString(body.title, 'Course title', 3, 180);
      const code = String(body.code || `CRS-${Date.now().toString().slice(-5)}`).toUpperCase().slice(0, 40);

      const course = await prisma.lmsCourse.create({
        data: {
          schoolId,
          code,
          title,
          description: body.description ? String(body.description).trim() : null,
          subjectId: body.subjectId || null,
          classId: body.classId || null,
          teacherId: user.teacherProfileId || null,
          status: body.status || 'PUBLISHED',
          modules: Array.isArray(body.modules) && body.modules.length > 0
            ? {
                create: body.modules.map((m: any, idx: number) => ({
                  title: String(m.title || `Module ${idx + 1}`),
                  description: m.description || null,
                  sortOrder: idx + 1,
                  lessons: Array.isArray(m.lessons)
                    ? {
                        create: m.lessons.map((l: any, lIdx: number) => ({
                          title: String(l.title || `Lesson ${lIdx + 1}`),
                          contentType: String(l.contentType || 'VIDEO').toUpperCase(),
                          contentBody: l.contentBody || null,
                          resourceUrl: l.resourceUrl || null,
                          durationMinutes: Number(l.durationMinutes || 15),
                          sortOrder: lIdx + 1,
                        })),
                      }
                    : undefined,
                })),
              }
            : undefined,
        },
        include: { modules: { include: { lessons: true } } },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'CREATE_LMS_COURSE',
        module: 'ACADEMICS',
        recordId: course.id,
        newValue: JSON.stringify({ code, title }),
      });

      return apiOk({ course }, 201);
    }

    if (action === 'ADD_MODULE') {
      if (!FACULTY_ROLES.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'Faculty only.');
      const courseId = validateRequiredString(body.courseId, 'Course ID');
      const title = validateRequiredString(body.title, 'Module title');
      const count = await prisma.lmsModule.count({ where: { courseId } });
      const mod = await prisma.lmsModule.create({
        data: { courseId, title, description: body.description || null, sortOrder: count + 1 },
      });
      return apiOk({ module: mod }, 201);
    }

    if (action === 'ADD_LESSON') {
      if (!FACULTY_ROLES.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'Faculty only.');
      const moduleId = validateRequiredString(body.moduleId, 'Module ID');
      const title = validateRequiredString(body.title, 'Lesson title');
      const count = await prisma.lmsLesson.count({ where: { moduleId } });
      const lesson = await prisma.lmsLesson.create({
        data: {
          moduleId,
          title,
          contentType: String(body.contentType || 'VIDEO').toUpperCase(),
          contentBody: body.contentBody || null,
          resourceUrl: body.resourceUrl || null,
          durationMinutes: Number(body.durationMinutes || 15),
          sortOrder: count + 1,
        },
      });
      return apiOk({ lesson }, 201);
    }

    if (action === 'ENROLL_STUDENT') {
      const courseId = validateRequiredString(body.courseId, 'Course ID');
      const studentId = body.studentId || user.studentProfileId;
      if (!studentId) throw new ApiError(400, 'VALIDATION_ERROR', 'Student ID required.');

      const enrollment = await prisma.lmsEnrollment.upsert({
        where: { courseId_studentId: { courseId, studentId } },
        update: {},
        create: { courseId, studentId, status: 'ACTIVE', progressPercent: 0, completedLessonIdsJson: '[]' },
      });
      return apiOk({ enrollment }, 201);
    }

    if (action === 'COMPLETE_LESSON') {
      const courseId = validateRequiredString(body.courseId, 'Course ID');
      const lessonId = validateRequiredString(body.lessonId, 'Lesson ID');
      const studentId = body.studentId || user.studentProfileId;
      if (!studentId) throw new ApiError(400, 'VALIDATION_ERROR', 'Student ID required.');

      const course = await prisma.lmsCourse.findUnique({
        where: { id: courseId },
        include: { modules: { include: { lessons: { select: { id: true } } } } },
      });
      if (!course) throw new ApiError(404, 'NOT_FOUND', 'Course not found.');

      const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
      const existing = await prisma.lmsEnrollment.upsert({
        where: { courseId_studentId: { courseId, studentId } },
        update: {},
        create: { courseId, studentId, status: 'ACTIVE', progressPercent: 0, completedLessonIdsJson: '[]' },
      });

      let done: string[] = [];
      try {
        done = JSON.parse(existing.completedLessonIdsJson || '[]');
      } catch {
        done = [];
      }
      if (!done.includes(lessonId)) done.push(lessonId);

      const pct = allLessonIds.length > 0 ? Math.min(100, Math.round((done.length / allLessonIds.length) * 100)) : 100;
      const isCompleted = pct >= 100;

      const updated = await prisma.lmsEnrollment.update({
        where: { id: existing.id },
        data: {
          completedLessonIdsJson: JSON.stringify(done),
          progressPercent: pct,
          status: isCompleted ? 'COMPLETED' : 'ACTIVE',
          completedAt: isCompleted ? new Date() : null,
          assessmentScore: body.assessmentScore !== undefined ? Number(body.assessmentScore) : existing.assessmentScore,
        },
      });

      return apiOk({ enrollment: updated });
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown LMS action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/lms');
  }
}
