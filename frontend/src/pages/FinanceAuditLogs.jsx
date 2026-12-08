import { useState } from 'react';
import { FileSearch, Shield } from 'lucide-react';
import { useFetch } from '../hooks/useFetch.js';
import { Alert, Badge, DataTable, Field, PageHeader, Select } from '../components/ui.jsx';

const ACTION_TYPES = [
  'FEE_STRUCTURE_CREATED',
  'FEE_AMOUNT_CHANGED',
  'FEE_STRUCTURE_UPDATED',
  'FEE_STRUCTURE_TOGGLED',
  'FEE_CATEGORY_CREATED',
  'FEE_CATEGORY_UPDATED',
  'CONCESSION_APPROVED',
  'INVOICE_GENERATED',
  'PARTIAL_PAYMENT_RECORDED',
  'FINAL_PAYMENT_RECORDED',
  'PAYMENT_RECORDED',
  'FEE_REVISION_ADJUSTMENT_APPLIED',
  'CREDIT_CARRY_FORWARD_CREATED',
  'ACCOUNTANT_PERMISSION_CHANGED',
];

function formatJsonSummary(raw) {
  if (!raw) return '—';
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Object.entries(obj)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
      .join(' • ');
  } catch {
    return String(raw);
  }
}

export default function FinanceAuditLogs() {
  const [userRole, setUserRole] = useState('');
  const [userId, setUserId] = useState('');
  const [actionType, setActionType] = useState('');
  const [classId, setClassId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const classes = useFetch('/academics/classes');
  const logs = useFetch('/fees/audit-logs', {
    user_role: userRole || undefined,
    user_id: userId || undefined,
    action_type: actionType || undefined,
    class_id: classId || undefined,
    from_date: fromDate || undefined,
    to_date: toDate || undefined,
  });

  return (
    <>
      <PageHeader
        title="MD — Finance Audit Monitoring"
        subtitle="Immutable, backend-recorded audit trail of every Admin & Accountant finance action"
        icon={FileSearch}
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-xs font-semibold text-muted">
        <Shield size={14} className="text-coral" /> Strictly read-only & immutable. No Admin, Accountant, or MD can modify or delete audit log entries.
      </div>

      <div className="card mb-5 grid gap-3 p-4 md:grid-cols-3 xl:grid-cols-6">
        <Field label="User Role">
          <select className="input" value={userRole} onChange={(e) => setUserRole(e.target.value)}>
            <option value="">All roles</option>
            <option value="SCHOOL_ADMIN">School Admin</option>
            <option value="SUPER_ADMIN">Super Admin</option>
            <option value="ACCOUNTANT">Accountant</option>
          </select>
        </Field>
        <Field label="User">
          <Select value={userId} onChange={setUserId} options={logs.data?.actors || []} valueKey="user_id" labelKey={(a) => `${a.user_name} (${a.user_role})`} placeholder="All users" />
        </Field>
        <Field label="Action Type">
          <select className="input" value={actionType} onChange={(e) => setActionType(e.target.value)}>
            <option value="">All actions</option>
            {ACTION_TYPES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
        <Field label="Affected Class">
          <Select value={classId} onChange={setClassId} options={classes.data?.data || []} valueKey="class_id" labelKey="name" placeholder="All classes" />
        </Field>
        <Field label="From Date">
          <input type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </Field>
        <Field label="To Date">
          <input type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </Field>
      </div>

      <Alert>{logs.error}</Alert>

      <div className="card">
        <DataTable
          loading={logs.loading}
          rows={logs.data?.data}
          rowKey="audit_id"
          empty="No finance audit records match your filters."
          columns={[
            { key: 'audit_id', label: 'Action ID', render: (r) => `#${r.audit_id}` },
            { key: 'created_at', label: 'Date & Time', render: (r) => String(r.created_at || '').replace('T', ' ').slice(0, 19) },
            {
              key: 'user_name',
              label: 'Modified By',
              render: (r) => (
                <div>
                  <p className="font-semibold">{r.user_name}</p>
                  <p className="text-[11px] text-muted">{r.user_role} (ID #{r.user_id || '—'})</p>
                </div>
              ),
            },
            { key: 'action_type', label: 'Action', render: (r) => <Badge tone="coral">{r.action_type}</Badge> },
            { key: 'module_name', label: 'Module' },
            {
              key: 'affected',
              label: 'Class / Student',
              render: (r) => r.affected_student_name
                ? `${r.affected_student_name} (${r.affected_class_name || ''})`
                : r.affected_class_name || '—',
            },
            {
              key: 'previous_value',
              label: 'Previous Value',
              render: (r) => <span className="block max-w-xs whitespace-normal text-xs text-muted">{formatJsonSummary(r.previous_value)}</span>,
            },
            {
              key: 'new_value',
              label: 'New Value',
              render: (r) => <span className="block max-w-xs whitespace-normal text-xs font-medium text-ink">{formatJsonSummary(r.new_value)}</span>,
            },
            { key: 'reason', label: 'Reason', render: (r) => <span className="block max-w-xs whitespace-normal text-xs">{r.reason || '—'}</span> },
            { key: 'ip_address', label: 'IP' },
          ]}
        />
      </div>
    </>
  );
}
