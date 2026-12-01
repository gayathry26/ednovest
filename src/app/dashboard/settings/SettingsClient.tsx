'use client';

import React, { useState } from 'react';
import {
  Settings,
  Building,
  ShieldCheck,
  Calendar,
  Save,
  CheckCircle2,
  Users,
  KeyRound,
  SlidersHorizontal,
} from 'lucide-react';
import { Tabs, TabItem } from '@/components/ui/Tabs';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ModuleHubBanner } from '@/components/ui/ModuleHubBanner';
import { Illustration } from '@/components/ui/Illustration';
import { useModuleAction } from '@/lib/useModuleAction';
import {
  UserManagementPanel,
  RolesPermissionsPanel,
  AcademicYearsDepartmentsPanel,
  SecuritySessionsPanel,
  SystemConfigDocumentsPanel,
} from '@/components/settings/FoundationAdminPanels';

export const SettingsClient: React.FC<{ school: any; branches?: any[] }> = ({
  school,
  branches = [],
}) => {
  const [activeTab, setActiveTab] = useState('school');
  const [formData, setFormData] = useState({
    name: school?.name || 'Edvonest Model International Academy',
    affiliationNo: school?.affiliationNo || 'CBSE/AFF/2026/89410',
    board: school?.board || 'CBSE',
    email: school?.email || 'contact@edvonest-academy.edu.in',
    phone: school?.phone || '+91 11 4982 3000',
    address: school?.address || 'Plot 12, Institutional Area, Sector 62',
    city: school?.city || 'Noida',
    state: school?.state || 'Uttar Pradesh',
    pincode: school?.pincode || '201309',
    currencySymbol: '₹',
    currencyCode: 'INR',
    attendanceThreshold: 75.0,
  });
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Synchronize feature card clicks & URL params
  useModuleAction({
    onTab: (tab) => {
      if (tab === 'profile' || tab === 'branding' || tab === 'school' || tab === 'general' || tab === 'default') {
        setActiveTab('school');
      }
      if (tab === 'academic' || tab === 'years') setActiveTab('academic');
      if (tab === 'users') setActiveTab('users');
      if (tab === 'roles' || tab === 'permissions') setActiveTab('roles');
      if (tab === 'security' || tab === 'sessions') setActiveTab('security');
      if (tab === 'config' || tab === 'documents' || tab === 'financial' || tab === 'notifications') {
        setActiveTab('config');
      }
    },
  });

  const tabs: TabItem[] = [
    { id: 'school', label: 'Institution Profile', icon: <Building className="w-4 h-4" /> },
    { id: 'academic', label: 'Academic Years & Depts', icon: <Calendar className="w-4 h-4" /> },
    { id: 'users', label: 'User Management', icon: <Users className="w-4 h-4" /> },
    { id: 'roles', label: 'Roles & Permissions', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'security', label: 'Password & Sessions', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'config', label: 'System Config & Docs', icon: <SlidersHorizontal className="w-4 h-4" /> },
  ];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update settings');
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to persist settings');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Feature Navigation Cards (CampusCorpo Inspired) */}
      <ModuleHubBanner moduleId="settings" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#F2545B]" />
            <span>School Configuration &amp; Global Settings</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Institutional profile, board affiliation parameters, grading criteria, and payment integrations.
          </p>
        </div>

        {saveSuccess && (
          <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4" /> Settings Updated Successfully
          </span>
        )}
      </div>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* ---------------------------------------------------- */}
      {/* TAB 1: SCHOOL PROFILE */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'school' && (
        <Card>
          <CardHeader>
            <CardTitle>Institutional Details &amp; Board Affiliation</CardTitle>
          </CardHeader>

          {/* Institutional Brand Header Card */}
          <div className="mx-6 mb-5 flex flex-col sm:flex-row items-center gap-4 p-4 bg-gradient-to-r from-emerald-50/70 to-slate-50 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <Illustration variant="campus-welcome" size={68} />
            <div className="text-center sm:text-left flex-1">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h3 className="text-sm font-bold text-[#14142B]">{formData.name}</h3>
                <Badge variant="blue" size="xs">{formData.board} Accredited</Badge>
              </div>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Affiliation: <span className="font-mono font-semibold text-[#F2545B]">{formData.affiliationNo}</span> • EdvoNest Unified School OS
              </p>
              <p className="text-xs text-teal-600 dark:text-teal-400 font-semibold mt-1">
                Learn • Grow • Succeed
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">School Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Affiliation Number (CBSE/ICSE) *</label>
                <input
                  type="text"
                  required
                  value={formData.affiliationNo}
                  onChange={(e) => setFormData({ ...formData, affiliationNo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Education Board</label>
                <select
                  value={formData.board}
                  onChange={(e) => setFormData({ ...formData, board: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 bg-white"
                >
                  <option value="CBSE">CBSE (Central Board of Secondary Education)</option>
                  <option value="ICSE">CISCE / ICSE</option>
                  <option value="STATE">State Education Board</option>
                  <option value="IB">International Baccalaureate (IB)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Phone</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Campus Address</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">City &amp; State</label>
                <input
                  type="text"
                  value={`${formData.city}, ${formData.state}`}
                  readOnly
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pincode</label>
                <input
                  type="text"
                  value={formData.pincode}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 font-mono"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-semibold">
                {error}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <Button type="submit" variant="primary" size="md" isLoading={loading} leftIcon={<Save className="w-4 h-4" />}>
                Save School Configuration
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* TAB 2: ACADEMIC YEARS, DEPARTMENTS & HIERARCHY */}
      {activeTab === 'academic' && <AcademicYearsDepartmentsPanel />}

      {/* TAB 3: USER MANAGEMENT */}
      {activeTab === 'users' && <UserManagementPanel branches={branches} />}

      {/* TAB 4: ROLES & PERMISSIONS MATRIX */}
      {activeTab === 'roles' && <RolesPermissionsPanel />}

      {/* TAB 5: PASSWORD & ACTIVE SESSIONS */}
      {activeTab === 'security' && <SecuritySessionsPanel />}

      {/* TAB 6: SYSTEM CONFIG & DOCUMENT REFERENCES */}
      {activeTab === 'config' && <SystemConfigDocumentsPanel />}
    </div>
  );
};
