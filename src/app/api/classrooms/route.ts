import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const classrooms = await prisma.classroom.findMany({
      where: {
        schoolId,
        ...(activeOnly && { isActive: true }),
      },
      orderBy: [{ roomType: 'asc' }, { roomNumber: 'asc' }],
    });

    return NextResponse.json({ classrooms });
  } catch (error: any) {
    console.error('[Classrooms GET]', error);
    return NextResponse.json({ error: error.message || 'Failed to load classrooms' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const {
      name,
      roomNumber,
      roomType = 'CLASSROOM',
      building = 'Main Block',
      floor = 'Ground Floor',
      capacity = 40,
      isActive = true,
    } = await req.json();

    if (!name?.trim() || !roomNumber?.trim()) {
      return NextResponse.json(
        { error: 'Classroom name and unique room number are required.' },
        { status: 400 }
      );
    }

    const existing = await prisma.classroom.findUnique({
      where: { schoolId_roomNumber: { schoolId, roomNumber: roomNumber.trim() } },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Room number "${roomNumber.trim()}" is already registered.` },
        { status: 409 }
      );
    }

    const classroom = await prisma.classroom.create({
      data: {
        schoolId,
        name: name.trim(),
        roomNumber: roomNumber.trim(),
        roomType,
        building: building?.trim() || 'Main Block',
        floor: floor?.trim() || 'Ground Floor',
        capacity: Number(capacity) || 40,
        isActive: Boolean(isActive),
      },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'CREATE_CLASSROOM',
      module: 'ACADEMICS',
      recordId: classroom.id,
      newValue: JSON.stringify({ name: classroom.name, roomNumber: classroom.roomNumber, roomType }),
    });

    return NextResponse.json({ success: true, classroom }, { status: 201 });
  } catch (error: any) {
    console.error('[Classrooms POST]', error);
    return NextResponse.json({ error: error.message || 'Failed to register classroom' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { id, name, roomNumber, roomType, building, floor, capacity, isActive } = await req.json();
    if (!id) return NextResponse.json({ error: 'Classroom ID is required' }, { status: 400 });

    const existing = await prisma.classroom.findFirst({ where: { id, schoolId } });
    if (!existing) return NextResponse.json({ error: 'Classroom not found' }, { status: 404 });

    const classroom = await prisma.classroom.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(roomNumber !== undefined && { roomNumber: roomNumber.trim() }),
        ...(roomType !== undefined && { roomType }),
        ...(building !== undefined && { building: building?.trim() || null }),
        ...(floor !== undefined && { floor: floor?.trim() || null }),
        ...(capacity !== undefined && { capacity: Number(capacity) || 40 }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'UPDATE_CLASSROOM',
      module: 'ACADEMICS',
      recordId: classroom.id,
      newValue: JSON.stringify({ name: classroom.name, isActive: classroom.isActive }),
    });

    return NextResponse.json({ success: true, classroom });
  } catch (error: any) {
    console.error('[Classrooms PUT]', error);
    return NextResponse.json({ error: error.message || 'Failed to update classroom' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Classroom ID is required' }, { status: 400 });

    const existing = await prisma.classroom.findFirst({ where: { id, schoolId } });
    if (!existing) return NextResponse.json({ error: 'Classroom not found' }, { status: 404 });

    const usedInTimetable = await prisma.timetableEntry.count({ where: { classroomId: id } });
    if (usedInTimetable > 0) {
      return NextResponse.json(
        { error: 'Classroom is currently scheduled in a timetable. Deactivate it instead of deleting.' },
        { status: 409 }
      );
    }

    await prisma.classroom.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Classrooms DELETE]', error);
    return NextResponse.json({ error: error.message || 'Failed to delete classroom' }, { status: 500 });
  }
}
