'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BellRing,
  Send,
  RefreshCw,
  Plus,
  Clock,
  Globe,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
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

const EVENT_TRIGGERS = [
  'ABSENT',
  'FEE_DUE',
  'FEE_PAID',
  'RESULT_PUBLISHED',
  'HOMEWORK_DUE',
  'CIRCULAR',
  'BUS_DELAY',
];

const CHANNELS = ['IN_APP', 'PUSH', 'SMS', 'WHATSAPP', 'EMAIL'] as const;

export const NotificationEngineClient: React.FC = () => {
  const [activeTab, setActiveTab] = useState('templates');
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [parents, setParents] = useState<any[]>([]);
  const [pref, setPref] = useState({
    quietStartHour: 21,
    quietEndHour: 7,
    smsEnabled: true,
    whatsappEnabled: true,
    emailEnabled: true,
    pushEnabled: true,
    defaultLang: 'en',
  });

  // Modals
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [tplForm, setTplForm] = useState({
    id: '',
    templateKey: '',
    eventTrigger: 'ABSENT',
    defaultChannel: 'WHATSAPP',
    titleTemplate: '',
    bodyTemplate: '',
    titleTemplateTa: '',
    bodyTemplateTa: '',
    quietHoursRespect: true,
  });

  const [dispatchForm, setDispatchForm] = useState({
    templateKey: '',
    recipientAddress: '+91 98401 23456',
    language: 'en',
    channels: ['IN_APP', 'WHATSAPP', 'SMS'] as string[],
    studentName: 'Aarav Sharma',
    amount: '₹ 12,500',
    date: new Date().toISOString().slice(0, 10),
    ignoreQuietHours: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications/engine');
      const data = await res.json();
      if (res.ok) {
        setTemplates(data.templates || []);
        setLogs(data.logs || []);
        setParents(data.parents || []);
        if (data.preference) setPref(data.preference);
        if (data.templates?.[0] && !dispatchForm.templateKey) {
          setDispatchForm((prev) => ({ ...prev, templateKey: data.templates[0].templateKey }));
        }
      }
    } catch {
      showToast('Failed to load notification engine data', 'error');
    } finally {
      setLoading(false);
    }
  }, [dispatchForm.templateKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplForm.templateKey.trim() || !tplForm.titleTemplate.trim() || !tplForm.bodyTemplate.trim()) {
      showToast('Template key, English title, and body are required', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/notifications/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: tplForm.id ? 'UPDATE_TEMPLATE' : 'CREATE_TEMPLATE',
          ...tplForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save template');
      showToast('Notification template saved', 'success');
      setTplModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/notifications/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DISPATCH_TEST',
          templateKey: dispatchForm.templateKey,
          recipientAddress: dispatchForm.recipientAddress,
          language: dispatchForm.language,
          channels: dispatchForm.channels,
          ignoreQuietHours: dispatchForm.ignoreQuietHours,
          variables: {
            studentName: dispatchForm.studentName,
            amount: dispatchForm.amount,
            date: dispatchForm.date,
            busNumber: 'TN-01-AB-4022',
            delayMins: '15',
            examName: 'Term 2 Assessment',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      showToast(`Dispatched to ${data.logs?.length || 1} channel(s) via sandbox adapter`, 'success');
      setDispatchModalOpen(false);
      setActiveTab('logs');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (logId: string) => {
    try {
      const res = await fetch('/api/notifications/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RETRY_LOG', logId }),
      });
      if (!res.ok) throw new Error('Retry failed');
      showToast('Notification retried successfully', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/notifications/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SAVE_PREFERENCES', ...pref }),
      });
      if (!res.ok) throw new Error('Could not save preferences');
      showToast('Quiet hours & channel settings saved', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleParentLangToggle = async (parentUserId: string, nextLang: 'en' | 'ta') => {
    try {
      const res = await fetch('/api/notifications/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SET_PARENT_LANGUAGE', parentUserId, preferredLanguage: nextLang }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`Parent language updated to ${nextLang === 'ta' ? 'Tamil' : 'English'}`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deliveredCount = logs.filter((l) => l.status === 'DELIVERED').length;
  const deferredOrFailed = logs.filter((l) => l.status !== 'DELIVERED').length;

  const templateColumns: Column<any>[] = [
    {
      key: 'templateKey',
      header: 'Template Key',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#14142B] text-xs">{row.templateKey}</p>
          <Badge variant="cyan" size="xs" className="mt-1">
            {row.eventTrigger}
          </Badge>
        </div>
      ),
    },
    {
      key: 'titleTemplate',
      header: 'English Template',
      render: (row) => (
        <div className="max-w-xs">
          <p className="font-semibold text-[#14142B] text-xs truncate">{row.titleTemplate}</p>
          <p className="text-xs text-[#6B7280] line-clamp-2 mt-0.5">{row.bodyTemplate}</p>
        </div>
      ),
    },
    {
      key: 'titleTemplateTa',
      header: 'Tamil (தமிழ்)',
      render: (row) => (
        <div className="max-w-xs">
          {row.titleTemplateTa ? (
            <>
              <p className="font-semibold text-[#14142B] text-xs truncate">{row.titleTemplateTa}</p>
              <p className="text-xs text-[#6B7280] line-clamp-2 mt-0.5">{row.bodyTemplateTa}</p>
            </>
          ) : (
            <span className="text-xs text-[#A0A4B0]">Not configured</span>
          )}
        </div>
      ),
    },
    {
      key: 'defaultChannel',
      header: 'Default Channel',
      render: (row) => <Badge variant="lavender" size="xs">{row.defaultChannel}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      render: (row) => (
        <div className="flex items-center gap-2">
          <Button
            size="xs"
            variant="soft"
            onClick={() => {
              setDispatchForm((prev) => ({ ...prev, templateKey: row.templateKey }));
              setDispatchModalOpen(true);
            }}
          >
            Test Send
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setTplForm({
                id: row.id,
                templateKey: row.templateKey,
                eventTrigger: row.eventTrigger || 'CIRCULAR',
                defaultChannel: row.defaultChannel || 'IN_APP',
                titleTemplate: row.titleTemplate,
                bodyTemplate: row.bodyTemplate,
                titleTemplateTa: row.titleTemplateTa || '',
                bodyTemplateTa: row.bodyTemplateTa || '',
                quietHoursRespect: row.quietHoursRespect ?? true,
              });
              setTplModalOpen(true);
            }}
          >
            Edit
          </Button>
        </div>
      ),
    },
  ];

  const logColumns: Column<any>[] = [
    {
      key: 'deliveredAt',
      header: 'Timestamp',
      render: (row) => <span className="text-xs text-[#6B7280]">{formatDate(row.deliveredAt, 'dd MMM, hh:mm a')}</span>,
    },
    {
      key: 'notificationType',
      header: 'Event / Channel',
      render: (row) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge variant="cyan" size="xs">{row.notificationType}</Badge>
          <Badge variant="lavender" size="xs">{row.channel}</Badge>
          <Badge variant="slate" size="xs">{row.language?.toUpperCase() || 'EN'}</Badge>
        </div>
      ),
    },
    {
      key: 'recipientAddress',
      header: 'Recipient & Message',
      render: (row) => (
        <div className="max-w-sm">
          <p className="text-xs font-semibold text-[#14142B]">{row.recipientAddress}</p>
          <p className="text-xs text-[#6B7280] line-clamp-2">{row.messageBody}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div>
          <Badge
            variant={
              row.status === 'DELIVERED' ? 'success' : row.status === 'FAILED' ? 'danger' : 'pending'
            }
            size="xs"
          >
            {row.status}
          </Badge>
          {row.retryCount > 0 && (
            <p className="text-[11px] text-[#A0A4B0] mt-0.5">Retries: {row.retryCount}</p>
          )}
        </div>
      ),
    },
    {
      key: 'retry',
      header: 'Action',
      sortable: false,
      render: (row) => (
        <Button size="xs" variant="outline" onClick={() => handleRetry(row.id)} leftIcon={<RefreshCw className="w-3 h-3" />}>
          Retry
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Notification Engine</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Bilingual templates (English &amp; Tamil), multi-channel sandbox dispatch, quiet hours, and delivery retry logs.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Send className="w-4 h-4 text-[#F2545B]" />}
            onClick={() => setDispatchModalOpen(true)}
          >
            Test Dispatch
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => {
              setTplForm({
                id: '',
                templateKey: '',
                eventTrigger: 'CIRCULAR',
                defaultChannel: 'WHATSAPP',
                titleTemplate: '',
                bodyTemplate: '',
                titleTemplateTa: '',
                bodyTemplateTa: '',
                quietHoursRespect: true,
              });
              setTplModalOpen(true);
            }}
          >
            New Template
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Active Templates"
          value={templates.length}
          icon={<MessageSquare className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Delivered Logs"
          value={deliveredCount}
          icon={<CheckCircle2 className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Deferred / Retry Queue"
          value={deferredOrFailed}
          icon={<AlertTriangle className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'templates', label: 'Templates (EN / தமிழ்)', count: templates.length, icon: <BellRing className="w-4 h-4" /> },
          { id: 'logs', label: 'Delivery Log & Retry', count: logs.length, icon: <RefreshCw className="w-4 h-4" /> },
          { id: 'quiet', label: 'Quiet Hours & Channels', icon: <Clock className="w-4 h-4" /> },
          { id: 'parents', label: 'Parent Language', count: parents.length, icon: <Globe className="w-4 h-4" /> },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : activeTab === 'templates' ? (
        <DataTable
          columns={templateColumns}
          data={templates}
          searchPlaceholder="Search templates by key or event..."
          exportFilename="notification_templates"
        />
      ) : activeTab === 'logs' ? (
        <DataTable
          columns={logColumns}
          data={logs}
          searchPlaceholder="Search delivery logs by recipient or status..."
          exportFilename="notification_delivery_logs"
        />
      ) : activeTab === 'quiet' ? (
        <Card className="max-w-2xl">
          <h3 className="text-base font-bold text-[#14142B] mb-1">Quiet Hours &amp; Channel Adapters</h3>
          <p className="text-xs text-[#6B7280] mb-5">
            Non-urgent SMS, WhatsApp, Push, and Email notifications are automatically deferred during quiet hours. External providers run via mock sandbox adapters unless configured in `.env`.
          </p>
          <form onSubmit={handleSavePrefs} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={FORM_STYLES.label}>Quiet Hours Start (24h)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={pref.quietStartHour}
                  onChange={(e) => setPref({ ...pref, quietStartHour: Number(e.target.value) })}
                  className={FORM_STYLES.input}
                />
              </div>
              <div>
                <label className={FORM_STYLES.label}>Quiet Hours End (24h)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={pref.quietEndHour}
                  onChange={(e) => setPref({ ...pref, quietEndHour: Number(e.target.value) })}
                  className={FORM_STYLES.input}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {([
                ['smsEnabled', 'SMS Adapter'],
                ['whatsappEnabled', 'WhatsApp'],
                ['emailEnabled', 'Email SMTP'],
                ['pushEnabled', 'PWA Push'],
              ] as const).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 p-3 rounded-xl bg-[#F5F6FA] cursor-pointer text-xs font-semibold text-[#14142B]"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(pref[key])}
                    onChange={(e) => setPref({ ...pref, [key]: e.target.checked })}
                    className="accent-[#F2545B]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="pt-2">
              <Button type="submit" isLoading={submitting}>
                Save Preferences
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <Card>
          <h3 className="text-base font-bold text-[#14142B] mb-1">Per-Parent Notification Language</h3>
          <p className="text-xs text-[#6B7280] mb-4">
            Choose English or Tamil per parent account for automated attendance, fee, and transport alerts.
          </p>
          <div className="divide-y divide-[#F0F2F7]">
            {parents.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#14142B]">{p.firstName} {p.lastName}</p>
                  <p className="text-xs text-[#6B7280]">{p.email} • {p.phone || 'No phone'}</p>
                </div>
                <div className="inline-flex rounded-full bg-[#F5F6FA] p-1">
                  <button
                    type="button"
                    onClick={() => handleParentLangToggle(p.id, 'en')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                      (p.preferredLanguage || 'en') === 'en' ? 'bg-[#F2545B] text-white' : 'text-[#6B7280]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => handleParentLangToggle(p.id, 'ta')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                      p.preferredLanguage === 'ta' ? 'bg-[#F2545B] text-white' : 'text-[#6B7280]'
                    }`}
                  >
                    தமிழ்
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Create / Edit Template Modal */}
      <Modal
        isOpen={tplModalOpen}
        onClose={() => setTplModalOpen(false)}
        title={tplForm.id ? 'Edit Notification Template' : 'Create Notification Template'}
        subtitle="Use {{studentName}}, {{date}}, {{amount}}, {{busNumber}} variables"
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Template Key *</label>
              <input
                value={tplForm.templateKey}
                onChange={(e) => setTplForm({ ...tplForm, templateKey: e.target.value })}
                placeholder="e.g. FEE_DUE_REMINDER"
                className={FORM_STYLES.input}
                required
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Event Trigger</label>
              <select
                value={tplForm.eventTrigger}
                onChange={(e) => setTplForm({ ...tplForm, eventTrigger: e.target.value })}
                className={FORM_STYLES.select}
              >
                {EVENT_TRIGGERS.map((ev) => (
                  <option key={ev} value={ev}>{ev}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Default Channel</label>
              <select
                value={tplForm.defaultChannel}
                onChange={(e) => setTplForm({ ...tplForm, defaultChannel: e.target.value })}
                className={FORM_STYLES.select}
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>{ch}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-3">
              <label className={FORM_STYLES.label}>English Title *</label>
              <input
                value={tplForm.titleTemplate}
                onChange={(e) => setTplForm({ ...tplForm, titleTemplate: e.target.value })}
                className={FORM_STYLES.input}
                required
              />
              <label className={FORM_STYLES.label}>English Body *</label>
              <textarea
                rows={3}
                value={tplForm.bodyTemplate}
                onChange={(e) => setTplForm({ ...tplForm, bodyTemplate: e.target.value })}
                className={FORM_STYLES.input}
                required
              />
            </div>
            <div className="space-y-3">
              <label className={FORM_STYLES.label}>Tamil Title (தமிழ்)</label>
              <input
                value={tplForm.titleTemplateTa}
                onChange={(e) => setTplForm({ ...tplForm, titleTemplateTa: e.target.value })}
                className={FORM_STYLES.input}
              />
              <label className={FORM_STYLES.label}>Tamil Body (தமிழ்)</label>
              <textarea
                rows={3}
                value={tplForm.bodyTemplateTa}
                onChange={(e) => setTplForm({ ...tplForm, bodyTemplateTa: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTplModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Save Template
            </Button>
          </div>
        </form>
      </Modal>

      {/* Test Dispatch Modal */}
      <Modal
        isOpen={dispatchModalOpen}
        onClose={() => setDispatchModalOpen(false)}
        title="Test Notification Dispatch"
        subtitle="Runs through configured channel adapters (Mock Sandbox locally)"
      >
        <form onSubmit={handleDispatch} className="space-y-4">
          <div>
            <label className={FORM_STYLES.label}>Template</label>
            <select
              value={dispatchForm.templateKey}
              onChange={(e) => setDispatchForm({ ...dispatchForm, templateKey: e.target.value })}
              className={FORM_STYLES.select}
              required
            >
              {templates.map((t) => (
                <option key={t.id} value={t.templateKey}>
                  {t.templateKey} ({t.eventTrigger})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Recipient Phone / Email</label>
              <input
                value={dispatchForm.recipientAddress}
                onChange={(e) => setDispatchForm({ ...dispatchForm, recipientAddress: e.target.value })}
                className={FORM_STYLES.input}
                required
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Language</label>
              <select
                value={dispatchForm.language}
                onChange={(e) => setDispatchForm({ ...dispatchForm, language: e.target.value })}
                className={FORM_STYLES.select}
              >
                <option value="en">English</option>
                <option value="ta">Tamil (தமிழ்)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Channels</label>
            <div className="flex flex-wrap gap-2">
              {CHANNELS.map((ch) => {
                const checked = dispatchForm.channels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() =>
                      setDispatchForm((prev) => ({
                        ...prev,
                        channels: checked
                          ? prev.channels.filter((c) => c !== ch)
                          : [...prev.channels, ch],
                      }))
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      checked ? 'bg-[#F2545B] text-white' : 'bg-[#F5F6FA] text-[#6B7280]'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#6B7280] cursor-pointer">
            <input
              type="checkbox"
              checked={dispatchForm.ignoreQuietHours}
              onChange={(e) => setDispatchForm({ ...dispatchForm, ignoreQuietHours: e.target.checked })}
              className="accent-[#F2545B]"
            />
            <span>Override quiet hours for urgent test</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDispatchModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submitting} leftIcon={<Send className="w-3.5 h-3.5" />}>
              Dispatch Now
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
