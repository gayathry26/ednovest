'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Plus,
  Search,
  Award,
  Users,
  ExternalLink,
  RefreshCw,
  Mail,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';

export const AlumniClient: React.FC<{ userRole: string }> = () => {
  const [loading, setLoading] = useState(true);
  const [alumni, setAlumni] = useState<any[]>([]);
  const [eligibleStudents, setEligibleStudents] = useState<any[]>([]);
  const [graduationYears, setGraduationYears] = useState<string[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [yearFilter, setYearFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    studentId: '',
    graduationYear: String(new Date().getFullYear()),
    finalClass: 'Class 12',
    passingMarksPercent: '91.5',
    conduct: 'EXCELLENT',
    currentPursuit: '',
    contactEmail: '',
    contactPhone: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (yearFilter) qs.set('graduationYear', yearFilter);
      if (search.trim()) qs.set('q', search.trim());
      const res = await fetch(`/api/v1/alumni?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load alumni directory');
      setAlumni(data.alumni || []);
      setEligibleStudents(data.eligibleStudents || []);
      setGraduationYears(data.graduationYears || []);
      setCanManage(Boolean(data.canManage));
      if (!form.studentId && data.eligibleStudents?.[0]?.id) {
        setForm((prev) => ({ ...prev, studentId: data.eligibleStudents[0].id }));
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [yearFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGraduate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/alumni', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not graduate student');
      showToast('Student graduated & added to Alumni Directory!', 'success');
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-bold text-[#14142B] tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </span>
            <span>Alumni Management &amp; Graduation Directory</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Graduate or transition leaving students into the permanent Alumni Directory linked to their canonical student profile
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={loadData} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
          {canManage && (
            <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              Graduate Student
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Registered Alumni" value={alumni.length} subtitle="Permanent alumni profiles" variant="coral" icon={<GraduationCap className="w-5 h-5" />} />
        <StatCard title="Graduation Batches" value={graduationYears.length} subtitle="Recorded cohorts" variant="blue" icon={<Users className="w-5 h-5" />} />
        <StatCard title="Excellent Conduct" value={alumni.filter((a) => a.conduct === 'EXCELLENT').length} subtitle="Distinction alumni" variant="emerald" icon={<Award className="w-5 h-5" />} />
        <StatCard title="Active Enrolled" value={eligibleStudents.length} subtitle="Available for graduation" variant="amber" icon={<Mail className="w-5 h-5" />} />
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search alumni name, admission #, university, or career..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs text-[#14142B]"
            />
          </div>
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold">
            <option value="">All Batches</option>
            {graduationYears.map((y) => (
              <option key={y} value={y}>Batch {y}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <TableSkeleton columns={6} rows={5} />
        ) : alumni.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
            No alumni profiles recorded yet. Click <strong>Graduate Student</strong> to transition a graduating/leaving student into the Alumni Directory.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                  <th className="p-3 font-semibold">Alumnus</th>
                  <th className="p-3 font-semibold">Batch &amp; Class</th>
                  <th className="p-3 font-semibold">Marks / Conduct</th>
                  <th className="p-3 font-semibold">Higher Studies / Career</th>
                  <th className="p-3 font-semibold">Contact</th>
                  <th className="p-3 font-semibold text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F6FA]">
                {alumni.map((a) => (
                  <tr key={a.id} className="hover:bg-[#FAFBFD]">
                    <td className="p-3">
                      <p className="font-bold text-[#14142B]">
                        {a.student?.user?.firstName} {a.student?.user?.lastName}
                      </p>
                      <p className="text-[11px] text-[#6B7280] font-mono">{a.student?.admissionNumber}</p>
                    </td>
                    <td className="p-3">
                      <Badge variant="info" size="xs">Batch {a.graduationYear}</Badge>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">{a.finalClass}</p>
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-[#14142B]">
                        {a.passingMarksPercent ? `${a.passingMarksPercent}%` : '—'}
                      </span>{' '}
                      <Badge variant="success" size="xs">{a.conduct}</Badge>
                    </td>
                    <td className="p-3 text-[#14142B]">{a.currentPursuit || 'Not updated'}</td>
                    <td className="p-3 text-[#6B7280]">
                      <p>{a.contactEmail || a.student?.user?.email}</p>
                      {a.contactPhone && <p className="text-[11px]">{a.contactPhone}</p>}
                    </td>
                    <td className="p-3 text-right">
                      <Link href={`/dashboard/students/${a.studentId}`} className="inline-flex items-center gap-1 font-semibold text-[#F2545B] hover:underline">
                        View Record <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Graduate Student to Alumni Directory">
        <form onSubmit={handleGraduate} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Select Student *</label>
            <select required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} className={FORM_STYLES.input}>
              {eligibleStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.admissionNumber} · {s.currentClass})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Batch Year *</label>
              <input required value={form.graduationYear} onChange={(e) => setForm({ ...form, graduationYear: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Final Class</label>
              <input value={form.finalClass} onChange={(e) => setForm({ ...form, finalClass: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Final %</label>
              <input type="number" step="0.1" value={form.passingMarksPercent} onChange={(e) => setForm({ ...form, passingMarksPercent: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Conduct</label>
              <select value={form.conduct} onChange={(e) => setForm({ ...form, conduct: e.target.value })} className={FORM_STYLES.input}>
                <option value="EXCELLENT">Excellent</option>
                <option value="GOOD">Good</option>
                <option value="SATISFACTORY">Satisfactory</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Higher Studies / Career</label>
              <input placeholder="e.g., B.Tech CSE, IIT Madras" value={form.currentPursuit} onChange={(e) => setForm({ ...form, currentPursuit: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Alumni Email</label>
              <input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Phone</label>
              <input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Confirm Graduation</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
