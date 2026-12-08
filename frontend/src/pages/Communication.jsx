import { useState } from 'react';
import { Megaphone, Plus } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { Alert, Badge, DataTable, Field, PageHeader, Tabs, statusTone, fmtDate } from '../components/ui.jsx';

export default function Communication() {
  const { user } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role_code);
  const [tab, setTab] = useState('announcements');
  const [msg, setMsg] = useState({ ok: '', err: '' });
  const ann = useFetch('/communication/announcements');
  const circ = useFetch('/communication/circulars');
  const griev = useFetch('/communication/grievances');
  const leaves = useFetch('/communication/leaves');
  const notifs = useFetch('/notifications');
  const [f, setF] = useState({ title: '', content: '', priority: 'NORMAL', target_audience: 'ALL' });

  const post = async (url, body, reload, label) => {
    try { await api.post(url, body); setMsg({ ok: `${label} saved`, err: '' }); setF({ title: '', content: '', priority: 'NORMAL', target_audience: 'ALL' }); reload(); }
    catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };
  const decide = async (url, status, reload) => {
    try { await api.put(url, { status }); reload(); } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <PageHeader title="Communication" subtitle="Announcements, circulars, leaves, grievances, notifications" icon={Megaphone} />
      <Tabs tabs={[
        { value: 'announcements', label: 'Announcements' }, { value: 'circulars', label: 'Circulars & Events' },
        { value: 'leaves', label: 'Leave Applications' }, { value: 'grievances', label: 'Grievances' }, { value: 'notifications', label: 'Notifications' },
      ]} value={tab} onChange={setTab} />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>

      {(tab === 'announcements' || tab === 'circulars') && isAdmin && (
        <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
          <Field label="Title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <div className="md:col-span-2"><Field label="Content"><input className="input" value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></Field></div>
          <Field label="Audience">
            <select className="input" value={f.target_audience} onChange={(e) => setF({ ...f, target_audience: e.target.value })}>
              {['ALL', 'PARENTS', 'STUDENTS', 'FACULTY'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
          <div className="flex items-end">
            <button className="btn-primary w-full" disabled={!f.title} onClick={() => tab === 'announcements'
              ? post('/communication/announcements', { ...f, content: f.content || f.title }, ann.reload, 'Announcement')
              : post('/communication/circulars', f, circ.reload, 'Circular')}><Plus size={16} /> Publish</button>
          </div>
        </div>
      )}

      {tab === 'announcements' && <div className="card"><DataTable loading={ann.loading} rows={ann.data?.data} rowKey="announcement_id" columns={[
        { key: 'title', label: 'Title', render: (r) => <span className="font-semibold">{r.title}</span> }, { key: 'content', label: 'Content' },
        { key: 'target_audience', label: 'Audience' }, { key: 'priority', label: 'Priority' }, { key: 'published_at', label: 'Date', render: (r) => fmtDate(r.published_at) },
      ]} /></div>}

      {tab === 'circulars' && <div className="card"><DataTable loading={circ.loading} rows={circ.data?.data} rowKey="circular_id" columns={[
        { key: 'title', label: 'Title', render: (r) => <span className="font-semibold">{r.title}</span> }, { key: 'category', label: 'Category' },
        { key: 'target_audience', label: 'Audience' }, { key: 'venue', label: 'Venue' }, { key: 'event_date', label: 'Date', render: (r) => fmtDate(r.event_date || r.published_at) },
      ]} /></div>}

      {tab === 'leaves' && <div className="card"><DataTable loading={leaves.loading} rows={leaves.data?.data} rowKey="leave_id" columns={[
        { key: 'applicant_name', label: 'Applicant' }, { key: 'student_name', label: 'Student' }, { key: 'leave_type', label: 'Type' },
        { key: 'start_date', label: 'From', render: (r) => fmtDate(r.start_date) }, { key: 'end_date', label: 'To', render: (r) => fmtDate(r.end_date) },
        { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { key: 'a', label: '', render: (r) => isAdmin && r.status === 'PENDING' && (
          <div className="flex gap-1">
            <button className="btn-ghost !px-2 !py-1" onClick={() => decide(`/communication/leaves/${r.leave_id}`, 'APPROVED', leaves.reload)}>Approve</button>
            <button className="btn-ghost !px-2 !py-1" onClick={() => decide(`/communication/leaves/${r.leave_id}`, 'REJECTED', leaves.reload)}>Reject</button>
          </div>
        ) },
      ]} /></div>}

      {tab === 'grievances' && <div className="card"><DataTable loading={griev.loading} rows={griev.data?.data} rowKey="grievance_id" columns={[
        { key: 'ticket_no', label: 'Ticket' }, { key: 'subject', label: 'Subject' }, { key: 'submitted_by_name', label: 'By' },
        { key: 'priority', label: 'Priority' }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { key: 'a', label: '', render: (r) => isAdmin && r.status !== 'RESOLVED' && <button className="btn-ghost !px-2 !py-1" onClick={() => decide(`/communication/grievances/${r.grievance_id}`, 'RESOLVED', griev.reload)}>Resolve</button> },
      ]} /></div>}

      {tab === 'notifications' && <div className="card"><DataTable loading={notifs.loading} rows={notifs.data?.data} rowKey="notification_id" columns={[
        { key: 'title', label: 'Title' }, { key: 'message', label: 'Message' }, { key: 'type', label: 'Type' },
        { key: 'created_at', label: 'Date', render: (r) => fmtDate(r.created_at) },
        { key: 'is_read', label: '', render: (r) => (r.is_read ? '' : <Badge tone="coral">NEW</Badge>) },
      ]} /></div>}
    </>
  );
}
