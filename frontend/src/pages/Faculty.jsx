import { useEffect, useState } from 'react';
import { UserCog, Plus, Trash2 } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { PageHeader, Tabs, DataTable, Badge, Field, Select, Alert, Modal, statusTone } from '../components/ui.jsx';

export default function Faculty() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'faculty');
  const [tab, setTab] = useState('allocation');
  const [msg, setMsg] = useState({ ok: '', err: '' });

  const faculty = useFetch('/faculty');
  const staff = useFetch('/staff');
  const assignments = useFetch('/faculty/assignments');
  const depts = useFetch('/academics/departments');

  const [alloc, setAlloc] = useState({ faculty_id: '', subject_id: '', assignment_role: 'SUBJECT_TEACHER' });
  const [allocCls, setAllocCls] = useState({ classId: '', sectionId: '' });
  const [subjects, setSubjects] = useState([]);
  useEffect(() => {
    api.get('/academics/subjects', { params: { class_id: allocCls.classId || undefined } }).then((r) => setSubjects(r.data.data));
  }, [allocCls.classId]);

  const [showAdd, setShowAdd] = useState(false);
  const [fform, setFform] = useState({});

  const ok = (t) => setMsg({ ok: t, err: '' });
  const fail = (e) => setMsg({ ok: '', err: apiError(e) });

  const saveAllocation = async () => {
    try {
      const { data } = await api.post('/faculty/assignments', {
        ...alloc,
        class_id: allocCls.classId,
        section_id: allocCls.sectionId,
      });
      ok(`Allocation saved (assignment_id ${data.assignment_id})`);
      assignments.reload();
      faculty.reload();
    } catch (e) { fail(e); }
  };

  const revoke = async (id) => {
    if (!window.confirm('Revoke this allocation? The faculty member immediately loses access to this section.')) return;
    try {
      await api.delete(`/faculty/assignments/${id}`);
      ok('Allocation revoked');
      assignments.reload();
      faculty.reload();
    } catch (e) { fail(e); }
  };

  const createFaculty = async () => {
    try {
      const { data } = await api.post('/faculty', fform);
      ok(`Faculty created (faculty_id ${data.faculty_id}, default password: password123)`);
      setShowAdd(false);
      setFform({});
      faculty.reload();
    } catch (e) { fail(e); }
  };

  return (
    <>
      <PageHeader
        title="Faculty & Allocation"
        subtitle="Faculty directory and class / section / subject assignments"
        icon={UserCog}
        actions={writable && <button className="btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} /> Add Faculty</button>}
      />
      <Tabs tabs={[{ value: 'allocation', label: 'Faculty Allocation' }, { value: 'faculty', label: 'Faculty Directory' }, { value: 'staff', label: 'Staff' }]} value={tab} onChange={setTab} />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>

      {tab === 'allocation' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-3 xl:grid-cols-6">
              <Field label="Faculty">
                <Select value={alloc.faculty_id} onChange={(v) => setAlloc({ ...alloc, faculty_id: v })} options={faculty.data?.data || []} valueKey="faculty_id" labelKey={(f) => `${f.full_name} (${f.employee_id})`} />
              </Field>
              <ClassSectionPicker classId={allocCls.classId} sectionId={allocCls.sectionId} onChange={setAllocCls} />
              <Field label="Subject">
                <Select value={alloc.subject_id} onChange={(v) => setAlloc({ ...alloc, subject_id: v })} options={subjects} valueKey="subject_id" labelKey="name" placeholder="(none)" />
              </Field>
              <Field label="Role">
                <select className="input" value={alloc.assignment_role} onChange={(e) => setAlloc({ ...alloc, assignment_role: e.target.value })}>
                  <option value="SUBJECT_TEACHER">Subject Teacher</option>
                  <option value="CLASS_TEACHER">Class Teacher</option>
                </select>
              </Field>
              <div className="flex items-end">
                <button className="btn-primary w-full" disabled={!alloc.faculty_id || !allocCls.sectionId} onClick={saveAllocation}>Assign</button>
              </div>
            </div>
          )}
          <div className="card">
            <DataTable
              loading={assignments.loading}
              rows={assignments.data?.data}
              rowKey="assignment_id"
              columns={[
                { key: 'assignment_id', label: 'ID' },
                { key: 'faculty_name', label: 'Faculty', render: (r) => <span className="font-semibold">{r.faculty_name}</span> },
                { key: 'class_name', label: 'Class / Section', render: (r) => `${r.class_name} - ${r.section_name}` },
                { key: 'subject_name', label: 'Subject', render: (r) => r.subject_name || '—' },
                { key: 'assignment_role', label: 'Role', render: (r) => <Badge tone="coral">{r.assignment_role}</Badge> },
                { key: 'academic_year_name', label: 'Year' },
                { key: 'x', label: '', render: (r) => writable && <button className="btn-ghost !px-2 !py-1 text-rose-600" onClick={() => revoke(r.assignment_id)}><Trash2 size={14} /></button> },
              ]}
            />
          </div>
        </>
      )}

      {tab === 'faculty' && (
        <div className="card">
          <DataTable loading={faculty.loading} rows={faculty.data?.data} rowKey="faculty_id" columns={[
            { key: 'faculty_id', label: 'faculty_id' },
            { key: 'employee_id', label: 'Employee ID' },
            { key: 'full_name', label: 'Name', render: (r) => <span className="font-semibold">{r.full_name}</span> },
            { key: 'email', label: 'Email' },
            { key: 'department_name', label: 'Department' },
            { key: 'designation', label: 'Designation' },
            { key: 'active_assignments', label: 'Allocations' },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]} />
        </div>
      )}

      {tab === 'staff' && (
        <div className="card">
          <DataTable loading={staff.loading} rows={staff.data?.data} rowKey="staff_id" columns={[
            { key: 'staff_id', label: 'staff_id' }, { key: 'employee_id', label: 'Employee ID' },
            { key: 'full_name', label: 'Name' }, { key: 'email', label: 'Email' },
            { key: 'department_name', label: 'Department' }, { key: 'designation', label: 'Designation' },
          ]} />
        </div>
      )}

      <Modal open={showAdd} title="Add Faculty Member" onClose={() => setShowAdd(false)}>
        <div className="grid gap-3 md:grid-cols-2">
          {['first_name', 'last_name', 'email', 'phone', 'employee_id', 'designation', 'qualification', 'specialization'].map((k) => (
            <Field key={k} label={k.replace('_', ' ')}><input className="input" value={fform[k] || ''} onChange={(e) => setFform({ ...fform, [k]: e.target.value })} /></Field>
          ))}
          <Field label="Department">
            <Select value={fform.department_id} onChange={(v) => setFform({ ...fform, department_id: v })} options={depts.data?.data || []} valueKey="department_id" labelKey="name" />
          </Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
          <button className="btn-primary" onClick={createFaculty}>Create</button>
        </div>
      </Modal>
    </>
  );
}
