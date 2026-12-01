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
const PROVIDERS = ['ZOOM', 'GOOGLE_MEET', 'MS_TEAMS', 'JITSI'];

export async function GET() {
  try {
    const user = await requireAuth();
    const { strictSchoolWhere } = getInstitutionScope(user);

    let sectionFilter: Record<string, any> = {};
    if (user.role === 'STUDENT' && user.studentProfileId) {
      const enr = await prisma.studentEnrollment.findMany({
        where: { studentId: user.studentProfileId, status: 'ACTIVE' },
        select: { sectionId: true },
      });
      sectionFilter = { sectionId: { in: enr.map((e) => e.sectionId) } };
    }

    const [sessions, classes, subjects] = await Promise.all([
      prisma.liveClassSession.findMany({
        where: { ...strictSchoolWhere, ...sectionFilter },
        include: {
          attendances: {
            include: { student: { include: { user: { select: { firstName: true, lastName: true } } } } },
          },
          _count: { select: { attendances: true } },
        },
        orderBy: { scheduledStart: 'desc' },
        take: 80,
      }),
      prisma.class.findMany({
        where: { isActive: true },
        include: { sections: { where: { isActive: true }, orderBy: { name: 'asc' } } },
        orderBy: { numericOrder: 'asc' },
      }),
      prisma.subject.findMany({
        where: { isActive: true },
        include: { class: { select: { name: true } } },
        orderBy: { name: 'asc' },
      }),
    ]);

    return apiOk({
      sessions,
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        sections: c.sections.map((s) => ({ id: s.id, name: s.name })),
      })),
      subjects: subjects.map((s) => ({ id: s.id, name: s.name, classId: s.classId, className: s.class?.name })),
      canManage: FACULTY_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/live-classes');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    if (action === 'SCHEDULE_SESSION') {
      if (!FACULTY_ROLES.includes(user.role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can schedule live classes.');
      }

      const title = validateRequiredString(body.title, 'Session title', 3, 160);
      const classId = validateRequiredString(body.classId, 'Class');
      const sectionId = validateRequiredString(body.sectionId, 'Section');
      const subjectId = validateRequiredString(body.subjectId, 'Subject');
      const provider = PROVIDERS.includes(String(body.provider || 'GOOGLE_MEET').toUpperCase())
        ? String(body.provider || 'GOOGLE_MEET').toUpperCase()
        : 'GOOGLE_MEET';
      const meetingUrl = validateRequiredString(body.meetingUrl, 'Meeting URL', 8, 500);
      const scheduledStart = new Date(String(body.scheduledStart || ''));
      if (isNaN(scheduledStart.getTime())) throw new ApiError(400, 'VALIDATION_ERROR', 'Valid scheduledStart required.');

      let teacherId = body.teacherId || user.teacherProfileId;
      if (!teacherId) {
        const t = await prisma.teacherProfile.findFirst({ where: { status: 'ACTIVE' } });
        teacherId = t?.id || 'admin-host';
      }

      const session = await prisma.liveClassSession.create({
        data: {
          schoolId,
          title,
          classId,
          sectionId,
          subjectId,
          teacherId,
          provider,
          meetingUrl,
          meetingPasscode: body.meetingPasscode ? String(body.meetingPasscode).trim() : null,
          scheduledStart,
          durationMinutes: Math.max(15, Number(body.durationMinutes || 45)),
          status: 'SCHEDULED',
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'SCHEDULE_LIVE_CLASS',
        module: 'ACADEMICS',
        recordId: session.id,
        newValue: JSON.stringify({ title, provider, sectionId }),
      });

      return apiOk({ session }, 201);
    }

    if (action === 'JOIN_ATTENDANCE') {
      const sessionId = validateRequiredString(body.sessionId, 'Session ID');
      const studentId = body.studentId || user.studentProfileId;
      if (!studentId) throw new ApiError(400, 'VALIDATION_ERROR', 'Student profile required to record join attendance.');

      const attendance = await prisma.liveClassAttendance.upsert({
        where: { sessionId_studentId: { sessionId, studentId } },
        update: { status: 'PRESENT' },
        create: { sessionId, studentId, status: 'PRESENT' },
      });
      return apiOk({ attendance });
    }

    if (action === 'UPDATE_STATUS') {
      if (!FACULTY_ROLES.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'Faculty only.');
      const sessionId = validateRequiredString(body.sessionId, 'Session ID');
      const status = String(body.status || 'LIVE').toUpperCase();
      const updated = await prisma.liveClassSession.update({
        where: { id: sessionId },
        data: {
          status,
          recordingUrl: body.recordingUrl !== undefined ? (String(body.recordingUrl).trim() || null) : undefined,
        },
      });
      return apiOk({ session: updated });
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown live class action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/live-classes');
  }
}
