import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { requireParentAccess, verifyParentStudentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/leave-applications?studentId=<optional>
 * Lists leave applications submitted by this parent for their linked children ONLY.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, ['parent.leave.submit', 'parent.attendance.view']);
    if (auth.error) return auth.error;
    const { ctx } = auth;

    if (ctx.linkedStudentIds.length === 0) {
      return NextResponse.json({ leaveApplications: [] });
    }

    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get('studentId');
    if (studentId) {
      const check = await verifyParentStudentAccess(ctx, studentId);
      if (check.error) return check.error;
    }

    const leaveApplications = await prisma.leaveRequest.findMany({
      where: {
        parentId: ctx.parentProfile.id,
        studentId: studentId ? studentId : { in: ctx.linkedStudentIds },
      },
      include: {
        student: {
          select: {
            id: true,
            admissionNumber: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    return NextResponse.json({
      leaveApplications: leaveApplications.map((l) => ({
        id: l.id,
        studentId: l.studentId,
        studentName: l.student
          ? `${l.student.user.firstName} ${l.student.user.lastName}`
          : 'Linked Child',
        leaveType: l.leaveType,
        startDate: l.startDate.toISOString().split('T')[0],
        endDate: l.endDate.toISOString().split('T')[0],
        daysCount: l.daysCount,
        reason: l.reason,
        status: l.status,
        actionRemarks: l.actionRemarks,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/parent/leave-applications]', error);
    return NextResponse.json({ error: error.message || 'Failed to load leave applications' }, { status: 500 });
  }
}

/**
 * POST /api/parent/leave-applications
 * Submits a leave application strictly for a verified linked child of the authenticated parent.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.leave.submit');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await req.json();
    const { studentId, leaveType = 'MEDICAL', startDate, endDate, reason } = body;

    if (!studentId || !startDate || !endDate || !reason?.trim()) {
      return NextResponse.json(
        { error: 'studentId, startDate, endDate, and reason are required.' },
        { status: 400 }
      );
    }

    // Strictly verify guardian owns this studentId
    const childCheck = await verifyParentStudentAccess(ctx, studentId);
    if (childCheck.error) return childCheck.error;
    const child = childCheck.child;

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
      return NextResponse.json({ error: 'End date must be on or after start date.' }, { status: 400 });
    }
    const daysCount = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);

    const created = await prisma.leaveRequest.create({
      data: {
        schoolId: ctx.schoolId,
        studentId: child.id,
        parentId: ctx.parentProfile.id,
        leaveType: String(leaveType).toUpperCase(),
        startDate: start,
        endDate: end,
        daysCount,
        reason: String(reason).trim(),
        status: 'PENDING',
      },
    });

    await logAudit({
      schoolId: ctx.schoolId,
      userId: ctx.user.id,
      action: 'PARENT_SUBMIT_LEAVE_APPLICATION',
      module: 'PARENT_PORTAL',
      recordId: created.id,
      newValue: `Leave (${leaveType}, ${daysCount}d) submitted for ${child.fullName}`,
    });

    return NextResponse.json(
      {
        success: true,
        leaveApplication: {
          id: created.id,
          studentId: child.id,
          studentName: child.fullName,
          leaveType: created.leaveType,
          startDate: created.startDate.toISOString().split('T')[0],
          endDate: created.endDate.toISOString().split('T')[0],
          daysCount: created.daysCount,
          reason: created.reason,
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[POST /api/parent/leave-applications]', error);
    return NextResponse.json({ error: error.message || 'Failed to submit leave application' }, { status: 500 });
  }
}
