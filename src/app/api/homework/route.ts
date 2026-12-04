import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { verifySectionAccess } from '@/lib/classAdvisorGuard';
import { assertTeacherScopeAccess, hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rbac = await resolveUserRbacContext(user);
    if (
      !['STUDENT', 'PARENT'].includes(user.role) &&
      !rbac.isSuperAdmin &&
      !hasRbacPermission(rbac.permissions, ['assignments.view', 'academics.view'], 'any')
    ) {
      return NextResponse.json({ error: 'Forbidden: Assignments access required.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    let classId = searchParams.get('classId') || undefined;
    let sectionId = searchParams.get('sectionId') || undefined;
    const subjectId = searchParams.get('subjectId') || undefined;

    let scopedSectionIds: string[] | undefined;
    let scopedStudentIds: string[] | undefined;

    if (rbac.dataScope.level === 'ASSIGNED_CLASSES') {
      if (sectionId) {
        const err = assertTeacherScopeAccess(rbac, { sectionId });
        if (err) return err;
      }
      scopedSectionIds = rbac.dataScope.assignedSectionIds;
    }

    if (user.role === 'STUDENT' && user.studentProfileId) {
      const enrollments = await prisma.studentEnrollment.findMany({
        where: { studentId: user.studentProfileId, status: 'ACTIVE' },
        select: { sectionId: true },
      });
      scopedSectionIds = enrollments.map((e) => e.sectionId);
      scopedStudentIds = [user.studentProfileId];
      classId = undefined;
      sectionId = undefined;
    } else if (user.role === 'PARENT' && user.parentProfileId) {
      const maps = await prisma.studentParentMap.findMany({
        where: { parentId: user.parentProfileId },
        select: { studentId: true },
      });
      scopedStudentIds = maps.map((m) => m.studentId);
      const enrollments = await prisma.studentEnrollment.findMany({
        where: { studentId: { in: scopedStudentIds }, status: 'ACTIVE' },
        select: { sectionId: true },
      });
      scopedSectionIds = enrollments.map((e) => e.sectionId);
      classId = undefined;
      sectionId = undefined;
    }

    const homeworks = await prisma.homework.findMany({
      where: {
        ...(classId ? { classId } : {}),
        ...(sectionId ? { sectionId } : {}),
        ...(subjectId ? { subjectId } : {}),
        ...(scopedSectionIds ? { sectionId: { in: scopedSectionIds.length ? scopedSectionIds : ['__NONE__'] } } : {}),
      },
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
        submissions: {
          where: scopedStudentIds ? { studentId: { in: scopedStudentIds } } : undefined,
          include: {
            student: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
          orderBy: { submittedDate: 'desc' },
        },
      },
      orderBy: { dueDate: 'desc' },
      take: 100,
    });

    return NextResponse.json({ success: true, homeworks });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // STRICT POLICY: Principal is view-only; Accountant has no academic access
    const FACULTY_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'];
    if (!FACULTY_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Only Admin or assigned Faculty can create assignments.' }, { status: 403 });
    }

    const { classId, sectionId, subjectId, title, description, attachmentUrl, dueDate, maxMarks } = await req.json();

    if (!classId || !sectionId || !subjectId || !title || !dueDate) {
      return NextResponse.json({ error: 'Class, section, subject, title, and due date are required.' }, { status: 400 });
    }

    // Strict relational validation
    const [section, subject, currentYear] = await Promise.all([
      prisma.section.findUnique({ where: { id: sectionId } }),
      prisma.subject.findUnique({ where: { id: subjectId } }),
      prisma.academicYear.findFirst({ where: { isCurrent: true } }),
    ]);

    if (!section || section.classId !== classId) {
      return NextResponse.json({ error: 'Selected section does not belong to the chosen class.' }, { status: 400 });
    }
    if (!subject || !subject.isActive || (subject.classId && subject.classId !== classId)) {
      return NextResponse.json({ error: 'Selected subject is not mapped to the chosen class.' }, { status: 400 });
    }

    if (user.role === 'TEACHER' || user.role === 'CLASS_TEACHER') {
      const rbac = await resolveUserRbacContext(user);
      const scopeErr = assertTeacherScopeAccess(rbac, { classId, sectionId });
      if (scopeErr) return scopeErr;
      const access = await verifySectionAccess(user, sectionId);
      if (!access.authorized) {
        return NextResponse.json(
          { error: 'Forbidden: You are not authorized to assign homework to this class section.' },
          { status: 403 }
        );
      }
    }

    const hw = await prisma.homework.create({
      data: {
        classId,
        sectionId,
        subjectId,
        teacherId: user.teacherProfileId || null,
        academicYearId: currentYear?.id || null,
        title,
        description: description || '',
        attachmentUrl: attachmentUrl ? String(attachmentUrl).trim() : null,
        dueDate: new Date(dueDate),
        maxMarks: Number(maxMarks) || 20,
      },
      include: { class: true, section: true, subject: true },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'CREATE_HOMEWORK',
      module: 'HOMEWORK',
      recordId: hw.id,
      newValue: `Assigned homework "${title}" to ${hw.class.name} (${hw.section.name}) for ${hw.subject.name}`,
    });

    return NextResponse.json({ success: true, homework: hw }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
