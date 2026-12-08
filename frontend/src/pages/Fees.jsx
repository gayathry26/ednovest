import { useEffect, useState } from 'react';
import {
  Receipt, Plus, Download, IndianRupee, Eye, Edit3, Users, Wallet, AlertTriangle, CheckCircle2, Lock, FileText,
} from 'lucide-react';
import api, { apiError, downloadPdf } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import {
  Alert, Badge, DataTable, EmptyState, Field, Modal, PageHeader, Select, Spinner, StatCard, Tabs, statusTone, inr, fmtDate,
} from '../components/ui.jsx';

const FREQUENCIES = ['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUALLY', 'ONE_TIME'];
const PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'];
const STATUS_OPTIONS = ['PAID', 'PARTIAL', 'PENDING', 'OVERDUE', 'UNASSIGNED'];

export default function Fees() {
  const { user } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role_code);
  const canOperate = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'].includes(user.role_code);

  // Accountant prioritizes class-wise student data & payments; Admin gets same clean workspace + Structure Management
  const [tab, setTab] = useState('students');
  const [msg, setMsg] = useState({ ok: '', err: '' });

  // Shared Dashboard + Class-wise Filters
  const [clsSec, setClsSec] = useState({ classId: '', sectionId: '' });
  const [yearId, setYearId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const years = useFetch('/fees/academic-years');
  const classes = useFetch('/academics/classes');
  const categories = useFetch('/fees/categories');

  const dashParams = {
    academic_year_id: yearId || undefined,
    class_id: clsSec.classId || undefined,
    section_id: clsSec.sectionId || undefined,
    fee_category_id: categoryId || undefined,
    status: statusFilter || undefined,
    from_date: fromDate || undefined,
    to_date: toDate || undefined,
  };
  const dashboard = useFetch('/fees/dashboard', dashParams);
  const students = useFetch('/fees/students', {
    academic_year_id: yearId || undefined,
    class_id: clsSec.classId || undefined,
    section_id: clsSec.sectionId || undefined,
    status: statusFilter || undefined,
    search: search || undefined,
  });
  const invoices = useFetch('/fees/invoices', {
    class_id: clsSec.classId || undefined,
    section_id: clsSec.sectionId || undefined,
    status: statusFilter && statusFilter !== 'UNASSIGNED' ? statusFilter : undefined,
  });
  const payments = useFetch('/fees/payments');
  const structures = useFetch('/fees/structures', {
    class_id: clsSec.classId || undefined,
    academic_year_id: yearId || undefined,
  });
  const concessions = useFetch('/fees/concessions');

  // Student Financial Profile modal state
  const [profileStudentId, setProfileStudentId] = useState(null);
  const profile = useFetch(profileStudentId ? `/fees/students/${profileStudentId}/profile` : null);

  // Collect Payment modal state + inline confirmation step (no native window.confirm)
  const [payInv, setPayInv] = useState(null);
  const [payForm, setPayForm] = useState({ amount_paid: '', payment_mode: 'UPI', transaction_ref: '', notes: '' });
  const [payConfirming, setPayConfirming] = useState(false);
  const [paySubmitting, setPaySubmitting] = useState(false);

  // Invoice Installment & Adjustment breakdown modal + Admin Mid-Cycle Fee Adjustment modal
  const [inspectInv, setInspectInv] = useState(null);
  const [adjustInv, setAdjustInv] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ delta_amount: '', reason: '' });

  // Admin: Create / Edit Fee Structure modal state
  const [structForm, setStructForm] = useState({
    class_id: '', section_id: '', fee_category_id: '', academic_year_id: '',
    name: '', amount: '', frequency: 'QUARTERLY', due_date: '', installment_count: 1, allow_concession: true, reason: '',
  });
  const [structSections, setStructSections] = useState([]);
  const [editStruct, setEditStruct] = useState(null);
  const [catName, setCatName] = useState('');
  const [concForm, setConcForm] = useState({ student_id: '', concession_type: 'SCHOLARSHIP', discount_type: 'FIXED', discount_value: '', reason: '' });

  useEffect(() => {
    if (!structForm.class_id) { setStructSections([]); return; }
    api.get('/academics/sections', { params: { class_id: structForm.class_id } })
      .then((r) => setStructSections(r.data.data || []))
      .catch(() => setStructSections([]));
  }, [structForm.class_id]);

  const reloadAll = () => {
    dashboard.reload();
    students.reload();
    invoices.reload();
    payments.reload();
    structures.reload();
    concessions.reload();
    if (profileStudentId) profile.reload();
  };

  const ok = (text) => setMsg({ ok: text, err: '' });
  const fail = (err) => setMsg({ ok: '', err: apiError(err) });

  const handleGenerateInvoice = async (studentId, studentName) => {
    if (!window.confirm(`Generate official fee invoice for ${studentName} from Admin-assigned fee structures?`)) return;
    try {
      const { data } = await api.post('/fees/invoices/generate', { student_id: studentId });
      ok(`Invoice ${data.invoice_number} generated (${inr(data.balance_amount)} due)`);
      reloadAll();
    } catch (e) { fail(e); }
  };

  const handleCollectPayment = async () => {
    if (paySubmitting) return;
    setPaySubmitting(true);
    try {
      const { data } = await api.post('/fees/payments', {
        fee_id: payInv.fee_id,
        amount_paid: Number(payForm.amount_paid),
        payment_mode: payForm.payment_mode,
        transaction_ref: payForm.transaction_ref || undefined,
        notes: payForm.notes || undefined,
      });
      ok(
        `${data.data.is_final_payment ? 'Final' : 'Partial'} Payment #${data.data.installment_number} recorded — Receipt ${data.data.receipt_number} | Remaining Balance: ${inr(data.data.balance_after)}`
      );
      setPayInv(null);
      setPayConfirming(false);
      setPayForm({ amount_paid: '', payment_mode: 'UPI', transaction_ref: '', notes: '' });
      reloadAll();
    } catch (e) {
      fail(e);
      setPayConfirming(false);
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleAdjustInvoice = async () => {
    try {
      const { data } = await api.post(`/fees/invoices/${adjustInv.fee_id}/adjust`, {
        delta_amount: Number(adjustForm.delta_amount),
        reason: adjustForm.reason,
      });
      ok(`Mid-cycle adjustment applied (${inr(data.data.delta_amount)}). New Net: ${inr(data.data.new_net)} | Recalculated Balance: ${inr(data.data.recalculated_balance)}`);
      setAdjustInv(null);
      setAdjustForm({ delta_amount: '', reason: '' });
      reloadAll();
    } catch (e) { fail(e); }
  };

  const handleCreateStructure = async () => {
    if (!window.confirm(`Create fee structure "${structForm.name}" (${inr(structForm.amount)}) and automatically assign it to all active students in this class?`)) return;
    try {
      const { data } = await api.post('/fees/structures', {
        ...structForm,
        class_id: Number(structForm.class_id),
        section_id: structForm.section_id ? Number(structForm.section_id) : undefined,
        fee_category_id: Number(structForm.fee_category_id),
        academic_year_id: structForm.academic_year_id ? Number(structForm.academic_year_id) : undefined,
        amount: Number(structForm.amount),
        installment_count: Number(structForm.installment_count || 1),
      });
      ok(`Fee structure created (ID ${data.fee_structure_id}) and auto-assigned to ${data.auto_assigned_students} student(s).`);
      setStructForm({
        class_id: '', section_id: '', fee_category_id: '', academic_year_id: '',
        name: '', amount: '', frequency: 'QUARTERLY', due_date: '', installment_count: 1, allow_concession: true, reason: '',
      });
      reloadAll();
    } catch (e) { fail(e); }
  };

  const handleUpdateStructure = async () => {
    if (!window.confirm(`Update "${editStruct.name}" to ${inr(editStruct.amount)}? Historical invoices & payments will be preserved, and this change will be logged for MD audit.`)) return;
    try {
      const { data } = await api.put(`/fees/structures/${editStruct.fee_structure_id}`, {
        name: editStruct.name,
        amount: Number(editStruct.amount),
        frequency: editStruct.frequency,
        due_date: editStruct.due_date || null,
        installment_count: Number(editStruct.installment_count || 1),
        is_active: Boolean(editStruct.is_active),
        apply_to_open_invoices: Boolean(editStruct.apply_to_open_invoices),
        reason: editStruct.reason || 'Admin updated class fee structure',
      });
      ok(`Fee structure updated (${data.synced_students} student assignment(s) synced${data.adjusted_open_invoices ? `, ${data.adjusted_open_invoices} open invoice(s) adjusted` : ''}). Audit log recorded.`);
      setEditStruct(null);
      reloadAll();
    } catch (e) { fail(e); }
  };

  const handleCreateCategory = async () => {
    try {
      await api.post('/fees/categories', { name: catName });
      ok(`Fee category "${catName}" added`);
      setCatName('');
      categories.reload();
    } catch (e) { fail(e); }
  };

  const handleCreateConcession = async () => {
    if (!window.confirm('Approve this student fee concession? This action will be recorded in Finance Audit Logs.')) return;
    try {
      await api.post('/fees/concessions', {
        ...concForm,
        student_id: Number(concForm.student_id),
        discount_value: Number(concForm.discount_value),
      });
      ok('Concession approved and logged.');
      setConcForm({ student_id: '', concession_type: 'SCHOLARSHIP', discount_type: 'FIXED', discount_value: '', reason: '' });
      reloadAll();
    } catch (e) { fail(e); }
  };

  const d = dashboard.data?.data || {};
  const groups = students.data?.groups || [];

  return (
    <>
      <PageHeader
        title="Finance & Fees"
        subtitle={
          isAdmin
            ? 'Admin fee structure configuration, class-wise allocation, collections, and financial analytics'
            : canOperate
              ? 'Class-wise student fees, invoice generation, payment collection, and receipts'
              : 'Read-only financial oversight across classes, fee structures, and collections'
        }
        icon={Receipt}
      />

      {/* Live Database-Driven Finance Dashboard */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Fees Assigned" value={inr(d.total_assigned)} icon={Wallet} />
        <StatCard label="Total Collected" value={inr(d.total_collected)} icon={CheckCircle2} tone="green" index={1} />
        <StatCard label="Total Pending" value={inr(d.total_pending)} icon={AlertTriangle} tone="amber" index={2} />
        <StatCard label="Total Overdue" value={inr(d.total_overdue)} icon={AlertTriangle} tone="coral" index={3} />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Students" value={d.total_students ?? 0} icon={Users} tone="blue" />
        <StatCard label="Paid Students" value={d.paid_students ?? 0} tone="green" index={1} />
        <StatCard label="Partially Paid" value={d.partial_students ?? 0} tone="amber" index={2} />
        <StatCard label="Pending / Overdue" value={d.pending_students ?? 0} tone="coral" index={3} />
      </div>

      {/* Global Filters */}
      <div className="card mb-5 grid gap-3 p-4 md:grid-cols-3 xl:grid-cols-6">
        <Field label="Academic Year">
          <Select value={yearId} onChange={setYearId} options={years.data?.data || []} valueKey="academic_year_id" labelKey="name" placeholder="All years" />
        </Field>
        <ClassSectionPicker classId={clsSec.classId} sectionId={clsSec.sectionId} onChange={setClsSec} />
        <Field label="Fee Category">
          <Select value={categoryId} onChange={setCategoryId} options={categories.data?.data || []} valueKey="fee_category_id" labelKey="name" placeholder="All categories" />
        </Field>
        <Field label="Payment Status">
          <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Search Student">
          <input className="input" placeholder="Name or Admission No" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <Field label="Due From">
          <input type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </Field>
        <Field label="Due To">
          <input type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <button
            className="btn-ghost w-full"
            onClick={() => { setClsSec({ classId: '', sectionId: '' }); setYearId(''); setCategoryId(''); setStatusFilter(''); setSearch(''); setFromDate(''); setToDate(''); }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      <Tabs
        tabs={[
          { value: 'students', label: 'Class-Wise Students' },
          { value: 'invoices', label: 'Invoices & Collections' },
          { value: 'payments', label: 'Payment History & Receipts' },
          { value: 'structures', label: isAdmin ? 'Fee Structures (Admin)' : 'Assigned Fee Structures (View Only)' },
          ...(isAdmin ? [{ value: 'concessions', label: 'Concessions (Admin)' }] : []),
        ]}
        value={tab}
        onChange={setTab}
      />

      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err || dashboard.error || students.error}</Alert>

      {/* TAB 1: CLASS-WISE STUDENT FEE DIRECTORY */}
      {tab === 'students' && (
        students.loading ? <Spinner /> : groups.length === 0 ? (
          <div className="card"><EmptyState text="No students match the selected class, section, or filters." /></div>
        ) : (
          <div className="space-y-5">
            {groups.map((grp) => (
              <div key={grp.key} className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/60 px-5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-ink">{grp.label}</span>
                    <Badge tone="coral">{grp.student_count} student{grp.student_count === 1 ? '' : 's'}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-semibold">
                    <span>Assigned: <b className="text-ink">{inr(grp.total_assigned)}</b></span>
                    <span>Paid: <b className="text-emerald-700">{inr(grp.total_paid)}</b></span>
                    <span>Pending: <b className="text-coral">{inr(grp.total_pending)}</b></span>
                  </div>
                </div>
                <DataTable
                  rows={grp.students}
                  rowKey="student_id"
                  columns={[
                    { key: 'admission_number', label: 'Admission No' },
                    { key: 'full_name', label: 'Student Name', render: (r) => <span className="font-semibold">{r.full_name}</span> },
                    { key: 'class', label: 'Class & Section', render: (r) => `${r.class_name} - ${r.section_name}` },
                    { key: 'parent_name', label: 'Parent / Guardian' },
                    { key: 'parent_phone', label: 'Contact' },
                    { key: 'total_assigned', label: 'Assigned Fees', render: (r) => inr(r.total_assigned) },
                    { key: 'total_paid', label: 'Paid', render: (r) => <span className="text-emerald-700 font-semibold">{inr(r.total_paid)}</span> },
                    { key: 'pending_balance', label: 'Pending', render: (r) => <span className={r.pending_balance > 0 ? 'font-bold text-coral' : ''}>{inr(r.pending_balance)}</span> },
                    { key: 'payment_status', label: 'Status', render: (r) => <Badge tone={statusTone(r.payment_status)}>{r.payment_status}</Badge> },
                    {
                      key: 'act',
                      label: 'Actions',
                      render: (r) => (
                        <div className="flex gap-1.5">
                          <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setProfileStudentId(r.student_id)}>
                            <Eye size={13} /> Profile
                          </button>
                          {canOperate && r.total_assigned > 0 && r.invoice_count === 0 && (
                            <button className="btn-primary !px-2.5 !py-1 text-xs" onClick={() => handleGenerateInvoice(r.student_id, r.full_name)}>
                              <FileText size={13} /> Invoice
                            </button>
                          )}
                        </div>
                      ),
                    },
                  ]}
                />
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 2: INVOICES & COLLECTIONS */}
      {tab === 'invoices' && (
        <div className="card">
          <DataTable
            loading={invoices.loading}
            rows={invoices.data?.data}
            rowKey="fee_id"
            empty="No invoices found for the selected filters."
            columns={[
              { key: 'invoice_number', label: 'Invoice No' },
              { key: 'student_name', label: 'Student', render: (r) => <button className="font-semibold text-coral hover:underline" onClick={() => setProfileStudentId(r.student_id)}>{r.student_name}</button> },
              { key: 'cls', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
              { key: 'title', label: 'Description' },
              { key: 'total_amount', label: 'Assigned', render: (r) => inr(r.total_amount) },
              { key: 'adjustment_amount', label: 'Revision', render: (r) => Number(r.adjustment_amount || 0) !== 0 ? <span className={r.adjustment_amount > 0 ? 'font-semibold text-coral' : 'font-semibold text-emerald-700'}>{r.adjustment_amount > 0 ? '+' : ''}{inr(r.adjustment_amount)}</span> : '—' },
              { key: 'paid_amount', label: 'Paid', render: (r) => <span className="font-semibold text-emerald-700">{inr(r.paid_amount)}</span> },
              { key: 'balance_amount', label: 'Balance', render: (r) => <span className={r.balance_amount > 0 ? 'font-bold text-coral' : ''}>{inr(r.balance_amount)}</span> },
              { key: 'due_date', label: 'Due Date', render: (r) => fmtDate(r.due_date) },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.computed_status || r.status)}>{r.computed_status || r.status}</Badge> },
              {
                key: 'collect',
                label: 'Actions',
                render: (r) => (
                  <div className="flex flex-wrap gap-1.5">
                    <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setInspectInv(r)}>
                      <Eye size={13} /> {(r.installments || []).length} Inst.
                    </button>
                    {isAdmin && (
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setAdjustInv(r); setAdjustForm({ delta_amount: '', reason: '' }); }}>
                        <Edit3 size={13} /> Revise
                      </button>
                    )}
                    {canOperate && Number(r.balance_amount) > 0 && (
                      <button
                        className="btn-primary !px-3 !py-1 text-xs"
                        onClick={() => { setPayInv(r); setPayConfirming(false); setPayForm({ amount_paid: r.balance_amount, payment_mode: 'UPI', transaction_ref: '', notes: '' }); }}
                      >
                        <IndianRupee size={13} /> Collect
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* TAB 3: PAYMENT HISTORY & RECEIPTS */}
      {tab === 'payments' && (
        <div className="card">
          <DataTable
            loading={payments.loading}
            rows={payments.data?.data}
            rowKey="payment_id"
            empty="No fee payments recorded yet."
            columns={[
              { key: 'receipt_number', label: 'Receipt No' },
              { key: 'installment_number', label: 'Installment', render: (r) => <Badge tone="gray">#{r.installment_number || 1}</Badge> },
              { key: 'student_name', label: 'Student', render: (r) => <span className="font-semibold">{r.student_name}</span> },
              { key: 'cls', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
              { key: 'invoice_number', label: 'Invoice' },
              { key: 'amount_paid', label: 'Amount Paid', render: (r) => <span className="font-semibold text-emerald-700">{inr(r.amount_paid)}</span> },
              { key: 'bal', label: 'Balance After', render: (r) => inr(r.balance_after) },
              { key: 'payment_mode', label: 'Mode', render: (r) => <Badge tone="blue">{r.payment_mode}</Badge> },
              { key: 'transaction_ref', label: 'Transaction Ref' },
              { key: 'collected_by_name', label: 'Recorded By' },
              { key: 'paid_at', label: 'Date', render: (r) => fmtDate(r.paid_at) },
              {
                key: 'pdf',
                label: 'Receipt',
                render: (r) => r.receipt_id && (
                  <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => downloadPdf(`/fees/receipts/${r.receipt_id}/pdf`, `${r.receipt_number}.pdf`)}>
                    <Download size={13} /> Print PDF
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* TAB 4: CLASS-WISE FEE STRUCTURES (ADMIN WRITE / READ-ONLY FOR ACCOUNTANT, MD, PRINCIPAL) */}
      {tab === 'structures' && (
        <>
          {!isAdmin && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-xs font-semibold text-muted">
              <Lock size={14} className="text-coral" /> Fixed class-wise fee structures are configured exclusively by School Admin. All changes are automatically assigned to students and logged for MD audit.
            </div>
          )}

          {isAdmin && (
            <div className="card mb-5 p-5">
              <h3 className="mb-3 text-sm font-bold text-ink">Create Class-Wise Fee Structure (Auto-Assigns to Class Students)</h3>
              <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-4">
                <Field label="Class *">
                  <Select value={structForm.class_id} onChange={(v) => setStructForm({ ...structForm, class_id: v, section_id: '' })} options={classes.data?.data || []} valueKey="class_id" labelKey="name" />
                </Field>
                <Field label="Section (optional)">
                  <Select value={structForm.section_id} onChange={(v) => setStructForm({ ...structForm, section_id: v })} options={structSections} valueKey="section_id" labelKey={(s) => `Section ${s.name}`} placeholder="All sections in class" disabled={!structForm.class_id} />
                </Field>
                <Field label="Fee Category *">
                  <Select value={structForm.fee_category_id} onChange={(v) => setStructForm({ ...structForm, fee_category_id: v })} options={categories.data?.data || []} valueKey="fee_category_id" labelKey="name" />
                </Field>
                <Field label="Academic Year">
                  <Select value={structForm.academic_year_id} onChange={(v) => setStructForm({ ...structForm, academic_year_id: v })} options={years.data?.data || []} valueKey="academic_year_id" labelKey="name" placeholder="Current year" />
                </Field>
                <Field label="Structure Name *">
                  <input className="input" placeholder="e.g. Class 1 Tuition Fee" value={structForm.name} onChange={(e) => setStructForm({ ...structForm, name: e.target.value })} />
                </Field>
                <Field label="Amount (INR) *">
                  <input type="number" min="0" className="input" placeholder="15000" value={structForm.amount} onChange={(e) => setStructForm({ ...structForm, amount: e.target.value })} />
                </Field>
                <Field label="Payment Frequency">
                  <select className="input" value={structForm.frequency} onChange={(e) => setStructForm({ ...structForm, frequency: e.target.value })}>
                    {FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </Field>
                <Field label="Due Date">
                  <input type="date" className="input" value={structForm.due_date} onChange={(e) => setStructForm({ ...structForm, due_date: e.target.value })} />
                </Field>
                <Field label="Installments">
                  <input type="number" min="1" max="12" className="input" value={structForm.installment_count} onChange={(e) => setStructForm({ ...structForm, installment_count: e.target.value })} />
                </Field>
                <Field label="Audit Reason">
                  <input className="input" placeholder="Annual fee schedule 2026-27" value={structForm.reason} onChange={(e) => setStructForm({ ...structForm, reason: e.target.value })} />
                </Field>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 pb-2 text-xs font-semibold">
                    <input type="checkbox" className="accent-coral" checked={structForm.allow_concession} onChange={(e) => setStructForm({ ...structForm, allow_concession: e.target.checked })} />
                    Allow Concessions
                  </label>
                </div>
                <div className="flex items-end">
                  <button
                    className="btn-primary w-full"
                    disabled={!structForm.class_id || !structForm.fee_category_id || !structForm.name || structForm.amount === ''}
                    onClick={handleCreateStructure}
                  >
                    <Plus size={15} /> Save & Auto-Assign
                  </button>
                </div>
              </div>

              {/* Add Fee Category inline */}
              <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
                <div className="w-64">
                  <Field label="Add New Fee Category">
                    <input className="input" placeholder="e.g. Sports Fee" value={catName} onChange={(e) => setCatName(e.target.value)} />
                  </Field>
                </div>
                <button className="btn-ghost" disabled={!catName.trim()} onClick={handleCreateCategory}>
                  <Plus size={14} /> Add Category
                </button>
              </div>
            </div>
          )}

          <div className="card">
            <DataTable
              loading={structures.loading}
              rows={structures.data?.data}
              rowKey="fee_structure_id"
              empty="No fee structures configured yet."
              columns={[
                { key: 'class_name', label: 'Class', render: (r) => <span className="font-semibold">{r.class_name || 'All Classes'}{r.section_name ? ` (${r.section_name})` : ''}</span> },
                { key: 'category_name', label: 'Category' },
                { key: 'name', label: 'Structure Name' },
                { key: 'amount', label: 'Fixed Amount', render: (r) => <span className="font-bold text-ink">{inr(r.amount)}</span> },
                { key: 'frequency', label: 'Frequency' },
                { key: 'installment_count', label: 'Installments' },
                { key: 'due_date', label: 'Due Date', render: (r) => fmtDate(r.due_date) },
                { key: 'assigned_students', label: 'Assigned Students' },
                { key: 'is_active', label: 'Status', render: (r) => <Badge tone={r.is_active ? 'green' : 'gray'}>{r.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge> },
                ...(isAdmin ? [{
                  key: 'edit',
                  label: '',
                  render: (r) => (
                    <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setEditStruct({ ...r, due_date: r.due_date ? String(r.due_date).slice(0, 10) : '', reason: '' })}>
                      <Edit3 size={13} /> Edit
                    </button>
                  ),
                }] : []),
              ]}
            />
          </div>
        </>
      )}

      {/* TAB 5: ADMIN-ONLY CONCESSIONS */}
      {tab === 'concessions' && isAdmin && (
        <>
          <div className="card mb-4 grid gap-3 p-4 md:grid-cols-6">
            <Field label="Student">
              <Select value={concForm.student_id} onChange={(v) => setConcForm({ ...concForm, student_id: v })} options={students.data?.data || []} valueKey="student_id" labelKey={(s) => `${s.full_name} (${s.class_name})`} />
            </Field>
            <Field label="Type">
              <select className="input" value={concForm.concession_type} onChange={(e) => setConcForm({ ...concForm, concession_type: e.target.value })}>
                {['SCHOLARSHIP', 'SIBLING', 'MERIT', 'STAFF_WARD', 'FINANCIAL_AID'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Discount Type">
              <select className="input" value={concForm.discount_type} onChange={(e) => setConcForm({ ...concForm, discount_type: e.target.value })}>
                <option value="FIXED">FIXED (INR)</option>
                <option value="PERCENTAGE">PERCENTAGE (%)</option>
              </select>
            </Field>
            <Field label="Value">
              <input type="number" className="input" value={concForm.discount_value} onChange={(e) => setConcForm({ ...concForm, discount_value: e.target.value })} />
            </Field>
            <Field label="Reason">
              <input className="input" value={concForm.reason} onChange={(e) => setConcForm({ ...concForm, reason: e.target.value })} />
            </Field>
            <div className="flex items-end">
              <button className="btn-primary w-full" disabled={!concForm.student_id || !concForm.discount_value} onClick={handleCreateConcession}>
                <Plus size={14} /> Approve
              </button>
            </div>
          </div>
          <div className="card">
            <DataTable
              loading={concessions.loading}
              rows={concessions.data?.data}
              rowKey="concession_id"
              columns={[
                { key: 'student_name', label: 'Student' },
                { key: 'class_name', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
                { key: 'concession_type', label: 'Type' },
                { key: 'discount_value', label: 'Discount', render: (r) => r.discount_type === 'PERCENTAGE' ? `${r.discount_value}%` : inr(r.discount_value) },
                { key: 'reason', label: 'Reason' },
                { key: 'approved_by_name', label: 'Approved By' },
              ]}
            />
          </div>
        </>
      )}

      {/* STUDENT FINANCIAL PROFILE MODAL (All 10 Sections) */}
      <Modal open={Boolean(profileStudentId)} title="Student Financial Profile" onClose={() => setProfileStudentId(null)}>
        {profile.loading || !profile.data ? <Spinner /> : (() => {
          const p = profile.data.data;
          const guardian = p.guardians?.[0];
          return (
            <div className="space-y-5 text-sm">
              <div className="grid gap-2 rounded-xl bg-canvas p-4 sm:grid-cols-2">
                <p><b>Student:</b> {p.student.full_name}</p>
                <p><b>Admission No:</b> {p.student.admission_number}</p>
                <p><b>Class & Section:</b> {p.student.class_name} - {p.student.section_name}</p>
                <p><b>Academic Year:</b> {p.student.academic_year_name}</p>
                <p><b>Parent / Guardian:</b> {guardian ? `${guardian.full_name} (${guardian.relationship})` : 'Not Linked'}</p>
                <p><b>Contact:</b> {guardian?.phone || p.student.emergency_contact || '—'}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Assigned</p><p className="font-bold">{inr(p.summary.total_assigned)}</p></div>
                <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Paid</p><p className="font-bold text-emerald-700">{inr(p.summary.total_paid)}</p></div>
                <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Pending</p><p className="font-bold text-coral">{inr(p.summary.pending_balance)}</p></div>
                <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Overdue</p><p className="font-bold text-rose-700">{inr(p.summary.overdue_amount)}</p></div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="font-bold">Assigned Fee Structure & Category Breakdown</h4>
                  {canOperate && p.assignments.length > 0 && (
                    <button className="btn-primary !px-3 !py-1 text-xs" onClick={() => handleGenerateInvoice(p.student.student_id, p.student.full_name)}>
                      <FileText size={13} /> Generate Invoice
                    </button>
                  )}
                </div>
                <DataTable
                  rows={p.assignments}
                  rowKey="assignment_id"
                  empty="No class fee structures assigned yet."
                  columns={[
                    { key: 'academic_year_name', label: 'Year' },
                    { key: 'category_name', label: 'Category' },
                    { key: 'structure_name', label: 'Structure' },
                    { key: 'assigned_amount', label: 'Assigned', render: (r) => inr(r.assigned_amount) },
                    { key: 'concession_amount', label: 'Concession', render: (r) => inr(r.concession_amount) },
                    { key: 'net_amount', label: 'Net Fee', render: (r) => <b>{inr(r.net_amount)}</b> },
                    { key: 'due_date', label: 'Due', render: (r) => fmtDate(r.due_date) },
                  ]}
                />
              </div>

              <div>
                <h4 className="mb-2 font-bold">Invoice History</h4>
                <DataTable
                  rows={p.invoices}
                  rowKey="fee_id"
                  empty="No invoices generated yet."
                  columns={[
                    { key: 'invoice_number', label: 'Invoice' },
                    { key: 'title', label: 'Title' },
                    { key: 'total_amount', label: 'Total', render: (r) => inr(r.total_amount) },
                    { key: 'paid_amount', label: 'Paid', render: (r) => inr(r.paid_amount) },
                    { key: 'balance_amount', label: 'Balance', render: (r) => inr(r.balance_amount) },
                    { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.computed_status || r.status)}>{r.computed_status || r.status}</Badge> },
                    {
                      key: 'pay',
                      label: '',
                      render: (r) => canOperate && Number(r.balance_amount) > 0 && (
                        <button
                          className="btn-primary !px-2.5 !py-1 text-xs"
                          onClick={() => { setPayInv({ ...r, student_name: p.student.full_name }); setPayForm({ amount_paid: r.balance_amount, payment_mode: 'UPI', transaction_ref: '', notes: '' }); }}
                        >
                          Pay
                        </button>
                      ),
                    },
                  ]}
                />
              </div>

              <div>
                <h4 className="mb-2 font-bold">Payment History & Receipts</h4>
                <DataTable
                  rows={p.payments}
                  rowKey="payment_id"
                  empty="No payments recorded yet."
                  columns={[
                    { key: 'receipt_number', label: 'Receipt' },
                    { key: 'amount_paid', label: 'Amount', render: (r) => inr(r.amount_paid) },
                    { key: 'payment_mode', label: 'Mode' },
                    { key: 'transaction_ref', label: 'Txn Ref' },
                    { key: 'paid_at', label: 'Date', render: (r) => fmtDate(r.paid_at) },
                    {
                      key: 'dl',
                      label: '',
                      render: (r) => r.receipt_id && (
                        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => downloadPdf(`/fees/receipts/${r.receipt_id}/pdf`, `${r.receipt_number}.pdf`)}>
                          <Download size={13} /> PDF
                        </button>
                      ),
                    },
                  ]}
                />
              </div>

              {p.concessions.length > 0 && (
                <div>
                  <h4 className="mb-2 font-bold">Approved Concessions</h4>
                  <DataTable
                    rows={p.concessions}
                    rowKey="concession_id"
                    columns={[
                      { key: 'concession_type', label: 'Type' },
                      { key: 'discount_value', label: 'Value', render: (r) => r.discount_type === 'PERCENTAGE' ? `${r.discount_value}%` : inr(r.discount_value) },
                      { key: 'reason', label: 'Reason' },
                      { key: 'approved_by_name', label: 'Approved By' },
                    ]}
                  />
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* COLLECT PAYMENT MODAL (Styled 2-step confirmation with live balance preview) */}
      <Modal open={Boolean(payInv)} title={`Record Fee Payment — ${payInv?.invoice_number || ''}`} onClose={() => { setPayInv(null); setPayConfirming(false); }}>
        {payInv && (() => {
          const nextInst = (payInv.installments?.length || 0) + 1;
          const currentBal = Number(payInv.balance_amount || 0);
          const payingNow = Number(payForm.amount_paid || 0);
          const newBal = Math.max(0, Number((currentBal - payingNow).toFixed(2)));
          const isOver = payingNow > currentBal + 0.001;

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-4 py-3 text-sm">
                <div>
                  <p className="font-bold text-ink">{payInv.student_name}</p>
                  <p className="text-xs text-muted">Installment #{nextInst} • {newBal === 0 && payingNow > 0 ? 'Final Settlement' : 'Partial Payment'}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted">Outstanding Balance</p>
                  <p className="text-base font-extrabold text-coral">{inr(currentBal)}</p>
                </div>
              </div>

              {!payConfirming ? (
                <>
                  <div className="grid gap-3 md:grid-cols-2">
                    <Field label="Amount Received (INR) *">
                      <input type="number" min="1" max={currentBal} className="input" value={payForm.amount_paid} onChange={(e) => setPayForm({ ...payForm, amount_paid: e.target.value })} />
                    </Field>
                    <Field label="Payment Mode *">
                      <select className="input" value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}>
                        {PAYMENT_MODES.map((m) => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}
                      </select>
                    </Field>
                    <Field label="Transaction / Cheque Reference">
                      <input className="input" placeholder="UPI / UTR / Cheque No" value={payForm.transaction_ref} onChange={(e) => setPayForm({ ...payForm, transaction_ref: e.target.value })} />
                    </Field>
                    <Field label="Notes">
                      <input className="input" placeholder="Optional remarks" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
                    </Field>
                  </div>
                  {isOver && <Alert>Amount ({inr(payingNow)}) exceeds outstanding balance ({inr(currentBal)}).</Alert>}
                  {!isOver && payingNow > 0 && (
                    <div className="rounded-xl border border-line bg-white px-4 py-2.5 text-xs">
                      Balance Preview: <b>{inr(currentBal)}</b> − <b className="text-emerald-700">{inr(payingNow)}</b> = <b className={newBal === 0 ? 'text-emerald-700' : 'text-coral'}>{inr(newBal)}</b> ({newBal === 0 ? 'PAID' : 'PARTIAL'})
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button className="btn-ghost" onClick={() => setPayInv(null)}>Cancel</button>
                    <button className="btn-primary" disabled={!payingNow || payingNow <= 0 || isOver} onClick={() => setPayConfirming(true)}>
                      Review & Confirm Payment
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-coral/30 bg-coral-soft/50 p-4 text-sm">
                    <p className="mb-2 font-bold text-ink">Confirm {newBal === 0 ? 'Final' : 'Partial'} Payment #{nextInst}</p>
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      <p>Current Balance: <b>{inr(currentBal)}</b></p>
                      <p>Paying Now: <b className="text-emerald-700">{inr(payingNow)}</b></p>
                      <p>New Remaining Balance: <b className="text-coral">{inr(newBal)}</b></p>
                      <p>Mode: <b>{payForm.payment_mode}</b></p>
                      <p>Reference: <b>{payForm.transaction_ref || 'Auto-generated'}</b></p>
                      <p>New Status: <Badge tone={newBal === 0 ? 'green' : 'amber'}>{newBal === 0 ? 'PAID' : 'PARTIAL'}</Badge></p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button className="btn-ghost" disabled={paySubmitting} onClick={() => setPayConfirming(false)}>Back</button>
                    <button className="btn-primary" disabled={paySubmitting} onClick={handleCollectPayment}>
                      {paySubmitting ? 'Recording...' : 'Confirm & Issue Receipt'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* INVOICE INSTALLMENT & FEE REVISION BREAKDOWN MODAL */}
      <Modal open={Boolean(inspectInv)} title={`Installment & Revision Ledger — ${inspectInv?.invoice_number || ''}`} onClose={() => setInspectInv(null)}>
        {inspectInv && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-xs sm:grid-cols-4">
              <p>Original: <b>{inr(inspectInv.total_amount)}</b></p>
              <p>Revisions: <b>{inr(inspectInv.adjustment_amount)}</b></p>
              <p>Paid: <b className="text-emerald-700">{inr(inspectInv.paid_amount)}</b></p>
              <p>Balance: <b className="text-coral">{inr(inspectInv.balance_amount)}</b></p>
            </div>
            <div>
              <h4 className="mb-2 font-bold">Partial / Installment Payments</h4>
              <DataTable
                rows={inspectInv.installments || []}
                rowKey="payment_id"
                empty="No payments recorded on this invoice yet."
                columns={[
                  { key: 'installment_number', label: '#', render: (r) => <Badge tone="coral">Partial #{r.installment_number}</Badge> },
                  { key: 'receipt_number', label: 'Receipt' },
                  { key: 'balance_before', label: 'Before', render: (r) => inr(r.balance_before) },
                  { key: 'amount_paid', label: 'Paid', render: (r) => <b className="text-emerald-700">{inr(r.amount_paid)}</b> },
                  { key: 'balance_after', label: 'After', render: (r) => inr(r.balance_after) },
                  { key: 'payment_mode', label: 'Mode' },
                  { key: 'paid_at', label: 'Date', render: (r) => fmtDate(r.paid_at) },
                  { key: 'dl', label: '', render: (r) => r.receipt_id && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => downloadPdf(`/fees/receipts/${r.receipt_id}/pdf`, `${r.receipt_number}.pdf`)}><Download size={12} /></button> },
                ]}
              />
            </div>
            <div>
              <h4 className="mb-2 font-bold">Mid-Cycle Fee Revision Adjustments</h4>
              <DataTable
                rows={inspectInv.adjustments || []}
                rowKey="adjustment_id"
                empty="No mid-cycle fee revisions applied to this invoice."
                columns={[
                  { key: 'adjustment_type', label: 'Type', render: (r) => <Badge tone={r.delta_amount > 0 ? 'coral' : 'green'}>{r.adjustment_type}</Badge> },
                  { key: 'delta_amount', label: 'Delta', render: (r) => <b>{r.delta_amount > 0 ? '+' : ''}{inr(r.delta_amount)}</b> },
                  { key: 'previous_net', label: 'Prev Net', render: (r) => inr(r.previous_net) },
                  { key: 'new_net', label: 'New Net', render: (r) => inr(r.new_net) },
                  { key: 'reason', label: 'Reason' },
                  { key: 'created_at', label: 'Date', render: (r) => fmtDate(r.created_at) },
                ]}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* ADMIN MID-CYCLE FEE ADJUSTMENT MODAL */}
      <Modal open={Boolean(adjustInv)} title={`Admin Mid-Cycle Fee Revision — ${adjustInv?.invoice_number || ''}`} onClose={() => setAdjustInv(null)}>
        {adjustInv && (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-muted">
              Student: <b>{adjustInv.student_name}</b> • Paid So Far: <b>{inr(adjustInv.paid_amount)}</b> • Current Balance: <b>{inr(adjustInv.balance_amount)}</b>. Prior receipts remain untouched.
            </p>
            <Field label="Adjustment Delta (positive for increase e.g. 2000, negative for decrease e.g. -1000) *">
              <input type="number" className="input" placeholder="e.g. 2000 or -1500" value={adjustForm.delta_amount} onChange={(e) => setAdjustForm({ ...adjustForm, delta_amount: e.target.value })} />
            </Field>
            <Field label="Reason for Revision (Logged for MD Audit) *">
              <input className="input" placeholder="e.g. Board revised term fee mid-cycle" value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button className="btn-ghost" onClick={() => setAdjustInv(null)}>Cancel</button>
              <button className="btn-primary" disabled={!adjustForm.delta_amount || Number(adjustForm.delta_amount) === 0 || !adjustForm.reason.trim()} onClick={handleAdjustInvoice}>
                Apply Revision & Log Audit
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ADMIN EDIT FEE STRUCTURE MODAL */}
      <Modal open={Boolean(editStruct)} title={`Modify Fee Structure — ${editStruct?.class_name || ''}`} onClose={() => setEditStruct(null)}>
        {editStruct && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Structure Name">
                <input className="input" value={editStruct.name} onChange={(e) => setEditStruct({ ...editStruct, name: e.target.value })} />
              </Field>
              <Field label="Fixed Amount (INR)">
                <input type="number" className="input" value={editStruct.amount} onChange={(e) => setEditStruct({ ...editStruct, amount: e.target.value })} />
              </Field>
              <Field label="Frequency">
                <select className="input" value={editStruct.frequency} onChange={(e) => setEditStruct({ ...editStruct, frequency: e.target.value })}>
                  {FREQUENCIES.map((f) => <option key={f}>{f}</option>)}
                </select>
              </Field>
              <Field label="Due Date">
                <input type="date" className="input" value={editStruct.due_date || ''} onChange={(e) => setEditStruct({ ...editStruct, due_date: e.target.value })} />
              </Field>
              <Field label="Installments">
                <input type="number" min="1" className="input" value={editStruct.installment_count} onChange={(e) => setEditStruct({ ...editStruct, installment_count: e.target.value })} />
              </Field>
              <Field label="Status">
                <select className="input" value={editStruct.is_active ? '1' : '0'} onChange={(e) => setEditStruct({ ...editStruct, is_active: e.target.value === '1' })}>
                  <option value="1">ACTIVE</option>
                  <option value="0">INACTIVE</option>
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input type="checkbox" className="accent-coral" checked={Boolean(editStruct.apply_to_open_invoices)} onChange={(e) => setEditStruct({ ...editStruct, apply_to_open_invoices: e.target.checked })} />
              Apply amount difference as a mid-cycle revision adjustment to open/partial invoices (preserves all prior partial receipts)
            </label>
            <Field label="Reason for Change (Logged for MD Audit) *">
              <input className="input" placeholder="e.g. Board revised annual tuition fee" value={editStruct.reason} onChange={(e) => setEditStruct({ ...editStruct, reason: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2 pt-3">
              <button className="btn-ghost" onClick={() => setEditStruct(null)}>Cancel</button>
              <button className="btn-primary" onClick={handleUpdateStructure}>Save Changes</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
