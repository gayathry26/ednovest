import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Save, Search } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { PageHeader, Tabs, DataTable, Badge, Field, Select, Alert, StatCard, statusTone, fmtDate, EmptyState, Spinner } from '../components/ui.jsx';

const STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'];
const PERIODS = [{ v: 0, l: 'Full Day' }, ...[1, 2, 3, 4, 5, 6, 7, 8].map((p) => ({ v: p, l: `Period ${p}` }))];

/**
 * ONE centralized attendance workspace (Mark / Daily / Class attendance all land here).
 * History and Absentees are separate read-only tabs.
 */
export default function Attendance() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'attendance');
  const [tab, setTab] = useState('workspace');

  return (
    <>
      <PageHeader title="Attendance" subtitle="Centralized attendance workspace, saved history, and absentee report" icon={CalendarCheck} />
      <Tabs
        tabs={[
          { value: 'workspace', label: 'Attendance Workspace' },
          { value: 'history', label: 'Attendance History' },
          { value: 'absentees', label: 'Absentees Report' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'workspace' && <Workspace writable={writable} />}
      {tab === 'history' && <History />}
      {tab === 'absentees' && <Absentees />}
    </>
  );
}

function Workspace({ writable }) {
  const years = useFetch('/academics/years');
  const [yearId, setYearId] = useState('');
  const [sel, setSel] = useState({ classId: '', sectionId: '' });
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [period, setPeriod] = useState(0);
  const [notify, setNotify] = useState(true);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState({ ok: '', err: '' });

  useEffect(() => {
    if (!yearId && years.data?.data?.length) setYearId(String(years.data.data[0].academic_year_id));
  }, [years.data, yearId]);

  useEffect(() => {
    if (!sel.sectionId) { setRows([]); return; }
    setLoading(true);
    setMsg({ ok: '', err: '' });
    api
      .get('/attendance/register', { params: { section_id: sel.sectionId, date, period_index: period } })
      .then((r) => setRows(r.data.data))
      .catch((e) => setMsg({ ok: '', err: apiError(e) }))
      .finally(() => setLoading(false));
  }, [sel.sectionId, date, period]);

  const summary = useMemo(() => {
    const total = rows.length;
    const present = rows.filter((r) => r.status === 'PRESENT').length;
    const absent = rows.filter((r) => r.status === 'ABSENT').length;
    const leave = rows.filter((r) => r.status === 'LEAVE').length;
    return { total, present, absent, leave, pct: total ? ((present / total) * 100).toFixed(1) : '0.0' };
  }, [rows]);

  const update = (id, patch) => setRows((rs) => rs.map((r) => (r.student_id === id ? { ...r, ...patch } : r)));
  const setAll = (status) => setRows((rs) => rs.map((r) => ({ ...r, status })));

  const save = async () => {
    try {
      const { data } = await api.post('/attendance/save', {
        academic_year_id: yearId || undefined,
        section_id: sel.sectionId,
        attendance_date: date,
        period_index: period,
        notify_absent_parents: notify,
        records: rows.map((r) => ({ student_id: r.student_id, status: r.status, remarks: r.remarks })),
      });
      setMsg({ ok: `Attendance saved for ${data.saved_count} students`, err: '' });
      setRows((rs) => rs.map((r) => ({ ...r, is_marked: 1 })));
    } catch (e) {
      setMsg({ ok: '', err: apiError(e) });
    }
  };

  const visible = rows.filter((r) => !search || `${r.full_name} ${r.admission_number} ${r.roll_number}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="card mb-4 grid gap-3 p-4 md:grid-cols-3 xl:grid-cols-6">
        <Field label="Academic year">
          <Select value={yearId} onChange={setYearId} options={years.data?.data || []} valueKey="academic_year_id" labelKey="name" />
        </Field>
        <ClassSectionPicker classId={sel.classId} sectionId={sel.sectionId} onChange={setSel} />
        <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Session / Period">
          <select className="input" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {PERIODS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
          </select>
        </Field>
        <label className="flex items-end gap-2 pb-2 text-sm font-medium">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="accent-coral" /> Notify absent parents
        </label>
      </div>

      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>

      {!sel.sectionId ? (
        <div className="card"><EmptyState text="Select a class and section to load enrolled students." /></div>
      ) : loading ? (
        <Spinner />
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Present" value={summary.present} tone="green" />
            <StatCard label="Absent" value={summary.absent} tone="coral" index={1} />
            <StatCard label="On Leave" value={summary.leave} tone="amber" index={2} />
            <StatCard label="Attendance %" value={`${summary.pct}%`} tone="blue" index={3} />
          </div>
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-3 text-muted" />
                <input className="input !pl-8" placeholder="Search student" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              {writable && (
                <div className="flex gap-2">
                  <button className="btn-ghost" onClick={() => setAll('PRESENT')}>All Present</button>
                  <button className="btn-ghost" onClick={() => setAll('ABSENT')}>All Absent</button>
                  <button className="btn-primary" onClick={save} disabled={rows.length === 0}><Save size={16} /> Save Attendance</button>
                </div>
              )}
            </div>
            <DataTable
              rows={visible}
              rowKey="student_id"
              empty="No active students enrolled in this section."
              columns={[
                { key: 'roll_number', label: 'Roll' },
                { key: 'admission_number', label: 'Admission No' },
                { key: 'full_name', label: 'Student', render: (r) => <span className="font-semibold">{r.full_name}</span> },
                {
                  key: 'status',
                  label: 'Status',
                  render: (r) => writable ? (
                    <div className="flex gap-1">
                      {STATUSES.map((s) => (
                        <button
                          key={s}
                          onClick={() => update(r.student_id, { status: s })}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold ${r.status === s ? 'bg-coral text-white' : 'bg-canvas text-muted'}`}
                        >
                          {s[0]}{s.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                  ) : <Badge tone={statusTone(r.status)}>{r.status}</Badge>,
                },
                {
                  key: 'remarks',
                  label: 'Remarks',
                  render: (r) => writable
                    ? <input className="input !py-1" value={r.remarks || ''} onChange={(e) => update(r.student_id, { remarks: e.target.value })} />
                    : r.remarks || '—',
                },
                { key: 'is_marked', label: 'Saved', render: (r) => (r.is_marked ? <Badge tone="green">Saved</Badge> : <Badge>New</Badge>) },
              ]}
            />
          </div>
        </>
      )}
    </>
  );
}

function History() {
  const { data, loading, error } = useFetch('/attendance/history');
  return (
    <div className="card">
      <Alert>{error}</Alert>
      <DataTable loading={loading} rows={data?.data} columns={[
        { key: 'attendance_date', label: 'Date', render: (r) => fmtDate(r.attendance_date) },
        { key: 'class_name', label: 'Class / Section', render: (r) => `${r.class_name} - ${r.section_name}` },
        { key: 'total_marked', label: 'Marked' },
        { key: 'present_count', label: 'Present' },
        { key: 'absent_count', label: 'Absent' },
        { key: 'leave_late_count', label: 'Leave / Late' },
        { key: 'pct', label: '%', render: (r) => `${((r.present_count / r.total_marked) * 100).toFixed(1)}%` },
      ]} />
    </div>
  );
}

function Absentees() {
  const [date, setDate] = useState('');
  const { data, loading, error } = useFetch('/attendance/absentees', { date: date || undefined });
  return (
    <>
      <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4">
        <Field label="Filter by date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <div className="card">
        <Alert>{error}</Alert>
        <DataTable loading={loading} rows={data?.data} rowKey="attendance_id" columns={[
          { key: 'attendance_date', label: 'Date', render: (r) => fmtDate(r.attendance_date) },
          { key: 'admission_number', label: 'Admission No' },
          { key: 'student_name', label: 'Student' },
          { key: 'class_name', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
          { key: 'remarks', label: 'Remarks' },
        ]} />
      </div>
    </>
  );
}
