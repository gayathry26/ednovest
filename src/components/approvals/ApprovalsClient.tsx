'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckSquare,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  Settings2,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { APPROVAL_ENTITY_TYPES, parseWorkflowSteps } from '@/lib/approvals/engine';
import { formatDate } from '@/lib/formatters';

export const ApprovalsClient: React.FC<{ userRole: string }> = ({ userRole }) => {
  const [activeTab, setActiveTab] = useState('inbox');
  const [loading, setLoading] = useState(true);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [newReqOpen, setNewReqOpen] = useState(false);
  const [decideReq, setDecideReq] = useState<any | null>(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reqForm, setReqForm] = useState({
    entityType: 'LEAVE',
    title: '',
    summary: '',
    priority: 'NORMAL',
  });

  const [wfModalOpen, setWfModalOpen] = useState(false);
  const [wfForm, setWfForm] = useState({
    entityType: 'FEE_CONCESSION',
    name: 'Fee Waiver & Concession Approval',
    step1Role: 'ACCOUNTANT',
    step1Label: 'Accounts Verification',
    step2Role: 'PRINCIPAL',
    step2Label: 'Principal Final Sign-off',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/approvals?status=${statusFilter}`);
      const data = await res.json();
      if (res.ok) {
        setWorkflows(data.workflows || []);
        setRequests(data.requests || []);
      }
    } catch {
      showToast('Failed to load approvals', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqForm.title.trim() || !reqForm.summary.trim()) {
      showToast('Title and summary are required', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_REQUEST', ...reqForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit request');
      showToast('Approval request submitted into workflow', 'success');
      setNewReqOpen(false);
      setReqForm({ entityType: 'LEAVE', title: '', summary: '', priority: 'NORMAL' });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!decideReq) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DECIDE_STEP',
          requestId: decideReq.id,
          decision,
          remarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Decision failed');
      showToast(`Step marked ${decision}`, decision === 'APPROVED' ? 'success' : 'warning');
      setDecideReq(null);
      setRemarks('');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const steps = [
        { order: 1, role: wfForm.step1Role, label: wfForm.step1Label },
        ...(wfForm.step2Role ? [{ order: 2, role: wfForm.step2Role, label: wfForm.step2Label }] : []),
      ];
      const res = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_WORKFLOW',
          entityType: wfForm.entityType,
          name: wfForm.name,
          steps,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save workflow');
      showToast('Approval workflow updated', 'success');
      setWfModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;
  const approvedCount = requests.filter((r) => r.status === 'APPROVED').length;
  const rejectedCount = requests.filter((r) => r.status === 'REJECTED').length;

  const canApprove = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'HR_MANAGER', 'ACCOUNTANT', 'CLASS_TEACHER'].includes(userRole);
  const canConfigure = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(userRole);

  const columns: Column<any>[] = [
    {
      key: 'title',
      header: 'Request',
      render: (row) => (
        <div className="max-w-xs">
          <div className="flex items-center gap-1.5 mb-0.5">
            <Badge variant="cyan" size="xs">{row.entityType.replace(/_/g, ' ')}</Badge>
            {row.priority === 'URGENT' && <Badge variant="danger" size="xs">URGENT</Badge>}
          </div>
          <p className="font-semibold text-[#14142B] text-sm">{row.title}</p>
          <p className="text-xs text-[#6B7280] line-clamp-1">{row.summary}</p>
        </div>
      ),
    },
    {
      key: 'requesterName',
      header: 'Requested By',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold text-[#14142B]">{row.requesterName}</p>
          <p className="text-[11px] text-[#A0A4B0]">{formatDate(row.createdAt, 'dd MMM yyyy')}</p>
        </div>
      ),
    },
    {
      key: 'currentStep',
      header: 'Workflow Progress',
      render: (row) => {
        const steps = row.workflow ? parseWorkflowSteps(row.workflow.stepsJson) : [];
        const activeStep = steps[row.currentStep - 1];
        return (
          <div>
            <p className="text-xs font-semibold text-[#14142B]">
              Step {row.currentStep} of {row.totalSteps}
            </p>
            <p className="text-[11px] text-[#6B7280]">
              {row.status === 'PENDING' && activeStep
                ? `Awaiting ${activeStep.role.replace(/_/g, ' ')}`
                : row.status}
            </p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'APPROVED' ? 'success' : row.status === 'REJECTED' ? 'danger' : 'pending'
          }
          size="xs"
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      sortable: false,
      render: (row) =>
        row.status === 'PENDING' && canApprove ? (
          <Button size="xs" variant="primary" onClick={() => setDecideReq(row)}>
            Review
          </Button>
        ) : (
          <span className="text-xs text-[#A0A4B0]">
            {row.actions?.length || 0} action(s)
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Approval Workflows</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Multi-step approvals for leave, fee concessions, TC requests, purchase requisitions, gate passes, certificates, and outing passes.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {canConfigure && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Settings2 className="w-4 h-4 text-[#F2545B]" />}
              onClick={() => setWfModalOpen(true)}
            >
              Configure Chain
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setNewReqOpen(true)}
          >
            New Request
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard compact title="Pending Review" value={pendingCount} icon={<Clock className="w-6 h-6" />} variant="coral" />
        <StatCard compact title="Approved" value={approvedCount} icon={<CheckCircle2 className="w-6 h-6" />} variant="coral" />
        <StatCard compact title="Rejected" value={rejectedCount} icon={<XCircle className="w-6 h-6" />} variant="coral" />
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'inbox', label: 'Approval Inbox', count: requests.length, icon: <CheckSquare className="w-4 h-4" /> },
          { id: 'workflows', label: 'Configured Chains', count: workflows.length, icon: <Settings2 className="w-4 h-4" /> },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : activeTab === 'inbox' ? (
        <DataTable
          columns={columns}
          data={requests}
          searchPlaceholder="Search approval requests..."
          exportFilename="approval_requests"
          filters={
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[#E2E5EE] bg-white text-xs font-semibold text-[#14142B]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {workflows.map((wf) => {
            const steps = parseWorkflowSteps(wf.stepsJson);
            return (
              <Card key={wf.id} hoverEffect className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant="coral" size="xs">{wf.entityType.replace(/_/g, ' ')}</Badge>
                    <h3 className="text-[15px] font-bold text-[#14142B] mt-2">{wf.name}</h3>
                  </div>
                  <Badge variant="success" size="xs">Active</Badge>
                </div>
                <div className="space-y-2">
                  {steps.map((s) => (
                    <div key={s.order} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F5F6FA] text-xs">
                      <span className="w-6 h-6 rounded-full bg-[#F2545B] text-white font-bold flex items-center justify-center shrink-0">
                        {s.order}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#14142B] truncate">{s.label}</p>
                        <p className="text-[11px] text-[#6B7280]">Role: {s.role.replace(/_/g, ' ')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* New Request Modal */}
      <Modal
        isOpen={newReqOpen}
        onClose={() => setNewReqOpen(false)}
        title="Submit Approval Request"
        subtitle="Routes automatically through the configured multi-step chain"
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Request Type</label>
              <select
                value={reqForm.entityType}
                onChange={(e) => setReqForm({ ...reqForm, entityType: e.target.value })}
                className={FORM_STYLES.select}
              >
                {APPROVAL_ENTITY_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Priority</label>
              <select
                value={reqForm.priority}
                onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}
                className={FORM_STYLES.select}
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Title *</label>
            <input
              value={reqForm.title}
              onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })}
              placeholder="e.g. 25% Sibling Concession for Class 8-A"
              className={FORM_STYLES.input}
              required
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Details / Justification *</label>
            <textarea
              rows={3}
              value={reqForm.summary}
              onChange={(e) => setReqForm({ ...reqForm, summary: e.target.value })}
              className={FORM_STYLES.input}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setNewReqOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submitting}>Submit Request</Button>
          </div>
        </form>
      </Modal>

      {/* Review & Decide Modal */}
      <Modal
        isOpen={Boolean(decideReq)}
        onClose={() => setDecideReq(null)}
        title={decideReq?.title || 'Review Request'}
        subtitle={`Step ${decideReq?.currentStep || 1} of ${decideReq?.totalSteps || 1} • Requested by ${decideReq?.requesterName || ''}`}
      >
        {decideReq && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F5F6FA] text-sm text-[#14142B]">
              {decideReq.summary}
            </div>
            {decideReq.actions?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#6B7280] uppercase">Previous Actions</p>
                {decideReq.actions.map((a: any) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-[#FAFBFD] text-xs flex justify-between">
                    <span><strong>{a.actorName}</strong> (Step {a.stepOrder}): {a.remarks || 'No remarks'}</span>
                    <Badge variant={a.decision === 'APPROVED' ? 'success' : 'danger'} size="xs">{a.decision}</Badge>
                  </div>
                ))}
              </div>
            )}
            <div>
              <label className={FORM_STYLES.label}>Approval Remarks</label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional comments for audit trail..."
                className={FORM_STYLES.input}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDecideReq(null)}>Cancel</Button>
              <Button variant="danger" isLoading={submitting} onClick={() => handleDecision('REJECTED')}>
                Reject
              </Button>
              <Button variant="success" isLoading={submitting} onClick={() => handleDecision('APPROVED')}>
                Approve Step
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Configure Workflow Chain Modal */}
      <Modal
        isOpen={wfModalOpen}
        onClose={() => setWfModalOpen(false)}
        title="Configure Approval Chain"
        subtitle="Define multi-step approver roles for any request type"
      >
        <form onSubmit={handleSaveWorkflow} className="space-y-4">
          <div>
            <label className={FORM_STYLES.label}>Entity Type</label>
            <select
              value={wfForm.entityType}
              onChange={(e) => setWfForm({ ...wfForm, entityType: e.target.value })}
              className={FORM_STYLES.select}
            >
              {APPROVAL_ENTITY_TYPES.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Workflow Name</label>
            <input
              value={wfForm.name}
              onChange={(e) => setWfForm({ ...wfForm, name: e.target.value })}
              className={FORM_STYLES.input}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Step 1 Role</label>
              <select
                value={wfForm.step1Role}
                onChange={(e) => setWfForm({ ...wfForm, step1Role: e.target.value })}
                className={FORM_STYLES.select}
              >
                <option value="CLASS_TEACHER">Class Teacher</option>
                <option value="ACCOUNTANT">Accountant</option>
                <option value="HR_MANAGER">HR Manager</option>
                <option value="VICE_PRINCIPAL">Vice Principal</option>
                <option value="PRINCIPAL">Principal</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Step 1 Label</label>
              <input
                value={wfForm.step1Label}
                onChange={(e) => setWfForm({ ...wfForm, step1Label: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Step 2 Role (Final)</label>
              <select
                value={wfForm.step2Role}
                onChange={(e) => setWfForm({ ...wfForm, step2Role: e.target.value })}
                className={FORM_STYLES.select}
              >
                <option value="">Single Step Only</option>
                <option value="PRINCIPAL">Principal</option>
                <option value="SCHOOL_ADMIN">School Admin</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Step 2 Label</label>
              <input
                value={wfForm.step2Label}
                onChange={(e) => setWfForm({ ...wfForm, step2Label: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setWfModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submitting}>Save Chain</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
