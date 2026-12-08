import { useEffect, useState } from 'react';
import { Baby, CalendarCheck, CalendarClock, BookOpen, FileBadge, Wallet, Bus, Megaphone, UserRound, Download, IndianRupee } from 'lucide-react';
import api, { apiError, downloadPdf } from '../api.js';
import { useFetch } from '../hooks/useFetch.js';
import { Alert, Badge, DataTable, EmptyState, Field, Modal, PageHeader, Spinner, StatCard, Tabs, statusTone, inr, fmtDate } from '../components/ui.jsx';

const TABS = [
  { value: 'overview', label: 'Overview' }, { value: 'attendance', label: 'Attendance' }, { value: 'timetable', label: 'Timetable' },
  { value: 'homework', label: 'Homework' }, { value: 'academics', label: 'Exams & Results' }, { value: 'fees', label: 'Fees' },
  { value: 'transport', label: 'Transport' }, { value: 'campus', label: 'Campus & Requests' }, { value: 'profile', label: 'Profile' },
];

export default function ParentPortal() {
  const children = useFetch('/parent/children');
  const [childId, setChildId] = useState('');
  const [tab, setTab] = useState('overview');
  const list = children.data?.data || [];

  useEffect(() => {
    if (!childId && list.length) setChildId(String(list[0].student_id));
  }, [list, childId]);

  if (children.loading) return <Spinner />;
  if (list.length === 0) {
    return (
      <>
        <PageHeader title="Parent Portal" icon={Baby} />
        <div className="card"><EmptyState text="No children are linked to your account yet. Please contact the school office." /></div>
      </>
    );
  }

  const child = list.find((c) => String(c.student_id) === childId) || list[0];
  const q = { student_id: child.student_id };

  return (
    <>
      <PageHeader title="Parent Portal" subtitle="Information for your registered children only" icon={Baby} />
      <div className="mb-4 flex flex-wrap gap-2">
        {list.map((c) => (
          <button key={c.student_id} onClick={() => setChildId(String(c.student_id))}
            className={`rounded-2xl border px-4 py-2 text-left text-sm ${String(c.student_id) === childId ? 'border-coral bg-coral-soft' : 'border-line bg-white'}`}>
            <p className="font-bold">{c.full_name}</p>
            <p className="text-xs text-muted">{c.class_name} - {c.section_name} • {c.relationship}</p>
          </button>
        ))}
      </div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'overview' && <Overview child={child} />}
      {tab === 'attendance' && <Attendance q={q} />}
      {tab === 'timetable' && <Timetable q={q} />}
      {tab === 'homework' && <Homework q={q} />}
      {tab === 'academics' && <Academics q={q} />}
      {tab === 'fees' && <Fees q={q} />}
      {tab === 'transport' && <TransportTab q={q} />}
      {tab === 'campus' && <Campus childId={child.student_id} />}
      {tab === 'profile' && <Profile />}
    </>
  );
}

function Overview({ child }) {
  const att = useFetch('/parent/attendance', { student_id: child.student_id });
  const fees = useFetch('/parent/fees', { student_id: child.student_id });
  const pending = (fees.data?.invoices || []).reduce((a, i) => a + Number(i.balance_amount), 0);
  return (
    <>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Attendance" value={att.data ? `${att.data.summary.percentage}%` : '…'} icon={CalendarCheck} tone="green" />
        <StatCard label="Pending Fees" value={inr(pending)} icon={Wallet} tone="amber" index={1} />
        <StatCard label="Class" value={`${child.class_name}-${child.section_name}`} icon={Baby} index={2} />
        <StatCard label="Roll No" value={child.roll_number || '—'} icon={UserRound} tone="blue" index={3} />
      </div>
      <div className="card grid gap-2 p-5 text-sm md:grid-cols-2">
        <p><b>Admission No:</b> {child.admission_number}</p>
        <p><b>Class teacher:</b> {child.class_teacher_name || '—'}</p>
        <p><b>Academic year:</b> {child.academic_year_name}</p>
        <p><b>DOB:</b> {fmtDate(child.date_of_birth)}</p>
        <p><b>House:</b> {child.house}</p>
        <p><b>Blood group:</b> {child.blood_group}</p>
      </div>
    </>
  );
}

function Attendance({ q }) {
  const { data, loading } = useFetch('/parent/attendance', q);
  if (loading) return <Spinner />;
  const s = data.summary;
  return (
    <>
      <div className="mb-4 grid gap-4 sm:grid-cols-4">
        <StatCard label="Days recorded" value={s.total} /><StatCard label="Present" value={s.present} tone="green" index={1} />
        <StatCard label="Absent" value={s.absent} tone="coral" index={2} /><StatCard label="Percentage" value={`${s.percentage}%`} tone="blue" index={3} />
      </div>
      <div className="card"><DataTable rows={data.data} rowKey="attendance_id" columns={[
        { key: 'attendance_date', label: 'Date', render: (r) => fmtDate(r.attendance_date) },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }, { key: 'remarks', label: 'Remarks' },
      ]} /></div>
    </>
  );
}

function Timetable({ q }) {
  const { data, loading } = useFetch('/parent/timetable', q);
  return <div className="card"><DataTable loading={loading} rows={data?.data} rowKey="period_id" columns={[
    { key: 'day_of_week', label: 'Day' }, { key: 'period_index', label: 'Period' }, { key: 'subject_name', label: 'Subject' },
    { key: 'faculty_name', label: 'Teacher' }, { key: 'start_time', label: 'Time', render: (r) => `${r.start_time}–${r.end_time}` },
  ]} /></div>;
}

function Homework({ q }) {
  const { data, loading } = useFetch('/parent/homework', q);
  return <div className="card"><DataTable loading={loading} rows={data?.data} rowKey="homework_id" columns={[
    { key: 'title', label: 'Title', render: (r) => <span className="font-semibold">{r.title}</span> }, { key: 'subject_name', label: 'Subject' },
    { key: 'due_date', label: 'Due', render: (r) => fmtDate(r.due_date) },
    { key: 'submission_status', label: 'Submission', render: (r) => <Badge tone={statusTone(r.submission_status || 'PENDING')}>{r.submission_status || 'PENDING'}</Badge> },
  ]} /></div>;
}

function Academics({ q }) {
  const { data, loading } = useFetch('/parent/academics', q);
  if (loading) return <Spinner />;
  return (
    <>
      <p className="mb-2 font-bold">Examination schedule</p>
      <div className="card mb-4"><DataTable rows={data.exams.filter((e) => e.subject_name)} columns={[
        { key: 'name', label: 'Exam' }, { key: 'subject_name', label: 'Subject' }, { key: 'exam_date', label: 'Date', render: (r) => fmtDate(r.exam_date) }, { key: 'max_marks', label: 'Max' },
      ]} /></div>
      <p className="mb-2 font-bold">Results</p>
      <div className="card mb-4"><DataTable rows={data.marks} rowKey="marks_id" columns={[
        { key: 'exam_name', label: 'Exam' }, { key: 'subject_name', label: 'Subject' },
        { key: 'marks_obtained', label: 'Marks', render: (r) => `${r.marks_obtained ?? '—'} / ${r.max_marks}` }, { key: 'grade', label: 'Grade' },
      ]} /></div>
      <p className="mb-2 font-bold">Published report cards</p>
      <div className="card"><DataTable rows={data.report_cards} rowKey="report_card_id" empty="No published report cards yet" columns={[
        { key: 'exam_name', label: 'Exam' }, { key: 'percentage', label: '%', render: (r) => `${r.percentage}%` }, { key: 'overall_grade', label: 'Grade' },
        { key: 'result_status', label: 'Result', render: (r) => <Badge tone={statusTone(r.result_status)}>{r.result_status}</Badge> },
        { key: 'd', label: '', render: (r) => <button className="btn-ghost !px-2 !py-1" onClick={() => downloadPdf(`/parent/report-cards/${r.report_card_id}/pdf`, `ReportCard_${r.report_card_id}.pdf`)}><Download size={14} /> PDF</button> },
      ]} /></div>
    </>
  );
}

function Fees({ q }) {
  const { data, loading, reload } = useFetch('/parent/fees', q);
  const [pay, setPay] = useState(null);
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState({ ok: '', err: '' });
  const doPay = async () => {
    try {
      const { data: res } = await api.post('/parent/fees/pay', { fee_id: pay.fee_id, amount_paid: amount, student_id: q.student_id });
      setMsg({ ok: `Payment successful — receipt ${res.data.receipt_number}`, err: '' });
      setPay(null);
      reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };
  return (
    <>
      <Alert kind="success">{msg.ok}</Alert><Alert>{msg.err}</Alert>
      <div className="card mb-4"><DataTable loading={loading} rows={data?.invoices} rowKey="fee_id" columns={[
        { key: 'invoice_number', label: 'Invoice' }, { key: 'title', label: 'Fee' }, { key: 'total_amount', label: 'Total', render: (r) => inr(r.total_amount) },
        { key: 'balance_amount', label: 'Balance', render: (r) => inr(r.balance_amount) }, { key: 'due_date', label: 'Due', render: (r) => fmtDate(r.due_date) },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { key: 'p', label: '', render: (r) => r.balance_amount > 0 && <button className="btn-primary !px-3 !py-1" onClick={() => { setPay(r); setAmount(r.balance_amount); }}><IndianRupee size={14} /> Pay</button> },
      ]} /></div>
      <p className="mb-2 font-bold">Payment history & receipts</p>
      <div className="card"><DataTable rows={data?.payments} rowKey="payment_id" empty="No payments yet" columns={[
        { key: 'receipt_number', label: 'Receipt' }, { key: 'fee_title', label: 'Fee' }, { key: 'amount_paid', label: 'Amount', render: (r) => inr(r.amount_paid) },
        { key: 'paid_at', label: 'Date', render: (r) => fmtDate(r.paid_at) },
        { key: 'd', label: '', render: (r) => r.receipt_id && <button className="btn-ghost !px-2 !py-1" onClick={() => downloadPdf(`/parent/receipts/${r.receipt_id}/pdf`, `${r.receipt_number}.pdf`)}><Download size={14} /></button> },
      ]} /></div>
      <Modal open={Boolean(pay)} title={`Pay ${pay?.title || ''}`} onClose={() => setPay(null)}>
        <Field label="Amount"><input type="number" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setPay(null)}>Cancel</button><button className="btn-primary" onClick={doPay}>Pay now</button></div>
      </Modal>
    </>
  );
}

function TransportTab({ q }) {
  const { data, loading } = useFetch('/parent/transport', q);
  if (loading) return <Spinner />;
  const t = data.data;
  if (!t) return <div className="card"><EmptyState text="No transport is assigned to this child." /></div>;
  return (
    <div className="card grid gap-2 p-5 text-sm md:grid-cols-2">
      <p><b>Route:</b> {t.route_name}</p><p><b>Stop:</b> {t.stop_name || '—'}</p>
      <p><b>Pickup:</b> {t.pickup_time || '—'}</p><p><b>Drop:</b> {t.drop_time || '—'}</p>
      <p><b>Vehicle:</b> {t.vehicle_number || '—'} ({t.vehicle_model})</p><p><b>Driver:</b> {t.driver_name || '—'} {t.driver_phone}</p>
      <p><b>Live bus tracking:</b> {data.gps_enabled ? 'Enabled' : 'Not enabled for this school'}</p>
    </div>
  );
}

function Campus({ childId }) {
  const { data, loading, reload } = useFetch('/parent/campus');
  const [leave, setLeave] = useState({ start_date: '', end_date: '', reason: '' });
  const [gr, setGr] = useState({ subject: '', description: '' });
  const [msg, setMsg] = useState({ ok: '', err: '' });
  const send = async (url, body, label, resetFn) => {
    try { await api.post(url, body); setMsg({ ok: `${label} submitted`, err: '' }); resetFn(); reload(); }
    catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };
  if (loading) return <Spinner />;
  return (
    <>
      <Alert kind="success">{msg.ok}</Alert><Alert>{msg.err}</Alert>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <p className="mb-3 font-bold">Apply for leave</p>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="From"><input type="date" className="input" value={leave.start_date} onChange={(e) => setLeave({ ...leave, start_date: e.target.value })} /></Field>
              <Field label="To"><input type="date" className="input" value={leave.end_date} onChange={(e) => setLeave({ ...leave, end_date: e.target.value })} /></Field>
            </div>
            <Field label="Reason"><input className="input" value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></Field>
            <button className="btn-primary" disabled={!leave.start_date || !leave.end_date || !leave.reason}
              onClick={() => send('/parent/leaves', { ...leave, student_id: childId }, 'Leave request', () => setLeave({ start_date: '', end_date: '', reason: '' }))}>Submit leave</button>
          </div>
        </div>
        <div className="card p-4">
          <p className="mb-3 font-bold">Raise a grievance / request</p>
          <div className="grid gap-3">
            <Field label="Subject"><input className="input" value={gr.subject} onChange={(e) => setGr({ ...gr, subject: e.target.value })} /></Field>
            <Field label="Description"><input className="input" value={gr.description} onChange={(e) => setGr({ ...gr, description: e.target.value })} /></Field>
            <button className="btn-primary" disabled={!gr.subject || !gr.description}
              onClick={() => send('/parent/grievances', { ...gr, student_id: childId }, 'Grievance', () => setGr({ subject: '', description: '' }))}>Submit</button>
          </div>
        </div>
      </div>
      <p className="mb-2 font-bold">My leave requests</p>
      <div className="card mb-4"><DataTable rows={data.leaves} rowKey="leave_id" empty="None" columns={[
        { key: 'student_name', label: 'Child' }, { key: 'start_date', label: 'From', render: (r) => fmtDate(r.start_date) }, { key: 'end_date', label: 'To', render: (r) => fmtDate(r.end_date) },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
      ]} /></div>
      <p className="mb-2 font-bold">My grievances</p>
      <div className="card mb-4"><DataTable rows={data.grievances} rowKey="grievance_id" empty="None" columns={[
        { key: 'ticket_no', label: 'Ticket' }, { key: 'subject', label: 'Subject' }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
      ]} /></div>
      <p className="mb-2 font-bold"><Megaphone size={14} className="inline" /> Announcements & circulars</p>
      <div className="card"><DataTable rows={[...data.announcements.map((a) => ({ ...a, k: `a${a.announcement_id}`, when: a.published_at })), ...data.circulars.map((c) => ({ ...c, k: `c${c.circular_id}`, when: c.event_date || c.published_at }))]} rowKey="k" columns={[
        { key: 'title', label: 'Title' }, { key: 'when', label: 'Date', render: (r) => fmtDate(r.when) },
      ]} /></div>
    </>
  );
}

function Profile() {
  const { data, loading, reload } = useFetch('/parent/profile');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  if (loading) return <Spinner />;
  const g = data.data || {};
  const save = async () => {
    try { await api.put('/parent/profile', { phone }); setMsg('Profile updated'); reload(); } catch (e) { setMsg(apiError(e)); }
  };
  return (
    <div className="card max-w-lg p-5 text-sm">
      <Alert kind="success">{msg}</Alert>
      <p><b>Name:</b> {g.first_name} {g.last_name}</p><p><b>Email:</b> {g.email}</p>
      <p className="mb-3"><b>Phone:</b> {g.phone || '—'}</p>
      <Field label="Update phone"><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <button className="btn-primary mt-3" disabled={!phone} onClick={save}>Save</button>
    </div>
  );
}
