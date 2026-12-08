import { useState } from 'react';
import { User } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useFetch } from '../hooks/useFetch.js';
import { Alert, Badge, DataTable, PageHeader, Spinner, StatCard, Tabs, statusTone, fmtDate } from '../components/ui.jsx';

export default function StudentPortal() {
  const { data, loading, error, reload } = useFetch('/student/overview');
  const [tab, setTab] = useState('overview');
  const [msg, setMsg] = useState({ ok: '', err: '' });

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const d = data.data;
  const present = d.attendance.filter((a) => a.status === 'PRESENT').length;
  const pct = d.attendance.length ? ((present / d.attendance.length) * 100).toFixed(1) : '0.0';

  const submit = async (hw) => {
    const text = window.prompt(`Submission for "${hw.title}"`);
    if (!text) return;
    try { await api.post('/student/homework/submit', { homework_id: hw.homework_id, submission_text: text }); setMsg({ ok: 'Homework submitted', err: '' }); reload(); }
    catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <PageHeader title={`Hello, ${d.profile.first_name}`} subtitle={`${d.profile.class_name} - ${d.profile.section_name} • ${d.profile.academic_year_name}`} icon={User} />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <StatCard label="Attendance" value={`${pct}%`} tone="green" />
        <StatCard label="Homework" value={d.homework.length} tone="blue" index={1} />
        <StatCard label="Report Cards" value={d.report_cards.length} index={2} />
      </div>
      <Tabs tabs={[{ value: 'overview', label: 'Timetable' }, { value: 'homework', label: 'Homework' }, { value: 'attendance', label: 'Attendance' }, { value: 'results', label: 'Results' }, { value: 'news', label: 'Announcements' }]} value={tab} onChange={setTab} />
      <Alert kind="success">{msg.ok}</Alert><Alert>{msg.err}</Alert>

      {tab === 'overview' && <div className="card"><DataTable rows={d.timetable} rowKey="period_id" columns={[
        { key: 'day_of_week', label: 'Day' }, { key: 'period_index', label: 'Period' }, { key: 'subject_name', label: 'Subject' }, { key: 'faculty_name', label: 'Teacher' },
        { key: 'start_time', label: 'Time', render: (r) => `${r.start_time}–${r.end_time}` },
      ]} /></div>}
      {tab === 'homework' && <div className="card"><DataTable rows={d.homework} rowKey="homework_id" columns={[
        { key: 'title', label: 'Title' }, { key: 'subject_name', label: 'Subject' }, { key: 'due_date', label: 'Due', render: (r) => fmtDate(r.due_date) },
        { key: 'submission_status', label: 'Status', render: (r) => <Badge tone={statusTone(r.submission_status || 'PENDING')}>{r.submission_status || 'PENDING'}</Badge> },
        { key: 'a', label: '', render: (r) => <button className="btn-ghost !px-2 !py-1" onClick={() => submit(r)}>Submit</button> },
      ]} /></div>}
      {tab === 'attendance' && <div className="card"><DataTable rows={d.attendance} rowKey="attendance_id" columns={[
        { key: 'attendance_date', label: 'Date', render: (r) => fmtDate(r.attendance_date) },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
      ]} /></div>}
      {tab === 'results' && <div className="card"><DataTable rows={d.report_cards} rowKey="report_card_id" empty="No published report cards" columns={[
        { key: 'exam_name', label: 'Exam' }, { key: 'percentage', label: '%', render: (r) => `${r.percentage}%` }, { key: 'overall_grade', label: 'Grade' }, { key: 'result_status', label: 'Result' },
      ]} /></div>}
      {tab === 'news' && <div className="card"><DataTable rows={d.announcements} rowKey="announcement_id" columns={[
        { key: 'title', label: 'Title' }, { key: 'content', label: 'Details' }, { key: 'published_at', label: 'Date', render: (r) => fmtDate(r.published_at) },
      ]} /></div>}
    </>
  );
}
