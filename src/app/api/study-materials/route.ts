import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';

const CREATE_ROLES = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'PRINCIPAL',
  'VICE_PRINCIPAL',
  'CLASS_TEACHER',
  'TEACHER',
];
const DELETE_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
const ALLOWED_FILE_TYPES = ['PDF', 'DOCX', 'PPTX', 'VIDEO', 'LINK', 'WORKSHEET'];

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canAccessModule(user.role, 'ACADEMICS')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get('subjectId') || undefined;
    const classId = searchParams.get('classId') || undefined;

    // Class-wise access control for Student & Parent roles
    let allowedClassIds: string[] | undefined;
    if (user.role === 'STUDENT' && user.studentProfileId) {
      const enrollments = await prisma.studentEnrollment.findMany({
        where: { studentId: user.studentProfileId, status: 'ACTIVE' },
        select: { classId: true },
      });
      allowedClassIds = enrollments.map((e) => e.classId);
    } else if (user.role === 'PARENT' && user.parentProfileId) {
      const maps = await prisma.studentParentMap.findMany({
        where: { parentId: user.parentProfileId },
        select: { studentId: true },
      });
      const enrollments = await prisma.studentEnrollment.findMany({
        where: { studentId: { in: maps.map((m) => m.studentId) }, status: 'ACTIVE' },
        select: { classId: true },
      });
      allowedClassIds = enrollments.map((e) => e.classId);
    }

    const materials = await prisma.studyMaterial.findMany({
      where: {
        isActive: true,
        ...(subjectId ? { subjectId } : {}),
        ...(allowedClassIds
          ? { subject: { classId: { in: allowedClassIds.length ? allowedClassIds : ['__NONE__'] } } }
          : classId
          ? { subject: { classId } }
          : {}),
      },
      include: {
        subject: {
          include: { class: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ materials });
  } catch (error: any) {
    console.error('[GET /api/study-materials]', error);
    return NextResponse.json({ error: error.message || 'Failed to load study materials' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!CREATE_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Only faculty and admins can upload study materials.' }, { status: 403 });
    }

    const body = await req.json();
    const subjectId = String(body.subjectId || '').trim();
    const title = String(body.title || '').trim();
    const chapterName = body.chapterName ? String(body.chapterName).trim() : null;
    const description = body.description ? String(body.description).trim() : null;
    const fileUrl = body.fileUrl ? String(body.fileUrl).trim() : null;
    const fileType = ALLOWED_FILE_TYPES.includes(String(body.fileType || 'PDF').toUpperCase())
      ? String(body.fileType || 'PDF').toUpperCase()
      : 'PDF';

    if (!subjectId || !title) {
      return NextResponse.json({ error: 'Subject and material title are required.' }, { status: 400 });
    }

    const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject || !subject.isActive) {
      return NextResponse.json({ error: 'Selected subject does not exist or is inactive.' }, { status: 400 });
    }

    const created = await prisma.studyMaterial.create({
      data: {
        subjectId,
        sectionId: body.sectionId ? String(body.sectionId).trim() : null,
        title,
        chapterName,
        description,
        fileUrl,
        fileType,
        allowDownload: body.allowDownload !== undefined ? Boolean(body.allowDownload) : true,
        uploadedById: user.id,
        isActive: true,
      },
      include: {
        subject: { include: { class: { select: { id: true, name: true } } } },
      },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'CREATE_STUDY_MATERIAL',
      module: 'ACADEMICS',
      recordId: created.id,
      newValue: JSON.stringify({ title: created.title, subjectId: created.subjectId, fileType: created.fileType }),
    });

    return NextResponse.json({ success: true, material: created }, { status: 201 });
  } catch (error: any) {
    console.error('[POST /api/study-materials]', error);
    return NextResponse.json({ error: error.message || 'Failed to create study material' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!CREATE_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ error: 'Material ID is required.' }, { status: 400 });

    const existing = await prisma.studyMaterial.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'Study material not found.' }, { status: 404 });

    if (body.subjectId) {
      const subj = await prisma.subject.findUnique({ where: { id: body.subjectId } });
      if (!subj || !subj.isActive) {
        return NextResponse.json({ error: 'Selected subject does not exist or is inactive.' }, { status: 400 });
      }
    }

    const updated = await prisma.studyMaterial.update({
      where: { id },
      data: {
        subjectId: body.subjectId || existing.subjectId,
        title: body.title ? String(body.title).trim() : existing.title,
        chapterName: body.chapterName !== undefined ? (String(body.chapterName).trim() || null) : existing.chapterName,
        description: body.description !== undefined ? (String(body.description).trim() || null) : existing.description,
        fileUrl: body.fileUrl !== undefined ? (String(body.fileUrl).trim() || null) : existing.fileUrl,
        fileType: body.fileType && ALLOWED_FILE_TYPES.includes(String(body.fileType).toUpperCase())
          ? String(body.fileType).toUpperCase()
          : existing.fileType,
      },
      include: {
        subject: { include: { class: { select: { id: true, name: true } } } },
      },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'UPDATE_STUDY_MATERIAL',
      module: 'ACADEMICS',
      recordId: updated.id,
      newValue: JSON.stringify({ title: updated.title, fileType: updated.fileType }),
    });

    return NextResponse.json({ success: true, material: updated });
  } catch (error: any) {
    console.error('[PATCH /api/study-materials]', error);
    return NextResponse.json({ error: error.message || 'Failed to update study material' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!DELETE_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Only Admin or Principal can remove study materials.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id query parameter is required.' }, { status: 400 });

    const existing = await prisma.studyMaterial.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'Study material not found.' }, { status: 404 });

    await prisma.studyMaterial.update({
      where: { id },
      data: { isActive: false },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'ARCHIVE_STUDY_MATERIAL',
      module: 'ACADEMICS',
      recordId: id,
      previousValue: existing.title,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[DELETE /api/study-materials]', error);
    return NextResponse.json({ error: error.message || 'Failed to delete study material' }, { status: 500 });
  }
}
