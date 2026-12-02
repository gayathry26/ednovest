'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  ShieldCheck,
  Users,
  History,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Check,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  Lock,
} from 'lucide-react';
import { useRbac } from './RbacProvider';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { MATRIX_ACTIONS, MATRIX_MODULES, MATRIX_ROLES, RbacAction } from '@/lib/rbac-types';

interface RoleRecord {
  id: string;
  roleCode: string;
  roleName: string;
  description: string | null;
  isSystemRole: boolean;
  status: string;
  extraAssignedCount: number;
  permissions: string[];
}

interface PermissionItem {
  id: string;
  permissionCode: string;
  moduleName: string;
  action: string;
  description: string | null;
}

interface UserItem {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  extraRoles: Array<{ id: string; roleId: string; roleCode: string; roleName: string }>;
  overrides: Array<{
    id: string;
    permissionCode: string;
    moduleName: string;
    description: string | null;
    isAllowed: boolean;
    reason: string | null;
    updatedAt: string;
  }>;
}

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  createdAt: string;
  actorName: string;
  actorRole: string;
}

interface MatrixApiResponse {
  schoolId: string;
  roles: RoleRecord[];
  rolePermissionMap: Record<string, string[]>;
  allPermissions: PermissionItem[];
  users: UserItem[];
  auditLogs: AuditItem[];
}

export const RolePermissionManagerClient: React.FC = () => {
  const { refreshRbac, can } = useRbac();
  const [data, setData] = useState<MatrixApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'matrix' | 'comparison' | 'overrides' | 'assignments' | 'audit'>('matrix');

  // Matrix editor state
  const [selectedRoleCode, setSelectedRoleCode] = useState<string>('TEACHER');
  const [draftPerms, setDraftPerms] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // User overrides state
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [overridePermCode, setOverridePermCode] = useState('');
  const [overrideMode, setOverrideMode] = useState<'ALLOW' | 'DENY'>('ALLOW');
  const [overrideReason, setOverrideReason] = useState('');

  // Multi-role assignment state
  const [assignRoleCode, setAssignRoleCode] = useState('CLASS_TEACHER');

  // Toast/alert state
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/rbac/matrix', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load RBAC matrix');
      setData(json);
      const perms = json.rolePermissionMap?.[selectedRoleCode] || [];
      setDraftPerms(new Set(perms));
      setDirty(false);
      if (!selectedUserId && json.users?.length > 0) {
        const defaultUser =
          json.users.find((u: UserItem) => u.role === 'TEACHER') || json.users[0];
        setSelectedUserId(defaultUser.id);
      }
      if (!overridePermCode && json.allPermissions?.length > 0) {
        setOverridePermCode(json.allPermissions[0].permissionCode);
      }
    } catch (e: unknown) {
      showToast('error', e instanceof Error ? e.message : 'Failed to load RBAC data');
    } finally {
      setLoading(false);
    }
  }, [selectedRoleCode]);

  useEffect(() => {
    loadMatrix();
  }, []);

  const handleSelectRole = (code: string) => {
    setSelectedRoleCode(code);
    const perms = data?.rolePermissionMap?.[code] || [];
    setDraftPerms(new Set(perms));
    setDirty(false);
  };

  const togglePermission = (code: string) => {
    setDraftPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
    setDirty(true);
  };

  const toggleEntireModule = (moduleKey: string) => {
    const codes = MATRIX_ACTIONS.map((a) => `${moduleKey}.${a}`);
    const allChecked = codes.every((c) => draftPerms.has(c));
    setDraftPerms((prev) => {
      const next = new Set(prev);
      for (const c of codes) {
        if (allChecked) next.delete(c);
        else next.add(c);
      }
      return next;
    });
    setDirty(true);
  };

  const handleSaveMatrix = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/v1/rbac/matrix', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleCode: selectedRoleCode,
          permissions: Array.from(draftPerms),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save permissions');
      showToast('success', `Saved ${json.permissions.length} permissions for ${selectedRoleCode}. Cache invalidated.`);
      await loadMatrix();
      await refreshRbac();
    } catch (e: unknown) {
      showToast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/v1/rbac/matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RESET_ROLE_DEFAULTS', roleCode: selectedRoleCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to reset role');
      setResetConfirmOpen(false);
      showToast('success', `Reset ${selectedRoleCode} permissions back to enterprise defaults.`);
      await loadMatrix();
      await refreshRbac();
    } catch (e: unknown) {
      showToast('error', e instanceof Error ? e.message : 'Reset failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSetOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !overridePermCode) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v1/rbac/matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SET_USER_OVERRIDE',
          userId: selectedUserId,
          permissionCode: overridePermCode,
          mode: overrideMode,
          reason: overrideReason || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save user override');
      setOverrideReason('');
      showToast('success', `User override (${overrideMode}: ${overridePermCode}) saved and applied immediately.`);
      await loadMatrix();
      await refreshRbac();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save override');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveOverride = async (userId: string, permissionCode: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/v1/rbac/matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SET_USER_OVERRIDE',
          userId,
          permissionCode,
          mode: 'REMOVE',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to remove override');
      showToast('success', `Removed override for ${permissionCode}.`);
      await loadMatrix();
      await refreshRbac();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Failed to remove override');
    } finally {
      setSaving(false);
    }
  };

  const handleUserRoleAction = async (
    action: 'ASSIGN_USER_ROLE' | 'REMOVE_USER_ROLE',
    userId: string,
    roleCode: string
  ) => {
    setSaving(true);
    try {
      const res = await fetch('/api/v1/rbac/matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, userId, roleCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update role assignment');
      showToast(
        'success',
        action === 'ASSIGN_USER_ROLE'
          ? `Assigned secondary role ${roleCode}.`
          : `Removed secondary role ${roleCode}.`
      );
      await loadMatrix();
      await refreshRbac();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Role update failed');
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!data?.users) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [data, userSearch]);

  const selectedUser = useMemo(() => {
    return data?.users.find((u) => u.id === selectedUserId) || null;
  }, [data, selectedUserId]);

  const granularPermissions = useMemo(() => {
    if (!data?.allPermissions) return [];
    const matrixSet = new Set<string>();
    for (const m of MATRIX_MODULES) {
      for (const a of MATRIX_ACTIONS) matrixSet.add(`${m.key}.${a}`);
    }
    return data.allPermissions.filter((p) => !matrixSet.has(p.permissionCode));
  }, [data]);

  const canEdit = can('roles.edit');

  if (loading && !data) {
    return (
      <div className="bg-white rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm text-[#6B7280]">
        <Loader2 className="w-5 h-5 animate-spin text-[#F2545B]" />
        Loading Enterprise RBAC Matrix...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-[24px] p-6 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF0F1] text-[#F2545B]">
              <KeyRound className="w-3.5 h-3.5" />
              Enterprise RBAC Engine
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#15803D]">
              <Lock className="w-3 h-3" />
              3-Level Server Enforced
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">
            Roles & Permission Matrix
          </h1>
          <p className="text-sm text-[#6B7280]">
            Configure role-based module access across 12 ERP modules × 6 actions, manage individual user overrides, and inspect access audit logs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'matrix', label: 'Role Matrix Editor', icon: ShieldCheck },
            { id: 'comparison', label: '6-Role Overview', icon: KeyRound },
            { id: 'overrides', label: 'User Overrides', icon: Users },
            { id: 'assignments', label: 'Multi-Role Users', icon: Plus },
            { id: 'audit', label: 'RBAC Audit Log', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                    : 'bg-[#F5F6FA] text-[#6B7280] hover:text-[#14142B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-[#DCFCE7] text-[#15803D]'
              : 'bg-[#FFF0F1] text-[#E0434A] border border-[#FFE0E3]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* TAB 1: ROLE MATRIX EDITOR (12 Modules × 6 Actions per Role) */}
      {activeTab === 'matrix' && (
        <div className="space-y-5">
          {/* Role Selector Pills + Actions */}
          <div className="bg-white rounded-[24px] p-5 border border-[#F0F2F7] shadow-[0_4px_18px_rgba(20,20,43,0.03)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {MATRIX_ROLES.map((r) => {
                const selected = selectedRoleCode === r.code;
                const count = data?.rolePermissionMap?.[r.code]?.length ?? 0;
                return (
                  <button
                    key={r.code}
                    onClick={() => handleSelectRole(r.code)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                      selected
                        ? 'bg-[#14142B] text-white shadow-sm'
                        : 'bg-[#F5F6FA] text-[#6B7280] hover:text-[#14142B]'
                    }`}
                  >
                    <span>{r.label}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        selected ? 'bg-white/20 text-white' : 'bg-white text-[#6B7280]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {canEdit && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setResetConfirmOpen(true)}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#6B7280] hover:text-[#14142B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
                <button
                  onClick={handleSaveMatrix}
                  disabled={saving || !dirty}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] transition-all cursor-pointer disabled:opacity-45"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {dirty ? 'Save Role Permissions' : 'Saved'}
                </button>
              </div>
            )}
          </div>

          {/* 12 Modules × 6 Actions Table */}
          <div className="bg-white rounded-[24px] border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F0F2F7] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#14142B]">
                  Core Module Matrix — {MATRIX_ROLES.find((r) => r.code === selectedRoleCode)?.label || selectedRoleCode}
                </h2>
                <p className="text-xs text-[#6B7280]">
                  12 core modules × 6 actions (View, Create, Edit, Delete, Approve, Export). Changes invalidate active caches immediately.
                </p>
              </div>
              {dirty && (
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  Unsaved Changes
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFC] border-b border-[#F0F2F7] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    <th className="py-3.5 px-6">Module</th>
                    {MATRIX_ACTIONS.map((act) => (
                      <th key={act} className="py-3.5 px-3 text-center">
                        {act}
                      </th>
                    ))}
                    <th className="py-3.5 px-4 text-center">All</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F2F7] text-sm">
                  {MATRIX_MODULES.map((mod) => {
                    const allChecked = MATRIX_ACTIONS.every((a) => draftPerms.has(`${mod.key}.${a}`));
                    return (
                      <tr key={mod.key} className="hover:bg-[#FAFBFD] transition-colors">
                        <td className="py-3.5 px-6">
                          <p className="font-semibold text-[#14142B] text-xs">{mod.label}</p>
                          <p className="text-[11px] text-[#6B7280]">{mod.description}</p>
                        </td>
                        {MATRIX_ACTIONS.map((act: RbacAction) => {
                          const code = `${mod.key}.${act}`;
                          const checked = draftPerms.has(code);
                          return (
                            <td key={code} className="py-3.5 px-3 text-center">
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => togglePermission(code)}
                                aria-label={`Toggle ${code}`}
                                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer ${
                                  checked
                                    ? 'bg-[#F2545B] text-white shadow-xs'
                                    : 'bg-[#F5F6FA] text-[#CBD5E1] hover:bg-[#ECEEF4]'
                                }`}
                              >
                                {checked ? <Check className="w-4 h-4 stroke-[2.5]" /> : <X className="w-3.5 h-3.5" />}
                              </button>
                            </td>
                          );
                        })}
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleEntireModule(mod.key)}
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                              allChecked
                                ? 'bg-[#14142B] text-white'
                                : 'bg-[#F5F6FA] text-[#6B7280] hover:bg-[#ECEEF4]'
                            }`}
                          >
                            {allChecked ? 'Full' : 'Toggle'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Granular Teaching & Platform Permissions */}
          <div className="bg-white rounded-[24px] p-6 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#14142B]">
                Granular Workspace & Feature Permissions ({selectedRoleCode})
              </h3>
              <p className="text-xs text-[#6B7280]">
                Fine-grained controls for Teaching modules (My Classes, My Timetable, My Subjects, Study Materials, Lesson Plans), Marks workflow, Campus & Administration.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {granularPermissions.map((p) => {
                const checked = draftPerms.has(p.permissionCode);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => togglePermission(p.permissionCode)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      checked
                        ? 'bg-[#FFF0F1] border-[#F2545B]/40 text-[#14142B]'
                        : 'bg-[#FAFBFD] border-[#F0F2F7] text-[#6B7280] hover:border-[#D1D5DB]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold truncate">{p.permissionCode}</p>
                      <p className="text-[11px] text-[#6B7280] truncate mt-0.5">
                        {p.description || p.moduleName}
                      </p>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full shrink-0 inline-flex items-center justify-center ${
                        checked ? 'bg-[#F2545B] text-white' : 'bg-[#ECEEF4] text-[#94A3B8]'
                      }`}
                    >
                      {checked ? <Check className="w-3.5 h-3.5" /> : <X className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 6-ROLE SIDE-BY-SIDE COMPARISON */}
      {activeTab === 'comparison' && (
        <div className="bg-white rounded-[24px] border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F0F2F7]">
            <h2 className="text-base font-bold text-[#14142B]">
              12 Modules × 6 Roles Effective Access Overview
            </h2>
            <p className="text-xs text-[#6B7280]">
              Shows active actions (`V C E D A X`) enabled for each role directly from the MySQL RBAC tables.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F9FAFC] border-b border-[#F0F2F7] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                  <th className="py-3.5 px-6">Module</th>
                  {MATRIX_ROLES.map((r) => (
                    <th key={r.code} className="py-3.5 px-3 text-center">
                      {r.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7] text-xs">
                {MATRIX_MODULES.map((mod) => (
                  <tr key={mod.key} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-6 font-semibold text-[#14142B]">{mod.label}</td>
                    {MATRIX_ROLES.map((r) => {
                      const rolePerms = new Set(data?.rolePermissionMap?.[r.code] || []);
                      const enabled = MATRIX_ACTIONS.filter((a) => rolePerms.has(`${mod.key}.${a}`));
                      const letters = enabled.map((a) =>
                        a === 'export' ? 'X' : a.charAt(0).toUpperCase()
                      );
                      return (
                        <td key={r.code} className="py-3 px-3 text-center">
                          {letters.length === 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded-full bg-[#F5F6FA] text-[#94A3B8] font-medium text-[10.5px]">
                              No Access
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B] font-mono font-bold text-[10.5px]">
                              {letters.join(' ')}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: USER PERMISSION OVERRIDES */}
      {activeTab === 'overrides' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white rounded-[24px] p-5 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter staff or user..."
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F5F6FA] text-xs outline-none focus:ring-2 focus:ring-[#F2545B]"
              />
            </div>
            <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
              {filteredUsers.map((u) => {
                const active = u.id === selectedUserId;
                return (
                  <button
                    key={u.id}
                    onClick={() => setSelectedUserId(u.id)}
                    className={`w-full text-left p-3 rounded-2xl transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#FFF0F1] border border-[#F2545B]/40'
                        : 'bg-[#FAFBFD] hover:bg-[#F5F6FA]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#14142B] truncate">{u.name}</p>
                      <p className="text-[11px] text-[#6B7280] truncate">{u.email}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-[#6B7280] border border-[#ECEEF4]">
                        {u.role}
                      </span>
                    </div>
                    {u.overrides.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F2545B] text-white shrink-0">
                        {u.overrides.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white rounded-[24px] p-6 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] space-y-5">
            {selectedUser ? (
              <>
                <div className="flex items-center justify-between border-b border-[#F0F2F7] pb-4">
                  <div>
                    <h3 className="text-base font-bold text-[#14142B]">{selectedUser.name}</h3>
                    <p className="text-xs text-[#6B7280]">
                      {selectedUser.email} • Primary Role: <strong>{selectedUser.role}</strong>
                    </p>
                  </div>
                </div>

                {canEdit && (
                  <form onSubmit={handleSetOverride} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-[#F9FAFC] p-4 rounded-2xl">
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                        Permission Code
                      </label>
                      <select
                        value={overridePermCode}
                        onChange={(e) => setOverridePermCode(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-mono"
                      >
                        {data?.allPermissions.map((p) => (
                          <option key={p.id} value={p.permissionCode}>
                            {p.permissionCode} — {p.description || p.moduleName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                        Effect
                      </label>
                      <select
                        value={overrideMode}
                        onChange={(e) => setOverrideMode(e.target.value as 'ALLOW' | 'DENY')}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold"
                      >
                        <option value="ALLOW">Grant (Allow)</option>
                        <option value="DENY">Revoke (Deny)</option>
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                        Reason (Audit)
                      </label>
                      <input
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="e.g. Exam coordinator"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="w-full py-2 px-3 rounded-xl bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Apply
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                    Active User Overrides ({selectedUser.overrides.length})
                  </h4>
                  {selectedUser.overrides.length === 0 ? (
                    <p className="text-xs text-[#94A3B8] py-6 text-center bg-[#FAFBFD] rounded-2xl">
                      No individual overrides set. This user inherits all permissions strictly from their assigned role(s).
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedUser.overrides.map((ov) => (
                        <div
                          key={ov.id}
                          className="p-3.5 rounded-2xl border border-[#F0F2F7] flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  ov.isAllowed
                                    ? 'bg-[#DCFCE7] text-[#15803D]'
                                    : 'bg-[#FFF0F1] text-[#E0434A]'
                                }`}
                              >
                                {ov.isAllowed ? 'ALLOW' : 'DENY'}
                              </span>
                              <code className="text-xs font-mono font-bold text-[#14142B]">
                                {ov.permissionCode}
                              </code>
                            </div>
                            {ov.reason && (
                              <p className="text-[11px] text-[#6B7280] mt-1">Reason: {ov.reason}</p>
                            )}
                          </div>
                          {canEdit && (
                            <button
                              onClick={() => handleRemoveOverride(selectedUser.id, ov.permissionCode)}
                              disabled={saving}
                              className="p-2 rounded-xl text-[#6B7280] hover:text-[#E0434A] hover:bg-[#FFF0F1] cursor-pointer"
                              title="Remove override"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-[#6B7280]">Select a user on the left to manage permission overrides.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MULTI-ROLE USER ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="bg-white rounded-[24px] p-6 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#14142B]">Secondary Role Assignments (`user_roles`)</h2>
              <p className="text-xs text-[#6B7280]">
                Grant additional institutional roles to staff (e.g., assign Class Advisor to a Subject Teacher). Last Super Admin protection is enforced.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={assignRoleCode}
                onChange={(e) => setAssignRoleCode(e.target.value)}
                className="px-3.5 py-2 rounded-full bg-[#F5F6FA] text-xs font-semibold text-[#14142B]"
              >
                {MATRIX_ROLES.map((r) => (
                  <option key={r.code} value={r.code}>
                    Role to assign: {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F9FAFC] border-b border-[#F0F2F7] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Primary Role</th>
                  <th className="py-3 px-4">Additional Roles</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {filteredUsers.slice(0, 30).map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#14142B]">{u.name}</p>
                      <p className="text-[11px] text-[#6B7280]">{u.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F5F6FA] font-bold text-[#14142B]">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {u.extraRoles.length === 0 ? (
                          <span className="text-[#94A3B8]">None</span>
                        ) : (
                          u.extraRoles.map((er) => (
                            <span
                              key={er.id}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B] font-semibold"
                            >
                              {er.roleName}
                              {canEdit && (
                                <button
                                  onClick={() => handleUserRoleAction('REMOVE_USER_ROLE', u.id, er.roleCode)}
                                  className="hover:text-[#14142B] cursor-pointer"
                                  title="Remove role"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canEdit && u.role !== assignRoleCode && (
                        <button
                          onClick={() => handleUserRoleAction('ASSIGN_USER_ROLE', u.id, assignRoleCode)}
                          disabled={saving}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#14142B] hover:bg-[#F2545B] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Add {MATRIX_ROLES.find((r) => r.code === assignRoleCode)?.label || assignRoleCode}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-[24px] border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F0F2F7]">
            <h2 className="text-base font-bold text-[#14142B]">RBAC Policy & Access Denial Audit Trail</h2>
            <p className="text-xs text-[#6B7280]">
              Recent role modifications, user overrides, and server-blocked unauthorized API access attempts.
            </p>
          </div>
          <div className="divide-y divide-[#F0F2F7]">
            {!data?.auditLogs?.length ? (
              <div className="p-10 text-center text-xs text-[#94A3B8]">No RBAC audit events recorded yet.</div>
            ) : (
              data.auditLogs.map((a) => (
                <div key={a.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          a.action === 'ACCESS_DENIED'
                            ? 'bg-[#FFF0F1] text-[#E0434A]'
                            : 'bg-[#DBEAFE] text-[#1D4ED8]'
                        }`}
                      >
                        {a.action}
                      </span>
                      <span className="font-semibold text-[#14142B]">{a.actorName}</span>
                      <span className="text-[#94A3B8]">({a.actorRole})</span>
                    </div>
                    {a.details && (
                      <p className="font-mono text-[11px] text-[#6B7280] break-all">{a.details}</p>
                    )}
                  </div>
                  <span className="text-[11px] text-[#94A3B8] shrink-0">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDefaults}
        title="Reset Role Permissions to Defaults?"
        message={`This will restore all module and granular permissions for ${selectedRoleCode} back to the baseline EdvoNest defaults and immediately invalidate cached permissions.`}
        confirmLabel="Reset Permissions"
        variant="warning"
        isLoading={saving}
      />
    </div>
  );
};
