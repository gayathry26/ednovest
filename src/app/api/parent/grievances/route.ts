import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { requireParentAccess, verifyParentStudentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/grievances
 * Lists ONLY grievances submitted by the authenticated parent user within their school.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.grievances.manage');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const grievances = await prisma.grievanceTicket.findMany({
      where: {
        submittedById: ctx.user.id,
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    return NextResponse.json({
      grievances: grievances.map((g) => ({
        id: g.id,
        ticketNo: g.ticketNo,
        studentId: g.studentId,
        category: g.category,
        subject: g.subject,
        description: g.description,
        priority: g.priority,
        status: g.status,
        resolutionNote: g.resolutionNote,
        createdAt: g.createdAt.toISOString(),
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/parent/grievances]', error);
    return NextResponse.json({ error: error.message || 'Failed to load grievances' }, { status: 500 });
  }
}

/**
 * POST /api/parent/grievances
 * Creates a parent grievance/request ticket (verifies studentId belongs to this parent if provided).
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.grievances.manage');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await req.json();
    const { studentId, category = 'ACADEMICS', subject, description, priority = 'NORMAL' } = body;

    if (!subject?.trim() || !description?.trim()) {
      return NextResponse.json({ error: 'Subject and description are required.' }, { status: 400 });
    }

    let verifiedStudentId: string | null = null;
    if (studentId) {
      const check = await verifyParentStudentAccess(ctx, studentId);
      if (check.error) return check.error;
      verifiedStudentId = check.child.id;
    }

    const ticketNo = `GRV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const ticket = await prisma.grievanceTicket.create({
      data: {
        schoolId: ctx.schoolId,
        studentId: verifiedStudentId,
        ticketNo,
        category: String(category).toUpperCase(),
        subject: String(subject).trim(),
        description: String(description).trim(),
        submittedById: ctx.user.id,
        submittedBy: `${ctx.user.firstName} ${ctx.user.lastName}`.trim(),
        priority: ['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(String(priority).toUpperCase())
          ? String(priority).toUpperCase()
          : 'NORMAL',
        status: 'OPEN',
      },
    });

    await logAudit({
      schoolId: ctx.schoolId,
      userId: ctx.user.id,
      action: 'PARENT_SUBMIT_GRIEVANCE',
      module: 'PARENT_PORTAL',
      recordId: ticket.id,
      newValue: `Submitted grievance ${ticket.ticketNo}: ${ticket.subject}`,
    });

    return NextResponse.json({ success: true, grievance: ticket }, { status: 201 });
  } catch (error: any) {
    console.error('[POST /api/parent/grievances]', error);
    return NextResponse.json({ error: error.message || 'Failed to submit grievance' }, { status: 500 });
  }
}
