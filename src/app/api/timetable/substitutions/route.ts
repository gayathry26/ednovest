import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import { dispatchNotification } from '@/lib/notifications';
import { prisma } from '@/lib/db';
import {
  getDailySubstitutionBoard,
  assignSubstituteAtomic,
  markTeacherAbsentForDate,
} from '@/services/substitution.service';

const MANAGE_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canAccessModule(user.role, 'ACADEMICS')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const dateStr = searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const academicYearId = searchParams.get('academicYearId') || undefined;

    const board = await getDailySubstitutionBoard(dateStr, academicYearId);
    return NextResponse.json({
      ...board,
      canManage: MANAGE_ROLES.includes(user.role),
    });
  } catch (error: any) {
    console.error('[GET /api/timetable/substitutions]', error);
    return NextResponse.json({ error: error.message || 'Failed to load substitution board' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!MANAGE_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only Admin, Principal, or Vice Principal can manage substitutions.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'MARK_TEACHER_ABSENT') {
      const { teacherProfileId, dateStr, status } = body;
      if (!teacherProfileId || !dateStr) {
        return NextResponse.json({ error: 'teacherProfileId and dateStr are required' }, { status: 400 });
      }
      const record = await markTeacherAbsentForDate({
        teacherProfileId,
        dateStr,
        status: status || 'ABSENT',
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'MARK_TEACHER_ABSENCE',
        module: 'TIMETABLE',
        recordId: record.id,
        newValue: JSON.stringify({ teacherProfileId, dateStr, status: record.status }),
      });

      return NextResponse.json({ success: true, record });
    }

    // Default: ASSIGN_SUBSTITUTE
    const { dateStr, timetableEntryId, substituteTeacherId, reason } = body;
    if (!dateStr || !timetableEntryId || !substituteTeacherId) {
      return NextResponse.json(
        { error: 'dateStr, timetableEntryId, and substituteTeacherId are required' },
        { status: 400 }
      );
    }

    const saved = await assignSubstituteAtomic({
      dateStr,
      timetableEntryId,
      substituteTeacherId,
      reason,
      assignedById: user.id,
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'ASSIGN_SUBSTITUTE',
      module: 'TIMETABLE',
      recordId: saved.id,
      newValue: JSON.stringify({
        dateStr,
        timetableEntryId,
        substituteTeacherId,
        periodIndex: saved.periodIndex,
      }),
    });

    // Notify substitute teacher (and absent teacher) immediately
    const subDetails = await prisma.substituteAssignment.findUnique({
      where: { id: saved.id },
      include: {
        substituteTeacher: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
        absentTeacher: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
        section: { include: { class: true } },
        subject: true,
        timetableEntry: { include: { classroom: true } },
      },
    });
    if (subDetails?.substituteTeacher?.user?.id) {
      const origName = `${subDetails.absentTeacher.user.firstName} ${subDetails.absentTeacher.user.lastName}`.trim();
      const roomLabel = subDetails.timetableEntry?.classroom
        ? `${subDetails.timetableEntry.classroom.name} (${subDetails.timetableEntry.classroom.roomNumber})`
        : subDetails.timetableEntry?.roomNumber || subDetails.section.roomNo || 'Room TBA';
      await dispatchNotification({
        userId: subDetails.substituteTeacher.user.id,
        title: `Substitute Duty Assigned: ${subDetails.subject?.name || 'Class'}`,
        message: `Cover Period ${subDetails.periodIndex} on ${dateStr} for ${origName} in ${subDetails.section.class.name} – Section ${subDetails.section.name} (${roomLabel}).`,
        type: 'SUBSTITUTE_ALERT',
        link: '/dashboard/my-timetable',
        channels: ['IN_APP'],
      });
    }

    return NextResponse.json({ success: true, assignment: saved });
  } catch (error: any) {
    console.error('[POST /api/timetable/substitutions]', error);
    const status = error.message?.includes('already') || error.message?.includes('not') ? 409 : 400;
    return NextResponse.json({ error: error.message || 'Substitution assignment failed' }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id, status } = await req.json();
    if (!id || !['ASSIGNED', 'ACKNOWLEDGED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return NextResponse.json({ error: 'Valid id and status are required' }, { status: 400 });
    }

    const existing = await prisma.substituteAssignment.findUnique({
      where: { id },
      include: { substituteTeacher: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Substitution assignment not found' }, { status: 404 });
    }

    const isAssignedTeacher = existing.substituteTeacher.userId === user.id;
    if (!MANAGE_ROLES.includes(user.role) && !isAssignedTeacher) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!MANAGE_ROLES.includes(user.role) && status === 'CANCELLED') {
      return NextResponse.json({ error: 'Only Admin/Principal can cancel substitutions' }, { status: 403 });
    }

    const updated = await prisma.substituteAssignment.update({
      where: { id },
      data: { status },
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'UPDATE_SUBSTITUTION_STATUS',
      module: 'TIMETABLE',
      recordId: updated.id,
      previousValue: existing.status,
      newValue: status,
    });

    return NextResponse.json({ success: true, assignment: updated });
  } catch (error: any) {
    console.error('[PATCH /api/timetable/substitutions]', error);
    return NextResponse.json({ error: error.message || 'Failed to update substitution' }, { status: 500 });
  }
}
