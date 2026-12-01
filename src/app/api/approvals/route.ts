import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import { parseWorkflowSteps, canRoleActOnStep } from '@/lib/approvals/engine';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'APPROVALS', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const entityType = req.nextUrl.searchParams.get('entityType') || undefined;
    const status = req.nextUrl.searchParams.get('status') || undefined;

    const [workflows, requests] = await Promise.all([
      prisma.approvalWorkflow.findMany({ orderBy: { name: 'asc' } }),
      prisma.approvalRequest.findMany({
        where: {
          ...(entityType && entityType !== 'ALL' ? { entityType } : {}),
          ...(status && status !== 'ALL' ? { status } : {}),
        },
        include: {
          workflow: true,
          actions: { orderBy: { actedAt: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    return NextResponse.json({ workflows, requests });
  } catch (error: any) {
    console.error('[Approvals GET]', error);
    return NextResponse.json({ error: 'Failed to load approval workflows' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_REQUEST') {
      if (!hasPermission(user, 'APPROVALS', 'CREATE')) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { entityType, title, summary, priority = 'NORMAL', entityId } = body;
      if (!entityType || !title || !summary) {
        return NextResponse.json({ error: 'Entity type, title, and summary are required' }, { status: 400 });
      }

      let workflow = await prisma.approvalWorkflow.findUnique({ where: { entityType } });
      if (!workflow) {
        workflow = await prisma.approvalWorkflow.create({
          data: {
            entityType,
            name: `${entityType.replace(/_/g, ' ')} Workflow`,
            stepsJson: JSON.stringify([
              { order: 1, role: 'CLASS_TEACHER', label: 'Department / Class Verification' },
              { order: 2, role: 'PRINCIPAL', label: 'Principal Final Sign-off' },
            ]),
          },
        });
      }

      const steps = parseWorkflowSteps(workflow.stepsJson);
      const created = await prisma.approvalRequest.create({
        data: {
          workflowId: workflow.id,
          entityType,
          entityId: entityId || null,
          title,
          summary,
          priority,
          requesterId: user.id,
          requesterName: `${user.firstName} ${user.lastName}`,
          currentStep: 1,
          totalSteps: steps.length,
          status: 'PENDING',
        },
        include: { workflow: true, actions: true },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_APPROVAL_REQUEST',
        module: 'APPROVALS',
        recordId: created.id,
        newValue: JSON.stringify({ entityType, title, totalSteps: steps.length }),
      });

      return NextResponse.json({ success: true, request: created }, { status: 201 });
    }

    if (action === 'DECIDE_STEP') {
      if (!hasPermission(user, 'APPROVALS', 'APPROVE')) {
        return NextResponse.json({ error: 'You do not have approval permissions' }, { status: 403 });
      }
      const { requestId, decision, remarks } = body;
      if (!requestId || !['APPROVED', 'REJECTED'].includes(decision)) {
        return NextResponse.json({ error: 'Valid requestId and decision (APPROVED/REJECTED) required' }, { status: 400 });
      }

      const existing = await prisma.approvalRequest.findUnique({
        where: { id: requestId },
        include: { workflow: true },
      });
      if (!existing) return NextResponse.json({ error: 'Approval request not found' }, { status: 404 });
      if (existing.status !== 'PENDING') {
        return NextResponse.json({ error: `Request is already ${existing.status}` }, { status: 400 });
      }

      const steps = parseWorkflowSteps(existing.workflow.stepsJson);
      const activeStep = steps[existing.currentStep - 1] || steps[0];

      if (!canRoleActOnStep(user.role, activeStep.role)) {
        return NextResponse.json(
          { error: `Current step requires role ${activeStep.role}` },
          { status: 403 }
        );
      }

      await prisma.approvalStepAction.create({
        data: {
          requestId: existing.id,
          stepOrder: existing.currentStep,
          roleRequired: activeStep.role,
          actorId: user.id,
          actorName: `${user.firstName} ${user.lastName}`,
          decision,
          remarks: remarks || null,
        },
      });

      const isFinalStep = existing.currentStep >= existing.totalSteps;
      const nextStatus =
        decision === 'REJECTED' ? 'REJECTED' : isFinalStep ? 'APPROVED' : 'PENDING';
      const nextStep =
        decision === 'APPROVED' && !isFinalStep ? existing.currentStep + 1 : existing.currentStep;

      const updated = await prisma.approvalRequest.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          currentStep: nextStep,
        },
        include: { workflow: true, actions: { orderBy: { actedAt: 'asc' } } },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: `APPROVAL_STEP_${decision}`,
        module: 'APPROVALS',
        recordId: updated.id,
        previousValue: JSON.stringify({ status: existing.status, step: existing.currentStep }),
        newValue: JSON.stringify({ status: updated.status, step: updated.currentStep, remarks }),
      });

      return NextResponse.json({ success: true, request: updated });
    }

    if (action === 'SAVE_WORKFLOW') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Only administrators can edit workflow steps' }, { status: 403 });
      }
      const { entityType, name, description, steps } = body;
      if (!entityType || !name || !Array.isArray(steps) || steps.length === 0) {
        return NextResponse.json({ error: 'Workflow entityType, name, and at least one step required' }, { status: 400 });
      }

      const normalizedSteps = steps.map((s: any, idx: number) => ({
        order: idx + 1,
        role: String(s.role || 'PRINCIPAL'),
        label: String(s.label || `Step ${idx + 1}`),
      }));

      const saved = await prisma.approvalWorkflow.upsert({
        where: { entityType },
        update: { name, description: description || null, stepsJson: JSON.stringify(normalizedSteps) },
        create: { entityType, name, description: description || null, stepsJson: JSON.stringify(normalizedSteps) },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'SAVE_APPROVAL_WORKFLOW',
        module: 'APPROVALS',
        recordId: saved.id,
        newValue: JSON.stringify({ entityType, steps: normalizedSteps }),
      });

      return NextResponse.json({ success: true, workflow: saved });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Approvals POST]', error);
    return NextResponse.json({ error: error.message || 'Approval operation failed' }, { status: 500 });
  }
}
