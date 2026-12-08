import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import api, { apiError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { Alert, Badge, DataTable, PageHeader, Spinner, Tabs, fmtDate } from '../components/ui.jsx';

export default function Settings() {
  const { user } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role_code);
  const [tab, setTab] = useState(isAdmin ? 'rbac' : 'audit');
  const [err, setErr] = useState('');
  const matrix = useFetch(isAdmin ? '/rbac/matrix' : null);
  const settings = useFetch('/settings');
  const users = useFetch('/users');

  const toggle = async (roleId, permissionId, enabled) => {
    try {
      await api.put('/rbac/role-permission', { role_id: roleId, permission_id: permissionId, enabled });
      matrix.reload();
    } catch (e) { setErr(apiError(e)); }
  };
  const saveSetting = async (key, value) => {
    try { await api.put('/settings', { setting_key: key, setting_value: value }); settings.reload(); }
    catch (e) { setErr(apiError(e)); }
  };

  const m = matrix.data?.data;
  const has = (rid, pid) => (m?.mappings || []).some((x) => x.role_id === rid && x.permission_id === pid);

  return (
    <>
      <PageHeader title="RBAC & Settings" subtitle="Role permissions, school settings, users, and audit trail" icon={ShieldCheck} />
      <Tabs tabs={[
        ...(isAdmin ? [{ value: 'rbac', label: 'Roles & Permissions' }] : []),
        { value: 'settings', label: 'School Settings' }, { value: 'users', label: 'Users' }, { value: 'audit', label: 'Audit Logs' },
      ]} value={tab} onChange={setTab} />
      <Alert>{err}</Alert>

      {tab === 'rbac' && (matrix.loading || !m ? <Spinner /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line">
                <th className="px-3 py-3 text-left">Permission</th>
                {m.roles.map((r) => <th key={r.role_id} className="px-3 py-3">{r.role_name}</th>)}
              </tr>
            </thead>
            <tbody>
              {m.permissions.map((p) => (
                <tr key={p.permission_id} className="border-b border-line/60">
                  <td className="px-3 py-2 font-mono">{p.permission_key}</td>
                  {m.roles.map((r) => (
                    <td key={r.role_id} className="px-3 py-2 text-center">
                      <input type="checkbox" className="accent-coral" checked={has(r.role_id, p.permission_id)}
                        disabled={r.role_code === 'SUPER_ADMIN'}
                        onChange={(e) => toggle(r.role_id, p.permission_id, e.target.checked)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {tab === 'settings' && (
        <div className="card">
          <DataTable loading={settings.loading} rows={settings.data?.data?.settings} rowKey="setting_id" columns={[
            { key: 'setting_key', label: 'Setting', render: (r) => <span className="font-mono">{r.setting_key}</span> },
            { key: 'setting_value', label: 'Value', render: (r) => isAdmin ? (
              <select className="input !w-32 !py-1" value={r.setting_value} onChange={(e) => saveSetting(r.setting_key, e.target.value)}>
                {['true', 'false', ...(['true', 'false'].includes(r.setting_value) ? [] : [r.setting_value])].map((x) => <option key={x}>{x}</option>)}
              </select>
            ) : r.setting_value },
          ]} />
        </div>
      )}

      {tab === 'users' && (
        <div className="card">
          <DataTable loading={users.loading} rows={users.data?.data} rowKey="user_id" columns={[
            { key: 'user_id', label: 'user_id' }, { key: 'full_name', label: 'Name' }, { key: 'email', label: 'Email' },
            { key: 'role_name', label: 'Role', render: (r) => <Badge tone="coral">{r.role_code}</Badge> },
            { key: 'is_active', label: 'Active', render: (r) => (r.is_active ? 'Yes' : 'No') },
          ]} />
        </div>
      )}

      {tab === 'audit' && (
        <div className="card">
          <DataTable loading={settings.loading} rows={settings.data?.data?.audit_logs} rowKey="audit_id" columns={[
            { key: 'created_at', label: 'When', render: (r) => fmtDate(r.created_at) }, { key: 'user_name', label: 'User' },
            { key: 'module', label: 'Module' }, { key: 'action', label: 'Action' }, { key: 'record_id', label: 'Record' },
          ]} />
        </div>
      )}
    </>
  );
}
