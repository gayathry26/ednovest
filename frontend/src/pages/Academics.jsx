import { useState } from 'react';
import { GraduationCap, Plus } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import { PageHeader, Tabs, DataTable, Badge, Field, Select, Alert, fmtDate } from '../components/ui.jsx';

const TABS = [
  { value: 'years', label: 'Academic Years' },
  { value: 'departments', label: 'Departments' },
  { value: 'classes', label: 'Classes' },
  { value: 'sections', label: 'Sections' },
  { value: 'subjects', label: 'Subjects' },
];

export default function Academics() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'academics');
  const [tab, setTab] = useState('classes');
  const [msg, setMsg] = useState({ ok: '', err: '' });

  const years = useFetch('/academics/years');
  const depts = useFetch('/academics/departments');
  const classes = useFetch('/academics/classes');
  const sections = useFetch('/academics/sections');
  const subjects = useFetch('/academics/subjects');

  const [form, setForm] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e });

  const submit = async (url, body, reload, label) => {
    try {
      const { data } = await api.post(url, body);
      const idKey = Object.keys(data).find((k) => k.endsWith('_id'));
      setMsg({ ok: `${label} created (${idKey} = ${data[idKey]})`, err: '' });
      setForm({});
      reload();
    } catch (e) {
      setMsg({ ok: '', err: apiError(e) });
    }
  };

  return (
    <>
      <PageHeader title="Academics" subtitle="Years, departments, classes, sections, and subjects" icon={GraduationCap} />
      <Tabs tabs={TABS} value={tab} onChange={(v) => { setTab(v); setForm({}); }} />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>

      {tab === 'years' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
              <Field label="Name"><input className="input" value={form.name || ''} onChange={set('name')} placeholder="2027-2028" /></Field>
              <Field label="Start"><input type="date" className="input" value={form.start_date || ''} onChange={set('start_date')} /></Field>
              <Field label="End"><input type="date" className="input" value={form.end_date || ''} onChange={set('end_date')} /></Field>
              <Field label="Current?">
                <select className="input" value={form.is_current || ''} onChange={set('is_current')}><option value="">No</option><option value="1">Yes</option></select>
              </Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={() => submit('/academics/years', { ...form, is_current: form.is_current === '1' }, years.reload, 'Academic year')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={years.loading} rows={years.data?.data} rowKey="academic_year_id" columns={[
            { key: 'academic_year_id', label: 'ID' },
            { key: 'name', label: 'Name' },
            { key: 'start_date', label: 'Start', render: (r) => fmtDate(r.start_date) },
            { key: 'end_date', label: 'End', render: (r) => fmtDate(r.end_date) },
            { key: 'is_current', label: 'Current', render: (r) => r.is_current ? <Badge tone="green">CURRENT</Badge> : '' },
          ]} /></div>
        </>
      )}

      {tab === 'departments' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4">
              <Field label="Name"><input className="input" value={form.name || ''} onChange={set('name')} /></Field>
              <Field label="Code"><input className="input" value={form.code || ''} onChange={set('code')} /></Field>
              <Field label="Description"><input className="input" value={form.description || ''} onChange={set('description')} /></Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={() => submit('/academics/departments', form, depts.reload, 'Department')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={depts.loading} rows={depts.data?.data} rowKey="department_id" columns={[
            { key: 'department_id', label: 'ID' }, { key: 'name', label: 'Name' }, { key: 'code', label: 'Code' }, { key: 'faculty_count', label: 'Faculty' },
          ]} /></div>
        </>
      )}

      {tab === 'classes' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
              <Field label="Class name"><input className="input" value={form.name || ''} onChange={set('name')} placeholder="Class 6" /></Field>
              <Field label="Order"><input type="number" className="input" value={form.numeric_order || ''} onChange={set('numeric_order')} /></Field>
              <Field label="Stream"><input className="input" value={form.stream || ''} onChange={set('stream')} placeholder="General" /></Field>
              <Field label="Academic year">
                <Select value={form.academic_year_id} onChange={set('academic_year_id')} options={years.data?.data || []} valueKey="academic_year_id" labelKey="name" />
              </Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={() => submit('/academics/classes', form, classes.reload, 'Class')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={classes.loading} rows={classes.data?.data} rowKey="class_id" columns={[
            { key: 'class_id', label: 'class_id' }, { key: 'name', label: 'Name' }, { key: 'stream', label: 'Stream' },
            { key: 'academic_year_name', label: 'Year' }, { key: 'section_count', label: 'Sections' }, { key: 'student_count', label: 'Students' },
          ]} /></div>
        </>
      )}

      {tab === 'sections' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
              <Field label="Class">
                <Select value={form.class_id} onChange={set('class_id')} options={classes.data?.data || []} valueKey="class_id" labelKey="name" />
              </Field>
              <Field label="Section name"><input className="input" value={form.name || ''} onChange={set('name')} placeholder="A" /></Field>
              <Field label="Room"><input className="input" value={form.room_number || ''} onChange={set('room_number')} /></Field>
              <Field label="Capacity"><input type="number" className="input" value={form.capacity || ''} onChange={set('capacity')} /></Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={() => submit('/academics/sections', form, sections.reload, 'Section')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={sections.loading} rows={sections.data?.data} rowKey="section_id" columns={[
            { key: 'section_id', label: 'section_id' }, { key: 'class_id', label: 'class_id' }, { key: 'class_name', label: 'Class' },
            { key: 'name', label: 'Section' }, { key: 'room_number', label: 'Room' }, { key: 'class_teacher_name', label: 'Class Teacher' },
            { key: 'student_count', label: 'Students' },
          ]} /></div>
        </>
      )}

      {tab === 'subjects' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
              <Field label="Subject"><input className="input" value={form.name || ''} onChange={set('name')} /></Field>
              <Field label="Code"><input className="input" value={form.code || ''} onChange={set('code')} /></Field>
              <Field label="Class (optional)">
                <Select value={form.class_id} onChange={set('class_id')} options={classes.data?.data || []} valueKey="class_id" labelKey="name" placeholder="All classes" />
              </Field>
              <Field label="Department">
                <Select value={form.department_id} onChange={set('department_id')} options={depts.data?.data || []} valueKey="department_id" labelKey="name" placeholder="None" />
              </Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={() => submit('/academics/subjects', form, subjects.reload, 'Subject')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={subjects.loading} rows={subjects.data?.data} rowKey="subject_id" columns={[
            { key: 'subject_id', label: 'subject_id' }, { key: 'name', label: 'Name' }, { key: 'code', label: 'Code' },
            { key: 'class_name', label: 'Class', render: (r) => r.class_name || 'All' }, { key: 'department_name', label: 'Department' },
            { key: 'subject_type', label: 'Type' },
          ]} /></div>
        </>
      )}
    </>
  );
}
