import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const classId = searchParams.get('classId');
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const subjects = await prisma.subject.findMany({
      where: {
        ...(classId && { classId }),
        ...(activeOnly && { isActive: true }),
      },
      include: {
        class: { select: { id: true, name: true, numericOrder: true } },
        teacherAllocations: {
          include: {
            teacher: {
              include: { user: { select: { id: true, firstName: true, lastName: true, isActive: true } } },
            },
            section: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ class: { numericOrder: 'asc' } }, { name: 'asc' }],
    });

    return NextResponse.json({ subjects });
  } catch (error: any) {
    console.error('[Subjects GET]', error);
    return NextResponse.json({ error: error.message || 'Failed to load subjects' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { name, code, classId, type = 'CORE', isActive = true } = await req.json();
    if (!name?.trim() || !classId) {
      return NextResponse.json(
        { error: 'Subject name and assigned Class are required.' },
        { status: 400 }
      );
    }

    const cls = await prisma.class.findUnique({ where: { id: classId } });
    if (!cls) return NextResponse.json({ error: 'Selected class not found' }, { status: 404 });

    const duplicate = await prisma.subject.findFirst({
      where: { classId, name: name.trim() },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `Subject "${name.trim()}" is already configured for ${cls.name}.` },
        { status: 409 }
      );
    }

    const subject = await prisma.subject.create({
      data: {
        name: name.trim(),
        code: code?.trim() || `${name.trim().slice(0, 3).toUpperCase()}-${cls.numericOrder}`,
        classId,
        type,
        isActive: Boolean(isActive),
      },
      include: { class: true },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'CREATE_SUBJECT',
      module: 'ACADEMICS',
      recordId: subject.id,
      newValue: JSON.stringify({ name: subject.name, code: subject.code, className: cls.name }),
    });

    return NextResponse.json({ success: true, subject }, { status: 201 });
  } catch (error: any) {
    console.error('[Subjects POST]', error);
    return NextResponse.json({ error: error.message || 'Failed to create subject' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id, name, code, type, isActive, classId } = await req.json();
    if (!id) return NextResponse.json({ error: 'Subject ID is required' }, { status: 400 });

    const subject = await prisma.subject.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(code !== undefined && { code: code?.trim() || null }),
        ...(type !== undefined && { type }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
        ...(classId !== undefined && { classId }),
      },
      include: { class: true },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'UPDATE_SUBJECT',
      module: 'ACADEMICS',
      recordId: subject.id,
      newValue: JSON.stringify({ name: subject.name, isActive: subject.isActive }),
    });

    return NextResponse.json({ success: true, subject });
  } catch (error: any) {
    console.error('[Subjects PUT]', error);
    return NextResponse.json({ error: error.message || 'Failed to update subject' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Subject ID is required' }, { status: 400 });

    const usedInTimetable = await prisma.timetableEntry.count({ where: { subjectId: id } });
    if (usedInTimetable > 0) {
      return NextResponse.json(
        { error: 'Subject is currently used in a timetable. Deactivate it instead of deleting.' },
        { status: 409 }
      );
    }

    await prisma.subject.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Subjects DELETE]', error);
    return NextResponse.json({ error: error.message || 'Failed to delete subject' }, { status: 500 });
  }
}
