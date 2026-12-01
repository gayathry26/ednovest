'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

export const DisciplineClient: React.FC<{ userRole: string }> = () => {
  const [loading, setLoading] = useState(true);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [canManage, setCanManage] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    studentId: '',
    category: 'BEHAVIOUR',
    severity: 'MINOR',
    description: '',
    actionTaken: '',
    meritPointsDelta: '-5',
    notifyParent: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (severityFilter) qs.set('severity', severityFilter);
      const res = await fetch(`/api/v1/discipline?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load discipline records');
      setIncidents(data.incidents || []);
      setStudents(data.students || []);
      setSummary(data.summary || {});
      setCanManage(Boolean(data.canManage));
      if (!form.studentId && data.students?.[0]?.id) {
        setForm((prev) => ({ ...prev, studentId: data.students[0].id }));
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/discipline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          meritPointsDelta: Number(form.meritPointsDelta || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record incident');
      showToast('Discipline record logged & parent notified', 'success');
      setModalOpen(false);
      setForm({
        studentId: students[0]?.id || '',
        category: 'BEHAVIOUR',
        severity: 'MINOR',
        description: '',
        actionTaken: '',
        meritPointsDelta: '-5',
        notifyParent: true,
      });
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      const res = await fetch('/api/v1/discipline', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status update failed');
      showToast(`Incident marked ${status}`, 'success');
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const filtered = incidents.filter((inc) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const stuName = `${inc.student?.user?.firstName || ''} ${inc.student?.user?.lastName || ''}`.toLowerCase();
    return (
      stuName.includes(q) ||
      (inc.student?.admissionNumber || '').toLowerCase().includes(q) ||
      (inc.description || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-bold text-[#14142B] tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <span>Discipline &amp; Student Behaviour</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Role-scoped conduct tracking, counselling escalations, house point adjustments, and parent notifications
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={loadData} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
          {canManage && (
            <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              Log Incident
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Records" value={summary.total ?? 0} subtitle="Scoped to your classes" variant="coral" icon={<ShieldAlert className="w-5 h-5" />} />
        <StatCard title="Open Cases" value={summary.open ?? 0} subtitle="Pending action" variant="amber" icon={<AlertTriangle className="w-5 h-5" />} />
        <StatCard title="In Counselling" value={summary.counselling ?? 0} subtitle="Active guidance" variant="blue" icon={<MessageSquare className="w-5 h-5" />} />
        <StatCard title="Resolved" value={summary.resolved ?? 0} subtitle={`${summary.highSeverity ?? 0} high severity`} variant="emerald" icon={<CheckCircle2 className="w-5 h-5" />} />
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name, admission no, or description..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs text-[#14142B]"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold">
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="COUNSELLING">Counselling</option>
            <option value="ESCALATED">Escalated</option>
            <option value="RESOLVED">Resolved</option>
          </select>
          <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold">
            <option value="">All Severities</option>
            <option value="MINOR">Minor</option>
            <option value="MODERATE">Moderate</option>
            <option value="MAJOR">Major</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton columns={6} rows={5} />
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
            No discipline incidents recorded for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                  <th className="p-3 font-semibold">Date</th>
                  <th className="p-3 font-semibold">Student</th>
                  <th className="p-3 font-semibold">Category &amp; Severity</th>
                  <th className="p-3 font-semibold">Description &amp; Action</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F6FA]">
                {filtered.map((inc) => (
                  <tr key={inc.id} className="hover:bg-[#FAFBFD]">
                    <td className="p-3 whitespace-nowrap text-[#6B7280]">{formatDate(inc.incidentDate)}</td>
                    <td className="p-3">
                      <Link href={`/dashboard/students/${inc.studentId}`} className="font-bold text-[#14142B] hover:text-[#F2545B] inline-flex items-center gap-1">
                        {inc.student?.user?.firstName} {inc.student?.user?.lastName}
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <p className="text-[11px] text-[#6B7280]">
                        {inc.student?.admissionNumber} • {inc.student?.enrollments?.[0] ? `${inc.student.enrollments[0].class.name}-${inc.student.enrollments[0].section.name}` : '-'}
                      </p>
                    </td>
                    <td className="p-3 space-y-1">
                      <Badge variant="slate" size="xs">{inc.category}</Badge>
                      <div>
                        <Badge
                          variant={inc.severity === 'CRITICAL' || inc.severity === 'MAJOR' ? 'danger' : inc.severity === 'MODERATE' ? 'amber' : 'info'}
                          size="xs"
                        >
                          {inc.severity}
                        </Badge>
                      </div>
                    </td>
                    <td className="p-3 max-w-[300px]">
                      <p className="text-[#14142B] font-medium">{inc.description}</p>
                      {inc.actionTaken && <p className="text-[11px] text-[#6B7280] mt-0.5">Action: {inc.actionTaken}</p>}
                      {inc.meritPointsDelta !== 0 && (
                        <span className="text-[11px] font-bold text-[#D93D44]">House Pts: {inc.meritPointsDelta}</span>
                      )}
                    </td>
                    <td className="p-3">
                      <Badge
                        variant={inc.status === 'RESOLVED' ? 'success' : inc.status === 'ESCALATED' ? 'danger' : inc.status === 'COUNSELLING' ? 'info' : 'amber'}
                        size="xs"
                      >
                        {inc.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                      {canManage && inc.status !== 'COUNSELLING' && inc.status !== 'RESOLVED' && (
                        <Button size="sm" variant="outline" onClick={() => handleStatusChange(inc.id, 'COUNSELLING')}>
                          Counsel
                        </Button>
                      )}
                      {canManage && inc.status !== 'RESOLVED' && (
                        <Button size="sm" variant="primary" onClick={() => handleStatusChange(inc.id, 'RESOLVED')}>
                          Resolve
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Record Discipline / Behaviour Incident">
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Student *</label>
            <select required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} className={FORM_STYLES.input}>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.admissionNumber} · {s.classSection})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={FORM_STYLES.input}>
                <option value="BEHAVIOUR">Behaviour</option>
                <option value="ATTENDANCE">Attendance</option>
                <option value="UNIFORM">Uniform</option>
                <option value="ACADEMIC_INTEGRITY">Academic Integrity</option>
                <option value="BULLYING">Bullying</option>
                <option value="PROPERTY">Property</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Severity</label>
              <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className={FORM_STYLES.input}>
                <option value="MINOR">Minor</option>
                <option value="MODERATE">Moderate</option>
                <option value="MAJOR">Major</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>House Pts Delta</label>
              <input type="number" value={form.meritPointsDelta} onChange={(e) => setForm({ ...form, meritPointsDelta: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Incident Description *</label>
            <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Action Taken / Counselling Note</label>
            <input value={form.actionTaken} onChange={(e) => setForm({ ...form, actionTaken: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <label className="flex items-center gap-2 font-semibold text-[#14142B]">
            <input type="checkbox" checked={form.notifyParent} onChange={(e) => setForm({ ...form, notifyParent: e.target.checked })} className="accent-[#F2545B]" />
            Dispatch in-app notice to linked guardian
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
