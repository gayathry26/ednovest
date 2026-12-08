import { useState } from 'react';
import { Bus, Plus } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import { Alert, Badge, DataTable, Field, PageHeader, Select, Tabs, statusTone, inr } from '../components/ui.jsx';

export default function Transport() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'transport');
  const [tab, setTab] = useState('routes');
  const [msg, setMsg] = useState({ ok: '', err: '' });
  const { data, loading, reload } = useFetch('/transport');
  const students = useFetch(writable ? '/students' : null);
  const d = data?.data || {};

  const [v, setV] = useState({ vehicle_number: '', model: '', seating_capacity: 40 });
  const [r, setR] = useState({ route_name: '', start_point: '', end_point: '', vehicle_id: '' });
  const [a, setA] = useState({ student_id: '', route_id: '', stop_id: '' });

  const post = async (url, body, label) => {
    try {
      await api.post(url, body);
      setMsg({ ok: `${label} saved`, err: '' });
      reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  const stopsForRoute = (d.stops || []).filter((s) => String(s.route_id) === String(a.route_id));

  return (
    <>
      <PageHeader title="Transport" subtitle="Fleet, routes, stops, and student assignments" icon={Bus} />
      <Tabs tabs={[
        { value: 'routes', label: 'Routes & Stops' }, { value: 'vehicles', label: 'Vehicles & Drivers' },
        { value: 'assignments', label: 'Student Assignments' }, { value: 'maintenance', label: 'Maintenance' },
      ]} value={tab} onChange={setTab} />
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>

      {tab === 'routes' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-5">
              <Field label="Route name"><input className="input" value={r.route_name} onChange={(e) => setR({ ...r, route_name: e.target.value })} /></Field>
              <Field label="Start"><input className="input" value={r.start_point} onChange={(e) => setR({ ...r, start_point: e.target.value })} /></Field>
              <Field label="End"><input className="input" value={r.end_point} onChange={(e) => setR({ ...r, end_point: e.target.value })} /></Field>
              <Field label="Vehicle"><Select value={r.vehicle_id} onChange={(x) => setR({ ...r, vehicle_id: x })} options={d.vehicles || []} valueKey="vehicle_id" labelKey="vehicle_number" /></Field>
              <div className="flex items-end"><button className="btn-primary w-full" onClick={() => post('/transport/routes', r, 'Route')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card mb-4"><DataTable loading={loading} rows={d.routes} rowKey="route_id" columns={[
            { key: 'route_id', label: 'route_id' }, { key: 'route_name', label: 'Route' }, { key: 'start_point', label: 'From' }, { key: 'end_point', label: 'To' },
            { key: 'vehicle_number', label: 'Vehicle' }, { key: 'driver_name', label: 'Driver' }, { key: 'stop_count', label: 'Stops' }, { key: 'assigned_students', label: 'Students' },
          ]} /></div>
          <div className="card"><DataTable rows={d.stops} rowKey="stop_id" columns={[
            { key: 'route_name', label: 'Route' }, { key: 'stop_order', label: '#' }, { key: 'stop_name', label: 'Stop' },
            { key: 'pickup_time', label: 'Pickup' }, { key: 'drop_time', label: 'Drop' }, { key: 'monthly_fee', label: 'Fee', render: (s) => inr(s.monthly_fee) },
          ]} /></div>
        </>
      )}

      {tab === 'vehicles' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4">
              <Field label="Vehicle number"><input className="input" value={v.vehicle_number} onChange={(e) => setV({ ...v, vehicle_number: e.target.value })} /></Field>
              <Field label="Model"><input className="input" value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} /></Field>
              <Field label="Seats"><input type="number" className="input" value={v.seating_capacity} onChange={(e) => setV({ ...v, seating_capacity: e.target.value })} /></Field>
              <div className="flex items-end"><button className="btn-primary w-full" disabled={!v.vehicle_number} onClick={() => post('/transport/vehicles', v, 'Vehicle')}><Plus size={16} /> Add</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={loading} rows={d.vehicles} rowKey="vehicle_id" columns={[
            { key: 'vehicle_id', label: 'vehicle_id' }, { key: 'vehicle_number', label: 'Number' }, { key: 'model', label: 'Model' },
            { key: 'seating_capacity', label: 'Seats' }, { key: 'driver_name', label: 'Driver' }, { key: 'driver_phone', label: 'Phone' },
            { key: 'status', label: 'Status', render: (x) => <Badge tone={statusTone(x.status)}>{x.status}</Badge> },
          ]} /></div>
        </>
      )}

      {tab === 'assignments' && (
        <>
          {writable && (
            <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4">
              <Field label="Student"><Select value={a.student_id} onChange={(x) => setA({ ...a, student_id: x })} options={students.data?.data || []} valueKey="student_id" labelKey={(s) => `${s.full_name} (${s.class_name}-${s.section_name})`} /></Field>
              <Field label="Route"><Select value={a.route_id} onChange={(x) => setA({ ...a, route_id: x, stop_id: '' })} options={d.routes || []} valueKey="route_id" labelKey="route_name" /></Field>
              <Field label="Stop"><Select value={a.stop_id} onChange={(x) => setA({ ...a, stop_id: x })} options={stopsForRoute} valueKey="stop_id" labelKey="stop_name" placeholder="(optional)" /></Field>
              <div className="flex items-end"><button className="btn-primary w-full" disabled={!a.student_id || !a.route_id} onClick={() => post('/transport/assignments', a, 'Assignment')}>Assign</button></div>
            </div>
          )}
          <div className="card"><DataTable loading={loading} rows={d.assignments} rowKey="assignment_id" columns={[
            { key: 'student_name', label: 'Student' }, { key: 'class_name', label: 'Class', render: (x) => `${x.class_name}-${x.section_name}` },
            { key: 'route_name', label: 'Route' }, { key: 'stop_name', label: 'Stop' }, { key: 'vehicle_number', label: 'Vehicle' },
          ]} /></div>
        </>
      )}

      {tab === 'maintenance' && (
        <div className="card"><DataTable loading={loading} rows={d.maintenance} rowKey="maintenance_id" columns={[
          { key: 'vehicle_number', label: 'Vehicle' }, { key: 'maintenance_type', label: 'Type' }, { key: 'scheduled_date', label: 'Scheduled' },
          { key: 'cost', label: 'Cost', render: (x) => inr(x.cost) }, { key: 'vendor_name', label: 'Vendor' },
          { key: 'status', label: 'Status', render: (x) => <Badge tone={statusTone(x.status)}>{x.status}</Badge> },
        ]} /></div>
      )}
    </>
  );
}
