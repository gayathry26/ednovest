import { useEffect, useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { Alert, EmptyState, Field, PageHeader, Select, Spinner } from '../components/ui.jsx';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const PERIODS = [1, 2, 3, 4, 5, 6];

export default function Timetable() {
  const { user } = useAuth();
  const isFaculty = user.role_code === 'FACULTY';
  const writable = canWrite(user.role_code, 'timetable');
  const [sel, setSel] = useState({ classId: '', sectionId: '' });
  const [msg, setMsg] = useState({ ok: '', err: '' });

  // Faculty always see their own personal schedule (backend forces faculty_id scope)
  const url = isFaculty || sel.sectionId ? '/timetables/periods' : null;
  const { data, loading, reload } = useFetch(url, isFaculty ? {} : { section_id: sel.sectionId });

  const [form, setForm] = useState({ day_of_week: 'MONDAY', period_index: 1, subject_id: '', faculty_id: '', start_time: '08:30', end_time: '09:15' });
  const [subjects, setSubjects] = useState([]);
  const faculty = useFetch(writable ? '/faculty' : null);
  useEffect(() => {
    if (writable) api.get('/academics/subjects', { params: { class_id: sel.classId || undefined } }).then((r) => setSubjects(r.data.data));
  }, [sel.classId, writable]);

  const cell = (day, p) => (data?.data || []).filter((x) => x.day_of_week === day && Number(x.period_index) === p);

  const add = async () => {
    try {
      await api.post('/timetables/periods', { ...form, section_id: sel.sectionId });
      setMsg({ ok: 'Period scheduled', err: '' });
      reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };
  const remove = async (id) => {
    try { await api.delete(`/timetables/periods/${id}`); reload(); } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <PageHeader title={isFaculty ? 'My Teaching Timetable' : 'Timetable'} subtitle="Weekly schedule by section" icon={CalendarClock} />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>
      {!isFaculty && (
        <div className="card mb-4 grid gap-3 p-4 md:grid-cols-3">
          <ClassSectionPicker classId={sel.classId} sectionId={sel.sectionId} onChange={setSel} />
        </div>
      )}

      {writable && sel.sectionId && (
        <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4 xl:grid-cols-7">
          <Field label="Day">
            <select className="input" value={form.day_of_week} onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}>{DAYS.map((d) => <option key={d}>{d}</option>)}</select>
          </Field>
          <Field label="Period">
            <select className="input" value={form.period_index} onChange={(e) => setForm({ ...form, period_index: Number(e.target.value) })}>{PERIODS.map((p) => <option key={p}>{p}</option>)}</select>
          </Field>
          <Field label="Subject"><Select value={form.subject_id} onChange={(v) => setForm({ ...form, subject_id: v })} options={subjects} valueKey="subject_id" labelKey="name" /></Field>
          <Field label="Faculty"><Select value={form.faculty_id} onChange={(v) => setForm({ ...form, faculty_id: v })} options={faculty.data?.data || []} valueKey="faculty_id" labelKey="full_name" /></Field>
          <Field label="Start"><input className="input" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></Field>
          <Field label="End"><input className="input" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></Field>
          <div className="flex items-end"><button className="btn-primary w-full" disabled={!form.subject_id || !form.faculty_id} onClick={add}><Plus size={16} /> Add</button></div>
        </div>
      )}

      {!url ? (
        <div className="card"><EmptyState text="Select a class and section to view its timetable." /></div>
      ) : loading ? <Spinner /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase text-muted">
                <th className="px-4 py-3 text-left">Day</th>
                {PERIODS.map((p) => <th key={p} className="px-4 py-3 text-left">Period {p}</th>)}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((d) => (
                <tr key={d} className="border-b border-line/60">
                  <td className="px-4 py-3 font-bold">{d.slice(0, 3)}</td>
                  {PERIODS.map((p) => (
                    <td key={p} className="px-2 py-2 align-top">
                      {cell(d, p).map((c) => (
                        <div key={c.period_id} className="mb-1 rounded-xl bg-coral-soft px-3 py-2">
                          <p className="font-semibold text-coral">{c.subject_name}</p>
                          <p className="text-xs text-muted">{isFaculty ? `${c.class_name}-${c.section_name}` : c.faculty_name}</p>
                          <p className="text-[10px] text-muted">{c.start_time}–{c.end_time}</p>
                          {writable && <button className="mt-1 text-rose-500" onClick={() => remove(c.period_id)}><Trash2 size={12} /></button>}
                        </div>
                      ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
