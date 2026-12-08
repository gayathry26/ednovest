import { useState } from 'react';
import { Users, Plus, ArrowUpRight, Eye } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { PageHeader, DataTable, Badge, statusTone, Modal, Field, Alert, fmtDate, Spinner } from '../components/ui.jsx';

const EMPTY = { first_name: '', last_name: '', date_of_birth: '', gender: 'MALE', email: '', roll_number: '', address_line: '', city: '' };

export default function Students() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'students');
  const [filter, setFilter] = useState({ classId: '', sectionId: '' });
  const [search, setSearch] = useState('');
  const params = { class_id: filter.classId || undefined, section_id: filter.sectionId || undefined, search: search || undefined };
  const { data, loading, error, reload } = useFetch('/students', params);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [formCls, setFormCls] = useState({ classId: '', sectionId: '' });
  const [msg, setMsg] = useState({ ok: '', err: '' });

  const [detailId, setDetailId] = useState(null);
  const detail = useFetch(detailId ? `/students/${detailId}` : null);

  const [promote, setPromote] = useState(null);
  const [promoteCls, setPromoteCls] = useState({ classId: '', sectionId: '' });

  const create = async () => {
    try {
      const { data: res } = await api.post('/students', { ...form, class_id: formCls.classId, section_id: formCls.sectionId });
      setMsg({ ok: `Student created (student_id ${res.student_id}, ${res.admission_number})`, err: '' });
      setShowAdd(false);
      setForm(EMPTY);
      reload();
    } catch (e) {
      setMsg({ ok: '', err: apiError(e) });
    }
  };

  const doPromote = async (actionType) => {
    try {
      await api.post(`/students/${promote.student_id}/promote`, {
        to_class_id: promoteCls.classId,
        to_section_id: promoteCls.sectionId,
        action_type: actionType,
      });
      setMsg({ ok: `${promote.full_name} moved successfully`, err: '' });
      setPromote(null);
      reload();
    } catch (e) {
      setMsg({ ok: '', err: apiError(e) });
    }
  };

  return (
    <>
      <PageHeader
        title="Student Information System"
        subtitle="Enrolled students by class and section"
        icon={Users}
        actions={writable && <button className="btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} /> Add Student</button>}
      />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err || error}</Alert>

      <div className="card mb-4 grid gap-3 p-4 md:grid-cols-3">
        <ClassSectionPicker classId={filter.classId} sectionId={filter.sectionId} onChange={setFilter} />
        <Field label="Search">
          <input className="input" placeholder="Name, admission or roll no." value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
      </div>

      <div className="card">
        <DataTable
          loading={loading}
          rows={data?.data}
          rowKey="student_id"
          empty={user.role_code === 'FACULTY' ? 'No students in your assigned sections.' : 'No students found'}
          columns={[
            { key: 'student_id', label: 'ID' },
            { key: 'admission_number', label: 'Admission No' },
            { key: 'roll_number', label: 'Roll' },
            { key: 'full_name', label: 'Name', render: (r) => <span className="font-semibold">{r.full_name}</span> },
            { key: 'class_name', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
            { key: 'gender', label: 'Gender' },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
            {
              key: 'actions',
              label: '',
              render: (r) => (
                <div className="flex gap-2">
                  <button className="btn-ghost !px-2 !py-1" onClick={() => setDetailId(r.student_id)}><Eye size={14} /></button>
                  {writable && (
                    <button className="btn-ghost !px-2 !py-1" onClick={() => { setPromote(r); setPromoteCls({ classId: '', sectionId: '' }); }}>
                      <ArrowUpRight size={14} /> Move
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal open={showAdd} title="New Student Admission" onClose={() => setShowAdd(false)}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="First name"><input className="input" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></Field>
          <Field label="Last name"><input className="input" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></Field>
          <Field label="Date of birth"><input type="date" className="input" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></Field>
          <Field label="Gender">
            <select className="input" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option>MALE</option><option>FEMALE</option><option>OTHER</option>
            </select>
          </Field>
          <ClassSectionPicker classId={formCls.classId} sectionId={formCls.sectionId} onChange={setFormCls} />
          <Field label="Roll number"><input className="input" value={form.roll_number} onChange={(e) => setForm({ ...form, roll_number: e.target.value })} /></Field>
          <Field label="Student login email (optional)"><input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Address"><input className="input" value={form.address_line} onChange={(e) => setForm({ ...form, address_line: e.target.value })} /></Field>
          <Field label="City"><input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
          <button className="btn-primary" onClick={create}>Save Student</button>
        </div>
      </Modal>

      <Modal open={Boolean(promote)} title={`Promote / Transfer — ${promote?.full_name || ''}`} onClose={() => setPromote(null)}>
        <p className="mb-3 text-sm text-muted">Current: {promote?.class_name} - {promote?.section_name}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <ClassSectionPicker classId={promoteCls.classId} sectionId={promoteCls.sectionId} onChange={setPromoteCls} />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" disabled={!promoteCls.sectionId} onClick={() => doPromote('SECTION_TRANSFER')}>Section Transfer</button>
          <button className="btn-primary" disabled={!promoteCls.sectionId} onClick={() => doPromote('PROMOTION')}>Promote</button>
        </div>
      </Modal>

      <Modal open={Boolean(detailId)} title="Student Profile" onClose={() => setDetailId(null)}>
        {detail.loading || !detail.data ? (
          <Spinner />
        ) : (
          (() => {
            const d = detail.data.data;
            return (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <p><b>Name:</b> {d.full_name}</p>
                  <p><b>Admission:</b> {d.admission_number}</p>
                  <p><b>Class:</b> {d.class_name} - {d.section_name}</p>
                  <p><b>Academic year:</b> {d.academic_year_name}</p>
                  <p><b>DOB:</b> {fmtDate(d.date_of_birth)}</p>
                  <p><b>Blood group:</b> {d.blood_group}</p>
                </div>
                <div>
                  <p className="mb-1 font-bold">Guardians</p>
                  {d.guardians.length === 0 ? <p className="text-muted">No linked guardians</p> : d.guardians.map((g) => (
                    <p key={g.mapping_id}>{g.first_name} {g.last_name} ({g.relationship}) — {g.phone || g.email}</p>
                  ))}
                </div>
                <div>
                  <p className="mb-1 font-bold">Promotion history</p>
                  {d.promotions.length === 0 ? <p className="text-muted">No promotions yet</p> : d.promotions.map((p) => (
                    <p key={p.promotion_id}>{fmtDate(p.created_at)}: {p.from_class_name}-{p.from_section_name} → {p.to_class_name}-{p.to_section_name} ({p.action_type})</p>
                  ))}
                </div>
              </div>
            );
          })()
        )}
      </Modal>
    </>
  );
}
