'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Lock,
  Eye,
  Database,
  MonitorSmartphone,
  History,
  Plus,
  KeyRound,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

const CONSENT_PURPOSES = [
  'APAAR_ID',
  'AADHAAR_KYC',
  'PHOTO_MEDIA',
  'SMS_WHATSAPP',
  'HEALTH_RECORDS',
  'TRANSPORT_GPS',
];

export const SecurityPrivacyClient: React.FC = () => {
  const [activeTab, setActiveTab] = useState('consents');
  const [loading, setLoading] = useState(true);
  const [consents, setConsents] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [revealedPhones, setRevealedPhones] = useState<Record<string, string>>({});

  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [totpCode, setTotpCode] = useState('123456');
  const [submitting, setSubmitting] = useState(false);

  const [consentForm, setConsentForm] = useState({
    studentName: '',
    parentName: '',
    parentPhone: '+91 98401 23456',
    purpose: 'APAAR_ID',
    status: 'GRANTED',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/security');
      const data = await res.json();
      if (res.ok) {
        setConsents(data.consents || []);
        setPolicies(data.retentionPolicies || []);
        setSessions(data.sessions || []);
        setLoginHistory(data.loginHistory || []);
        setTwoFactorEnabled(Boolean(data.twoFactorEnabled));
      }
    } catch {
      showToast('Failed to load security data', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRevealPii = async (consentId: string) => {
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REVEAL_PII', consentId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reveal denied');
      setRevealedPhones((prev) => ({ ...prev, [consentId]: data.unmaskedPhone }));
      showToast('Unmasked phone revealed (logged in Audit Trail)', 'info');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleConsentStatus = async (id: string, status: string) => {
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UPDATE_CONSENT', id, status }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`Consent marked ${status}`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_CONSENT', ...consentForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not record consent');
      showToast('DPDP parental consent recorded', 'success');
      setConsentModalOpen(false);
      setConsentForm({ studentName: '', parentName: '', parentPhone: '+91 98401 23456', purpose: 'APAAR_ID', status: 'GRANTED', notes: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle2FA = async (enable: boolean) => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_2FA', enable, verificationCode: totpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update 2FA');
      setTwoFactorEnabled(data.twoFactorEnabled);
      showToast(enable ? 'Admin 2FA enabled (Sandbox TOTP)' : 'Admin 2FA disabled', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REVOKE_SESSION', sessionId }),
      });
      if (!res.ok) throw new Error('Could not revoke session');
      showToast('Device session revoked', 'info');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateRetention = async (policy: any, retentionDays: number) => {
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_RETENTION',
          moduleName: policy.moduleName,
          retentionDays,
          autoMaskFields: policy.autoMaskFields,
          autoArchive: policy.autoArchive,
        }),
      });
      if (!res.ok) throw new Error('Could not update policy');
      showToast(`Retention updated for ${policy.moduleName}`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const consentCols: Column<any>[] = [
    {
      key: 'studentName',
      header: 'Student & Parent',
      render: (r) => (
        <div>
          <p className="font-semibold text-[#14142B] text-sm">{r.studentName}</p>
          <p className="text-xs text-[#6B7280]">Parent: {r.parentName}</p>
        </div>
      ),
    },
    {
      key: 'purpose',
      header: 'DPDP Purpose',
      render: (r) => <Badge variant="cyan" size="xs">{r.purpose.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'maskedPhone',
      header: 'Masked PII (Phone / Aadhaar)',
      render: (r) => (
        <div className="space-y-0.5 text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="text-[#14142B]">
              {revealedPhones[r.id] || r.maskedPhone}
            </span>
            {!revealedPhones[r.id] && (
              <button
                type="button"
                onClick={() => handleRevealPii(r.id)}
                className="text-[#F2545B] hover:underline font-sans font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3 h-3" /> Reveal
              </button>
            )}
          </div>
          <p className="text-[#A0A4B0]">Aadhaar: {r.sampleMaskedAadhaar}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={r.status === 'GRANTED' ? 'success' : r.status === 'PENDING' ? 'pending' : 'danger'}
          size="xs"
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      sortable: false,
      render: (r) => (
        <div className="flex items-center gap-1.5">
          {r.status !== 'GRANTED' && (
            <Button size="xs" variant="soft" onClick={() => handleConsentStatus(r.id, 'GRANTED')}>
              Grant
            </Button>
          )}
          {r.status === 'GRANTED' && (
            <Button size="xs" variant="outline" onClick={() => handleConsentStatus(r.id, 'REVOKED')}>
              Revoke
            </Button>
          )}
        </div>
      ),
    },
  ];

  const loginCols: Column<any>[] = [
    { key: 'createdAt', header: 'Time', render: (r) => <span className="text-xs text-[#6B7280]">{formatDate(r.createdAt, 'dd MMM yyyy, hh:mm a')}</span> },
    { key: 'email', header: 'Account' },
    { key: 'deviceLabel', header: 'Device' },
    { key: 'ipAddress', header: 'IP Address', render: (r) => <span className="font-mono text-xs">{r.ipAddress}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge variant={r.status === 'SUCCESS' ? 'success' : 'danger'} size="xs">{r.status}</Badge>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Security &amp; DPDP Privacy</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Parental consent tracking (DPDP Act 2023), masked Aadhaar/phone controls, data retention policies, Admin 2FA, and active session governance.
          </p>
        </div>
        <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setConsentModalOpen(true)}>
          Record Consent
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard
          compact
          title="DPDP Consents Granted"
          value={consents.filter((c) => c.status === 'GRANTED').length}
          icon={<ShieldCheck className="w-6 h-6" />}
          variant="coral"
        />
        <StatCard
          compact
          title="Active Device Sessions"
          value={sessions.filter((s) => s.isActive).length}
          icon={<MonitorSmartphone className="w-6 h-6" />}
          variant="coral"
        />
        <StatCard
          compact
          title="Admin 2FA Status"
          value={twoFactorEnabled ? 'ON' : 'OFF'}
          icon={<Lock className="w-6 h-6" />}
          variant="coral"
        />
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'consents', label: 'DPDP Consents & PII Masking', count: consents.length, icon: <ShieldCheck className="w-4 h-4" /> },
          { id: 'retention', label: 'Data Retention', count: policies.length, icon: <Database className="w-4 h-4" /> },
          { id: 'sessions', label: '2FA & Sessions', count: sessions.length, icon: <KeyRound className="w-4 h-4" /> },
          { id: 'history', label: 'Login History', count: loginHistory.length, icon: <History className="w-4 h-4" /> },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : activeTab === 'consents' ? (
        <DataTable
          columns={consentCols}
          data={consents}
          searchPlaceholder="Search student, parent, or purpose..."
          exportFilename="dpdp_parental_consents"
        />
      ) : activeTab === 'retention' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {policies.map((pol) => (
            <Card key={pol.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#14142B]">{pol.moduleName}</h3>
                <Badge variant={pol.autoArchive ? 'success' : 'slate'} size="xs">
                  {pol.autoArchive ? 'Auto-Archive' : 'Manual'}
                </Badge>
              </div>
              <p className="text-xs text-[#6B7280]">
                Masked fields: <strong className="text-[#14142B] font-mono">{pol.autoMaskFields}</strong>
              </p>
              <div className="flex items-center gap-2 pt-2">
                <select
                  value={pol.retentionDays}
                  onChange={(e) => handleUpdateRetention(pol, Number(e.target.value))}
                  className={FORM_STYLES.select}
                >
                  <option value={365}>1 Year (365 days)</option>
                  <option value={1095}>3 Years (1,095 days)</option>
                  <option value={1825}>5 Years (1,825 days)</option>
                  <option value={2555}>7 Years (2,555 days — Statutory)</option>
                </select>
              </div>
            </Card>
          ))}
        </div>
      ) : activeTab === 'sessions' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14142B]">Admin Two-Factor Auth (2FA)</h3>
              <Badge variant={twoFactorEnabled ? 'success' : 'pending'} size="sm">
                {twoFactorEnabled ? 'Enabled' : 'Disabled'}
              </Badge>
            </div>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              Protect administrator logins with a 6-digit authenticator code. Sandbox mode accepts <strong className="text-[#14142B] font-mono">123456</strong>.
            </p>
            {!twoFactorEnabled ? (
              <div className="space-y-3">
                <div>
                  <label className={FORM_STYLES.label}>Verification Code (Sandbox: 123456)</label>
                  <input
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    className={FORM_STYLES.input}
                  />
                </div>
                <Button isLoading={submitting} onClick={() => handleToggle2FA(true)}>
                  Enable Admin 2FA
                </Button>
              </div>
            ) : (
              <Button variant="outline" isLoading={submitting} onClick={() => handleToggle2FA(false)}>
                Disable 2FA
              </Button>
            )}
          </Card>

          <Card className="lg:col-span-7 space-y-3">
            <h3 className="text-base font-bold text-[#14142B]">Active Devices &amp; Sessions</h3>
            <div className="divide-y divide-[#F0F2F7]">
              {sessions.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#14142B]">{s.deviceLabel}</p>
                    <p className="text-xs text-[#6B7280]">
                      IP: {s.ipAddress} • Last active {formatDate(s.lastActiveAt, 'dd MMM, hh:mm a')}
                    </p>
                  </div>
                  {s.isActive ? (
                    <Button size="xs" variant="outline" onClick={() => handleRevokeSession(s.id)}>
                      Revoke
                    </Button>
                  ) : (
                    <Badge variant="slate" size="xs">Revoked</Badge>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : (
        <DataTable
          columns={loginCols}
          data={loginHistory}
          searchPlaceholder="Search login history by email or IP..."
          exportFilename="login_history"
        />
      )}

      {/* Record Consent Modal */}
      <Modal
        isOpen={consentModalOpen}
        onClose={() => setConsentModalOpen(false)}
        title="Record DPDP Parental Consent"
        subtitle="Audit-logged consent record under DPDP Act 2023"
      >
        <form onSubmit={handleCreateConsent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Student Name *</label>
              <input
                value={consentForm.studentName}
                onChange={(e) => setConsentForm({ ...consentForm, studentName: e.target.value })}
                className={FORM_STYLES.input}
                required
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Parent / Guardian Name *</label>
              <input
                value={consentForm.parentName}
                onChange={(e) => setConsentForm({ ...consentForm, parentName: e.target.value })}
                className={FORM_STYLES.input}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Purpose</label>
              <select
                value={consentForm.purpose}
                onChange={(e) => setConsentForm({ ...consentForm, purpose: e.target.value })}
                className={FORM_STYLES.select}
              >
                {CONSENT_PURPOSES.map((p) => (
                  <option key={p} value={p}>{p.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Consent Status</label>
              <select
                value={consentForm.status}
                onChange={(e) => setConsentForm({ ...consentForm, status: e.target.value })}
                className={FORM_STYLES.select}
              >
                <option value="GRANTED">Granted</option>
                <option value="OPTED_OUT">Opted Out</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Parent Phone (auto-masked in tables)</label>
            <input
              value={consentForm.parentPhone}
              onChange={(e) => setConsentForm({ ...consentForm, parentPhone: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setConsentModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submitting}>Save Consent</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
