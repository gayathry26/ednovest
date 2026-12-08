import { useEffect, useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { Alert, DataTable, Field, Modal, PageHeader, Select, Badge, statusTone, fmtDate } from '../components/ui.jsx';

export default function Homework() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'homework');
  const { data, loading, reload } = useFetch('/homework');
  const [msg, setMsg] = useState({ ok: '', err: '' });

  const [sel, setSel] = useState({ classId: '', sectionId: '' });
  const [subjects, setSubjects] = useState([]);
  const [form, setForm] = useState({ title: '', description: '', due_date: '', subject_id: '', max_marks: 20 });
  useEffect(() => {
    if (sel.classId) api.get('/academics/subjects', { params: { class_id: sel.classId } }).then((r) => setSubjects(r.data.data));
  }, [sel.classId]);

  const [subsFor, setSubsFor] = useState(null);
  const subs = useFetch(subsFor ? `/homework/${subsFor.homework_id}/submissions` : null);

  const create = async () => {
    try {
      const { data: res } = await api.post('/homework', { ...form, section_id: sel.sectionId });
      setMsg({ ok: `Homework assigned (homework_id ${res.homework_id})`, err: '' });
      setForm({ title: '', description: '', due_date: '', subject_id: '', max_marks: 20 });
      reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  const grade = async (a) => {
    const marks = window.prompt(`Marks for ${a.student_name}`, a.marks_obtained ?? '');
    if (marks === null) return;
    try {
      await api.put(`/assignments/${a.assignment_id}/grade`, { marks_obtained: Number(marks) });
      subs.reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <PageHeader title="Homework & Assignments" subtitle="Assign work by section and review submissions" icon={BookOpen} />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>

      {writable && (
        <div className="card mb-4 grid gap-3 p-4 md:grid-cols-3">
          <ClassSectionPicker classId={sel.classId} sectionId={sel.sectionId} onChange={setSel} />
          <Field label="Subject"><Select value={form.subject_id} onChange={(v) => setForm({ ...form, subject_id: v })} options={subjects} valueKey="subject_id" labelKey="name" /></Field>
          <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Due date"><input type="date" className="input" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
          <Field label="Max marks"><input type="number" className="input" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} /></Field>
          <div className="md:col-span-2"><Field label="Description"><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
          <div className="flex items-end"><button className="btn-primary w-full" disabled={!sel.sectionId || !form.subject_id} onClick={create}><Plus size={16} /> Assign</button></div>
        </div>
      )}

      <div className="card">
        <DataTable loading={loading} rows={data?.data} rowKey="homework_id" columns={[
          { key: 'title', label: 'Title', render: (r) => <span className="font-semibold">{r.title}</span> },
          { key: 'class_name', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
          { key: 'subject_name', label: 'Subject' },
          { key: 'faculty_name', label: 'Faculty' },
          { key: 'due_date', label: 'Due', render: (r) => fmtDate(r.due_date) },
          { key: 'submission_count', label: 'Submissions' },
          { key: 'x', label: '', render: (r) => <button className="btn-ghost !px-2 !py-1" onClick={() => setSubsFor(r)}>View</button> },
        ]} />
      </div>

      <Modal open={Boolean(subsFor)} title={`Submissions — ${subsFor?.title || ''}`} onClose={() => setSubsFor(null)}>
        <DataTable loading={subs.loading} rows={subs.data?.data} rowKey="assignment_id" empty="No submissions yet" columns={[
          { key: 'student_name', label: 'Student' },
          { key: 'submission_text', label: 'Submission' },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          { key: 'marks_obtained', label: 'Marks' },
          { key: 'g', label: '', render: (r) => writable && <button className="btn-ghost !px-2 !py-1" onClick={() => grade(r)}>Grade</button> },
        ]} />
      </Modal>
    </>
  );
}
