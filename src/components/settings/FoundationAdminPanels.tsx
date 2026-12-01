'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  ShieldCheck,
  Calendar,
  KeyRound,
  Plus,
  RefreshCw,
  Lock,
  Unlock,
  CheckCircle2,
  Trash2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  FileText,
  Upload,
  LogOut,
  Building2,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

const ROLES_LIST = [
  'SCHOOL_ADMIN',
  'PRINCIPAL',
  'VICE_PRINCIPAL',
  'TEACHER',
  'CLASS_TEACHER',
  'ACCOUNTANT',
  'HR_MANAGER',
  'LIBRARIAN',
  'TRANSPORT_MANAGER',
  'TRANSPORT_STAFF',
  'COUNSELLOR',
  'NURSE',
  'RECEPTIONIST',
  'STUDENT',
  'PARENT',
];

// =========================================================================
// 1. USER MANAGEMENT PANEL (/api/v1/users + /api/auth/password)
// =========================================================================
export const UserManagementPanel: React.FC<{ branches?: any[] }> = ({ branches = [] }) => {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<any | null>(null);
  const [resetPwd, setResetPwd] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    phone: '',
    role: 'TEACHER',
    branchId: '',
    password: '',
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (roleFilter) qs.set('role', roleFilter);
      if (search.trim()) qs.set('q', search.trim());
      const res = await fetch(`/api/v1/users?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');
      setUsers(data.users || []);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, search]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');
      showToast(`Created user ${data.user.email} (${data.user.role})`, 'success');
      setCreateOpen(false);
      setForm({ firstName: '', lastName: '', email: '', username: '', phone: '', role: 'TEACHER', branchId: '', password: '' });
      await loadUsers();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      const res = await fetch('/api/v1/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update role');
      showToast(`Role updated to ${role}`, 'success');
      await loadUsers();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleActive = async (u: any) => {
    try {
      const res = await fetch('/api/v1/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: u.id, isActive: !u.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      showToast(`${u.email} ${!u.isActive ? 'activated' : 'deactivated & sessions revoked'}`, 'success');
      await loadUsers();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: resetTarget.id, newPassword: resetPwd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password reset failed');
      showToast(data.message || 'Password reset successfully', 'success');
      setResetTarget(null);
      setResetPwd('');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#F2545B]" />
            Institution User Accounts ({users.length})
          </CardTitle>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Provision accounts, assign RBAC roles, reset passwords, or deactivate access with instant session revocation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs text-[#14142B]"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-semibold text-[#14142B]"
          >
            <option value="">All Roles</option>
            {ROLES_LIST.map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setCreateOpen(true)}>
            Create User
          </Button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton columns={5} rows={6} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                <th className="p-3 font-semibold">User</th>
                <th className="p-3 font-semibold">Role</th>
                <th className="p-3 font-semibold">Identity Ref</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F6FA]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAFBFD]">
                  <td className="p-3">
                    <p className="font-bold text-[#14142B]">{u.firstName} {u.lastName}</p>
                    <p className="text-[11px] text-[#6B7280]">{u.email} • @{u.username}</p>
                  </td>
                  <td className="p-3">
                    <select
                      value={u.role}
                      disabled={u.role === 'SUPER_ADMIN'}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      className="h-8 px-2 rounded-lg border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-semibold text-[#14142B]"
                    >
                      {u.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">SUPER ADMIN</option>}
                      {ROLES_LIST.map((r) => (
                        <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </td>
                  <td className="p-3 text-[#6B7280] font-mono text-[11px]">
                    {u.studentProfile?.admissionNumber ||
                      u.teacherProfile?.employeeCode ||
                      u.staffProfile?.employeeCode ||
                      (u.parentProfile ? 'PARENT' : 'CORE-USER')}
                  </td>
                  <td className="p-3">
                    <Badge variant={u.isActive ? 'success' : 'danger'} size="xs">
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    <Button size="sm" variant="outline" onClick={() => setResetTarget(u)} leftIcon={<KeyRound className="w-3 h-3" />}>
                      Reset Pwd
                    </Button>
                    <Button
                      size="sm"
                      variant={u.isActive ? 'danger' : 'outline'}
                      onClick={() => handleToggleActive(u)}
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create User Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Provision New User Account">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>First Name *</label>
              <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Last Name *</label>
              <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Email *</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Role *</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={FORM_STYLES.input}>
                {ROLES_LIST.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Initial Password * (8+ chars, letter + number)</label>
              <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Campus Branch</label>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className={FORM_STYLES.input}>
                <option value="">Main Campus</option>
                {branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Create Account</Button>
          </div>
        </form>
      </Modal>

      {/* Admin Password Reset Modal */}
      <Modal isOpen={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset Password — ${resetTarget?.email || ''}`}>
        <form onSubmit={handleResetPassword} className="space-y-4 text-xs">
          <div>
            <label className={FORM_STYLES.label}>New Password * (min 8 chars, letters + numbers)</label>
            <input type="password" required minLength={8} value={resetPwd} onChange={(e) => setResetPwd(e.target.value)} className={FORM_STYLES.input} />
          </div>
          <p className="text-[11px] text-[#6B7280]">
            Resetting the password immediately revokes all active login sessions for this user.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Reset Password</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
};

// =========================================================================
// 2. ROLES & PERMISSIONS MATRIX PANEL (/api/v1/roles)
// =========================================================================
export const RolesPermissionsPanel: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState('TEACHER');
  const [permissions, setPermissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadRole = useCallback(async (role: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/roles?role=${encodeURIComponent(role)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load permissions');
      setPermissions(data.permissions || []);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRole(selectedRole);
  }, [selectedRole, loadRole]);

  const toggleFlag = (mod: string, field: string) => {
    setPermissions((prev) =>
      prev.map((p) => (p.module === mod ? { ...p, [field]: !p[field], isDirty: true } : p))
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const changed = permissions.filter((p) => p.isDirty);
      const payload = changed.length > 0 ? changed : permissions;
      const res = await fetch('/api/v1/roles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: selectedRole, permissions: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save permissions');
      setPermissions(data.permissions || []);
      showToast(`Saved DB permissions for ${selectedRole.replace(/_/g, ' ')}`, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/roles?role=${encodeURIComponent(selectedRole)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset permissions');
      setPermissions(data.permissions || []);
      showToast(`Reset ${selectedRole.replace(/_/g, ' ')} to built-in defaults`, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#F2545B]" />
            Role &amp; Permission Matrix (DB-Persisted)
          </CardTitle>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Fine-tune VIEW, CREATE, EDIT, DELETE, and APPROVE privileges per module for each institutional role
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-bold text-[#14142B]"
          >
            {ROLES_LIST.map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <Button size="sm" variant="outline" isLoading={saving} leftIcon={<RotateCcw className="w-3.5 h-3.5" />} onClick={handleReset}>
            Reset Defaults
          </Button>
          <Button size="sm" variant="primary" isLoading={saving} leftIcon={<Save className="w-3.5 h-3.5" />} onClick={handleSave}>
            Save Matrix
          </Button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton columns={6} rows={8} />
      ) : (
        <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white z-10">
              <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                <th className="p-3 font-semibold">Module</th>
                {['canView', 'canCreate', 'canEdit', 'canDelete', 'canApprove'].map((col) => (
                  <th key={col} className="p-3 font-semibold text-center uppercase text-[11px]">
                    {col.replace('can', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F6FA]">
              {permissions.map((p) => (
                <tr key={p.module} className={p.isOverridden ? 'bg-[#FFF0F1]/30' : 'hover:bg-[#FAFBFD]'}>
                  <td className="p-2.5 font-semibold text-[#14142B]">
                    {p.module.replace(/_/g, ' ')}
                    {p.isOverridden && (
                      <Badge variant="amber" size="xs" className="ml-2">Custom</Badge>
                    )}
                  </td>
                  {['canView', 'canCreate', 'canEdit', 'canDelete', 'canApprove'].map((field) => (
                    <td key={field} className="p-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(p[field])}
                        onChange={() => toggleFlag(p.module, field)}
                        className="w-4 h-4 accent-[#F2545B] cursor-pointer"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

// =========================================================================
// 3. ACADEMIC YEARS & DEPARTMENTS PANEL (/api/v1/academic-years & /departments)
// =========================================================================
export const AcademicYearsDepartmentsPanel: React.FC = () => {
  const [years, setYears] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [hierarchyTotals, setHierarchyTotals] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [yearModal, setYearModal] = useState(false);
  const [deptModal, setDeptModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [yearForm, setYearForm] = useState({ name: '2027-2028', startDate: '2027-04-01', endDate: '2028-03-31', isCurrent: false });
  const [deptForm, setDeptForm] = useState({ name: '', code: '', headName: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [yRes, dRes, hRes] = await Promise.all([
        fetch('/api/v1/academic-years', { cache: 'no-store' }),
        fetch('/api/v1/departments', { cache: 'no-store' }),
        fetch('/api/v1/hierarchy', { cache: 'no-store' }),
      ]);
      if (yRes.ok) setYears((await yRes.json()).academicYears || []);
      if (dRes.ok) setDepartments((await dRes.json()).departments || []);
      if (hRes.ok) setHierarchyTotals((await hRes.json()).totals || null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/academic-years', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(yearForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create academic year');
      showToast(`Created academic year ${data.academicYear.name}`, 'success');
      setYearModal(false);
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleYearAction = async (id: string, action: 'SET_CURRENT' | 'LOCK' | 'UNLOCK') => {
    try {
      const res = await fetch('/api/v1/academic-years', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      showToast(`Academic year updated (${action.replace('_', ' ')})`, 'success');
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deptForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add department');
      showToast(`Department "${data.department.name}" added`, 'success');
      setDeptModal(false);
      setDeptForm({ name: '', code: '', headName: '' });
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveDept = async (dept: any) => {
    try {
      const res = await fetch(`/api/v1/departments?id=${encodeURIComponent(dept.id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Archive failed');
      showToast(`Archived department "${dept.name}"`, 'success');
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <TableSkeleton columns={4} rows={5} />;

  return (
    <div className="space-y-5">
      {hierarchyTotals && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
          {[
            { label: 'Branches', val: hierarchyTotals.branches },
            { label: 'Academic Years', val: hierarchyTotals.academicYears },
            { label: 'Departments', val: hierarchyTotals.departments },
            { label: 'Classes (LKG–12)', val: hierarchyTotals.classes },
            { label: 'Sections', val: hierarchyTotals.sections },
            { label: 'Subjects', val: hierarchyTotals.subjects },
          ].map((k) => (
            <Card key={k.label} className="p-3">
              <p className="text-[11px] font-semibold text-[#6B7280]">{k.label}</p>
              <p className="text-xl font-black text-[#14142B] mt-0.5">{k.val}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Academic Years */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#F2545B]" />
              Academic Years &amp; Sessions
            </CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Atomically switch active sessions or lock historical years to prevent accidental edits
            </p>
          </div>
          <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setYearModal(true)}>
            Add Academic Year
          </Button>
        </div>

        <div className="space-y-2.5">
          {years.map((y) => (
            <div
              key={y.id}
              className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                y.isCurrent ? 'bg-[#E7F8EE]/50 border-[#A7E6BE]' : 'bg-[#FAFBFD] border-[#ECEEF4]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#14142B]">{y.name}</span>
                  {y.isCurrent && <Badge variant="success" size="xs">Current Active</Badge>}
                  {y.isLocked && <Badge variant="danger" size="xs">Locked</Badge>}
                </div>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {formatDate(y.startDate)} → {formatDate(y.endDate)} • {y._count?.enrollments ?? 0} enrollments • {y._count?.timetables ?? 0} timetables
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!y.isCurrent && !y.isLocked && (
                  <Button size="sm" variant="primary" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => handleYearAction(y.id, 'SET_CURRENT')}>
                    Set Current
                  </Button>
                )}
                {!y.isCurrent && !y.isLocked && (
                  <Button size="sm" variant="outline" leftIcon={<Lock className="w-3.5 h-3.5" />} onClick={() => handleYearAction(y.id, 'LOCK')}>
                    Lock
                  </Button>
                )}
                {y.isLocked && (
                  <Button size="sm" variant="outline" leftIcon={<Unlock className="w-3.5 h-3.5" />} onClick={() => handleYearAction(y.id, 'UNLOCK')}>
                    Unlock
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Departments */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#F2545B]" />
              Institutional Departments ({departments.length})
            </CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">Academic &amp; administrative departments linked to teachers, staff, and assets</p>
          </div>
          <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setDeptModal(true)}>
            Add Department
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {departments.map((d) => (
            <div key={d.id} className="p-3.5 rounded-2xl border border-[#ECEEF4] bg-white flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-xs text-[#14142B]">
                  {d.name} {d.code ? <span className="font-mono text-[#F2545B]">({d.code})</span> : null}
                </p>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  {d._count?.teachers ?? 0} teachers • {d._count?.staffProfiles ?? 0} staff{d.headName ? ` • HOD: ${d.headName}` : ''}
                </p>
              </div>
              <Button size="sm" variant="danger" onClick={() => handleArchiveDept(d)} leftIcon={<Trash2 className="w-3 h-3" />}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <Modal isOpen={yearModal} onClose={() => setYearModal(false)} title="Add Academic Year">
        <form onSubmit={handleCreateYear} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Session Name *</label>
            <input required placeholder="2027-2028" value={yearForm.name} onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Start Date *</label>
              <input type="date" required value={yearForm.startDate} onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>End Date *</label>
              <input type="date" required value={yearForm.endDate} onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-[#14142B]">
            <input type="checkbox" checked={yearForm.isCurrent} onChange={(e) => setYearForm({ ...yearForm, isCurrent: e.target.checked })} className="accent-[#F2545B]" />
            Set immediately as Active Current Session
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setYearModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Create Year</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={deptModal} onClose={() => setDeptModal(false)} title="Add Department">
        <form onSubmit={handleCreateDept} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Department Name *</label>
            <input required placeholder="e.g., Mathematics & Sciences" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Code</label>
              <input placeholder="e.g., SCI" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Head of Department</label>
              <input placeholder="Optional HOD Name" value={deptForm.headName} onChange={(e) => setDeptForm({ ...deptForm, headName: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setDeptModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Add Department</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// =========================================================================
// 4. SECURITY, PASSWORD & ACTIVE SESSIONS PANEL (/api/auth/password & /sessions)
// =========================================================================
export const SecuritySessionsPanel: React.FC = () => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/sessions?scope=mine', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setSessions(data.sessions || []);
        setCurrentSessionId(data.currentSessionId || null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showToast('New password and confirmation do not match.', 'error');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: pwdForm.currentPassword,
          newPassword: pwdForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not change password');
      showToast(data.message || 'Password updated successfully!', 'success');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await loadSessions();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  const revokeSession = async (sessionId?: string) => {
    const url = sessionId
      ? `/api/auth/sessions?sessionId=${encodeURIComponent(sessionId)}`
      : '/api/auth/sessions?allOthers=1';
    const res = await fetch(url, { method: 'DELETE' });
    if (res.ok) {
      showToast(sessionId ? 'Session revoked' : 'All other sessions revoked', 'success');
      await loadSessions();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Card className="p-5 space-y-4">
        <CardHeader className="p-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#F2545B]" />
              Rotate Account Password
            </CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Changing your password atomically revokes all other active sessions
            </p>
          </div>
        </CardHeader>
        <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Current Password *</label>
            <input type="password" required value={pwdForm.currentPassword} onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div>
            <label className={FORM_STYLES.label}>New Password * (8+ chars, letter + number)</label>
            <input type="password" required minLength={8} value={pwdForm.newPassword} onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Confirm New Password *</label>
            <input type="password" required minLength={8} value={pwdForm.confirmPassword} onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <Button type="submit" variant="primary" size="sm" isLoading={savingPwd} leftIcon={<Save className="w-3.5 h-3.5" />}>
            Update Password
          </Button>
        </form>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle>Active Login Sessions</CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">Server-verified JWT sessions tracked in MySQL</p>
          </div>
          <Button size="sm" variant="danger" leftIcon={<LogOut className="w-3.5 h-3.5" />} onClick={() => revokeSession()}>
            Sign Out Others
          </Button>
        </div>

        {loading ? (
          <TableSkeleton columns={3} rows={4} />
        ) : (
          <div className="space-y-2 max-h-[320px] overflow-y-auto text-xs">
            {sessions.slice(0, 12).map((s) => (
              <div key={s.id} className="p-3 rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#14142B]">{s.deviceLabel}</span>
                    {s.id === currentSessionId && <Badge variant="success" size="xs">Current</Badge>}
                    {!s.isActive && <Badge variant="slate" size="xs">Revoked</Badge>}
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    IP: {s.ipAddress} • {formatDate(s.createdAt)}
                  </p>
                </div>
                {s.isActive && s.id !== currentSessionId && (
                  <Button size="sm" variant="outline" onClick={() => revokeSession(s.id)}>
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

// =========================================================================
// 5. SYSTEM CONFIG & DOCUMENT REFERENCES PANEL (/api/v1/system-config & /documents)
// =========================================================================
export const SystemConfigDocumentsPanel: React.FC = () => {
  const [configs, setConfigs] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cfgForm, setCfgForm] = useState({ category: 'ACADEMIC', configKey: '', configValue: '', dataType: 'STRING', description: '' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, dRes] = await Promise.all([
        fetch('/api/v1/system-config', { cache: 'no-store' }),
        fetch('/api/v1/documents', { cache: 'no-store' }),
      ]);
      if (cRes.ok) setConfigs((await cRes.json()).configs || []);
      if (dRes.ok) setDocuments((await dRes.json()).documents || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/system-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfgForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save config');
      showToast(`Saved config ${data.config.configKey}`, 'success');
      setCfgForm({ category: 'ACADEMIC', configKey: '', configValue: '', dataType: 'STRING', description: '' });
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileBase64: reader.result,
            filename: file.name,
            title: file.name,
            entityType: 'SCHOOL',
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        showToast(`Uploaded "${file.name}" & registered DocumentReference`, 'success');
        await loadData();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  if (loading) return <TableSkeleton columns={4} rows={5} />;

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-[#F2545B]" />
              Institution System Configurations
            </CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">Key-value operational parameters scoped to your institution</p>
          </div>
          <Button size="sm" variant="outline" onClick={loadData} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>Refresh</Button>
        </div>

        <form onSubmit={handleSaveConfig} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs bg-[#FAFBFD] p-3.5 rounded-2xl border border-[#ECEEF4]">
          <input required placeholder="CONFIG_KEY" value={cfgForm.configKey} onChange={(e) => setCfgForm({ ...cfgForm, configKey: e.target.value })} className={FORM_STYLES.input} />
          <input required placeholder="Value" value={cfgForm.configValue} onChange={(e) => setCfgForm({ ...cfgForm, configValue: e.target.value })} className={FORM_STYLES.input} />
          <select value={cfgForm.category} onChange={(e) => setCfgForm({ ...cfgForm, category: e.target.value })} className={FORM_STYLES.input}>
            <option value="GENERAL">GENERAL</option>
            <option value="ACADEMIC">ACADEMIC</option>
            <option value="ATTENDANCE">ATTENDANCE</option>
            <option value="FINANCE">FINANCE</option>
            <option value="SECURITY">SECURITY</option>
          </select>
          <input placeholder="Description" value={cfgForm.description} onChange={(e) => setCfgForm({ ...cfgForm, description: e.target.value })} className={FORM_STYLES.input} />
          <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Key</Button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                <th className="p-2.5 font-semibold">Key</th>
                <th className="p-2.5 font-semibold">Category</th>
                <th className="p-2.5 font-semibold">Value</th>
                <th className="p-2.5 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F6FA]">
              {configs.map((c) => (
                <tr key={c.configKey}>
                  <td className="p-2.5 font-mono font-bold text-[#14142B]">{c.configKey}</td>
                  <td className="p-2.5"><Badge variant="slate" size="xs">{c.category}</Badge></td>
                  <td className="p-2.5 font-semibold text-[#F2545B]">{c.configValue}</td>
                  <td className="p-2.5 text-[#6B7280]">{c.description || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#F2545B]" />
              Document Reference Vault ({documents.length})
            </CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">SHA-256 checksummed institutional files stored via SecureStorageService</p>
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F2545B] text-white text-xs font-semibold cursor-pointer hover:bg-[#D93D44]">
            <Upload className="w-3.5 h-3.5" />
            Upload Document
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {documents.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
            No document references uploaded yet. Use <strong>Upload Document</strong> to test checksummed storage.
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            {documents.map((doc) => (
              <div key={doc.id} className="p-3 rounded-xl border border-[#ECEEF4] flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#14142B]">{doc.title}</p>
                  <p className="text-[11px] text-[#6B7280]">
                    {doc.entityType} • {doc.mimeType} • {(doc.sizeBytes / 1024).toFixed(1)} KB • {formatDate(doc.createdAt)}
                  </p>
                </div>
                <a href={doc.storageUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#F2545B] hover:underline">
                  Open File
                </a>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
