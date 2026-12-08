import { useEffect, useState } from 'react';
import { ClipboardList, Plus, Save } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { Alert, Badge, DataTable, Field, PageHeader, Select, Tabs, statusTone, fmtDate, EmptyState, Spinner } from '../components/ui.jsx';

export default function Examinations() {
  const { user } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role_code);
  const [tab, setTab] = useState('marks');
  return (
    <>
      <PageHeader title="Examinations & Marks" subtitle="Exam schedules and subject-wise marks entry" icon={ClipboardList} />
      <Tabs tabs={[{ value: 'marks', label: 'Marks Entry' }, { value: 'exams', label: 'Examinations' }]} value={tab} onChange={setTab} />
      {tab === 'marks' ? <MarksEntry writable={canWrite(user.role_code, 'marks')} /> : <Exams isAdmin={isAdmin} />}
    </>
  );
}

function Exams({ isAdmin }) {
  const exams = useFetch('/examinations');
  const [msg, setMsg] = useState({ ok: '', err: '' });
  const [form, setForm] = useState({ name: '', term: 'TERM 1', start_date: '', end_date: '' });
  const [selExam, setSelExam] = useState('');
  const schedule = useFetch(selExam ? `/examinations/${selExam}/subjects` : null);
  const subjects = useFetch('/academics/subjects');
  const [sform, setSform] = useState({ subject_id: '', exam_date: '', max_marks: 100, pass_marks: 33 });

  const create = async () => {
    try {
      const { data } = await api.post('/examinations', form);
      setMsg({ ok: `Examination created (examination_id ${data.examination_id})`, err: '' });
      exams.reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };
  const addSubject = async () => {
    try {
      await api.post(`/examinations/${selExam}/subjects`, sform);
      schedule.reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>
      {isAdmin && (
        <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
          <Field label="Exam name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Term"><input className="input" value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })} /></Field>
          <Field label="Start"><input type="date" className="input" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></Field>
          <Field label="End"><input type="date" className="input" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></Field>
          <div className="flex items-end"><button className="btn-primary w-full" onClick={create}><Plus size={16} /> Create</button></div>
        </div>
      )}
      <div className="card mb-4">
        <DataTable loading={exams.loading} rows={exams.data?.data} rowKey="examination_id" columns={[
          { key: 'examination_id', label: 'ID' },
          { key: 'name', label: 'Exam', render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: 'term', label: 'Term' },
          { key: 'academic_year_name', label: 'Year' },
          { key: 'start_date', label: 'Dates', render: (r) => `${fmtDate(r.start_date)} → ${fmtDate(r.end_date)}` },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          { key: 'marks_count', label: 'Marks' },
          { key: 's', label: '', render: (r) => <button className="btn-ghost !px-2 !py-1" onClick={() => setSelExam(r.examination_id)}>Schedule</button> },
        ]} />
      </div>
      {selExam && (
        <div className="card">
          <div className="border-b border-line px-5 py-4 font-bold">Exam schedule (examination_id {selExam})</div>
          {isAdmin && (
            <div className="grid gap-3 border-b border-line p-4 md:grid-cols-5">
              <Field label="Subject"><Select value={sform.subject_id} onChange={(v) => setSform({ ...sform, subject_id: v })} options={subjects.data?.data || []} valueKey="subject_id" labelKey="name" /></Field>
              <Field label="Date"><input type="date" className="input" value={sform.exam_date} onChange={(e) => setSform({ ...sform, exam_date: e.target.value })} /></Field>
              <Field label="Max"><input type="number" className="input" value={sform.max_marks} onChange={(e) => setSform({ ...sform, max_marks: e.target.value })} /></Field>
              <Field label="Pass"><input type="number" className="input" value={sform.pass_marks} onChange={(e) => setSform({ ...sform, pass_marks: e.target.value })} /></Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={addSubject}>Add</button></div>
            </div>
          )}
          <DataTable loading={schedule.loading} rows={schedule.data?.data} rowKey="exam_subject_id" columns={[
            { key: 'subject_name', label: 'Subject' },
            { key: 'exam_date', label: 'Date', render: (r) => fmtDate(r.exam_date) },
            { key: 'max_marks', label: 'Max' },
            { key: 'pass_marks', label: 'Pass' },
          ]} />
        </div>
      )}
    </>
  );
}

function MarksEntry({ writable }) {
  const exams = useFetch('/examinations');
  const [examId, setExamId] = useState('');
  const [sel, setSel] = useState({ classId: '', sectionId: '' });
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ ok: '', err: '' });

  useEffect(() => {
    if (sel.classId) api.get('/academics/subjects', { params: { class_id: sel.classId } }).then((r) => setSubjects(r.data.data));
  }, [sel.classId]);

  useEffect(() => {
    if (!examId || !sel.sectionId || !subjectId) { setRows([]); return; }
    setLoading(true);
    api.get('/marks', { params: { examination_id: examId, section_id: sel.sectionId, subject_id: subjectId } })
      .then((r) => setRows(r.data.data))
      .catch((e) => setMsg({ ok: '', err: apiError(e) }))
      .finally(() => setLoading(false));
  }, [examId, sel.sectionId, subjectId]);

  const upd = (id, patch) => setRows((rs) => rs.map((r) => (r.student_id === id ? { ...r, ...patch } : r)));

  const save = async () => {
    try {
      const { data } = await api.post('/marks', {
        examination_id: examId,
        section_id: sel.sectionId,
        subject_id: subjectId,
        entries: rows.map((r) => ({
          student_id: r.student_id,
          marks_obtained: r.marks_obtained === '' || r.marks_obtained == null ? 0 : Number(r.marks_obtained),
          max_marks: r.max_marks,
          pass_marks: r.pass_marks,
          attendance_status: r.attendance_status,
          remarks: r.remarks,
        })),
      });
      setMsg({ ok: `Marks saved for ${data.saved_count} students`, err: '' });
      const r = await api.get('/marks', { params: { examination_id: examId, section_id: sel.sectionId, subject_id: subjectId } });
      setRows(r.data.data);
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4">
        <Field label="Examination"><Select value={examId} onChange={setExamId} options={exams.data?.data || []} valueKey="examination_id" labelKey="name" /></Field>
        <ClassSectionPicker classId={sel.classId} sectionId={sel.sectionId} onChange={setSel} />
        <Field label="Subject"><Select value={subjectId} onChange={setSubjectId} options={subjects} valueKey="subject_id" labelKey="name" /></Field>
      </div>
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>
      {!(examId && sel.sectionId && subjectId) ? (
        <div className="card"><EmptyState text="Select examination, class, section, and subject." /></div>
      ) : loading ? <Spinner /> : (
        <div className="card">
          {writable && <div className="flex justify-end border-b border-line p-4"><button className="btn-primary" onClick={save}><Save size={16} /> Save Marks</button></div>}
          <DataTable rows={rows} rowKey="student_id" empty="No students enrolled" columns={[
            { key: 'roll_number', label: 'Roll' },
            { key: 'student_name', label: 'Student', render: (r) => <span className="font-semibold">{r.student_name}</span> },
            { key: 'attendance_status', label: 'Attendance', render: (r) => writable ? (
              <select className="input !py-1" value={r.attendance_status} onChange={(e) => upd(r.student_id, { attendance_status: e.target.value })}>
                <option>PRESENT</option><option>ABSENT</option>
              </select>
            ) : r.attendance_status },
            { key: 'marks_obtained', label: 'Marks', render: (r) => writable
              ? <input type="number" className="input !w-24 !py-1" value={r.marks_obtained ?? ''} max={r.max_marks} min={0} onChange={(e) => upd(r.student_id, { marks_obtained: e.target.value })} />
              : r.marks_obtained ?? '—' },
            { key: 'max_marks', label: 'Max' },
            { key: 'percentage', label: '%', render: (r) => (r.percentage != null ? `${r.percentage}%` : '—') },
            { key: 'grade', label: 'Grade', render: (r) => r.grade ? <Badge tone={r.is_passed ? 'green' : 'red'}>{r.grade}</Badge> : '—' },
            { key: 'workflow_status', label: 'Status', render: (r) => <Badge tone={statusTone(r.workflow_status)}>{r.workflow_status}</Badge> },
          ]} />
        </div>
      )}
    </>
  );
}
