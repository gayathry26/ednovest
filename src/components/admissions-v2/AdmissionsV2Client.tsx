'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  Share2,
  Award,
  CheckCircle2,
  BarChart3,
  Printer,
  Layers,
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

export const AdmissionsV2Client: React.FC = () => {
  const [activeTab, setActiveTab] = useState('leads');
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<any[]>([]);
  const [seatMatrix, setSeatMatrix] = useState<any[]>([]);
  const [sourceAnalytics, setSourceAnalytics] = useState<any[]>([]);
  const [editLead, setEditLead] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [leadUpdate, setLeadUpdate] = useState({
    status: 'MERIT_LISTED',
    entranceScore: '85',
    meritRank: '1',
    interviewDate: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admissions-v2');
      const data = await res.json();
      if (res.ok) {
        setLeads(data.leads || []);
        setSeatMatrix(data.seatMatrix || []);
        setSourceAnalytics(data.sourceAnalytics || []);
      }
    } catch {
      showToast('Failed to load Admissions 2.0', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const copyShareableLink = () => {
    const url = `${window.location.origin}/apply`;
    navigator.clipboard?.writeText(url);
    showToast(`Copied public form link: ${url}`, 'success');
  };

  const handleUpdateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLead) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admissions-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UPDATE_LEAD', id: editLead.id, ...leadUpdate }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast('Application status & merit score updated', 'success');
      setEditLead(null);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (id: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admissions-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CONVERT_TO_STUDENT', id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Conversion failed');
      showToast(`Converted to Student! Admission #${json.admissionNumber}`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const printOfferLetter = (lead: any) => {
    const win = window.open('', '_blank', 'width=800,height=650');
    if (!win) return;
    win.document.write(`
      <html><head><title>Offer Letter — ${lead.applicationNo}</title></head>
      <body style="font-family:sans-serif;padding:40px;color:#14142B;">
        <h2 style="color:#F2545B;margin:0;">EdvoNest Public Academy</h2>
        <p style="font-size:12px;color:#6B7280;">Provisional Admission Offer Letter • Session 2026–2027</p>
        <hr style="border:none;border-top:2px solid #F2545B;margin:16px 0;" />
        <p>Application No: <strong>${lead.applicationNo}</strong></p>
        <p>Dear <strong>${lead.parentName}</strong>,</p>
        <p>We are pleased to offer provisional admission to <strong>${lead.studentName}</strong> in <strong>${lead.applyingClass} (${lead.boardPreference})</strong> under the <strong>${lead.quotaCategory}</strong> category.</p>
        <p>Entrance Score: <strong>${lead.entranceScore ?? 'Qualified'}</strong> | Merit Rank: <strong>#${lead.meritRank ?? '-'}</strong></p>
        <p>Please complete term fee payment within 7 working days to confirm seat allotment.</p>
        <br/><p><strong>Principal, EdvoNest Public Academy</strong></p>
        <script>window.onload=function(){window.print();}</script>
      </body></html>
    `);
    win.document.close();
  };

  const leadCols: Column<any>[] = [
    {
      key: 'applicationNo',
      header: 'Application',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#F2545B]">{r.applicationNo}</p>
          <p className="font-semibold text-sm text-[#14142B]">{r.studentName}</p>
          <p className="text-xs text-[#6B7280]">{r.applyingClass} • {r.boardPreference} • {r.quotaCategory}</p>
        </div>
      ),
    },
    {
      key: 'parentName',
      header: 'Parent & Source',
      render: (r) => (
        <div>
          <p className="text-xs font-semibold text-[#14142B]">{r.parentName}</p>
          <p className="text-xs text-[#6B7280]">{r.parentPhone}</p>
          <Badge variant="slate" size="xs" className="mt-1">{r.leadSource}</Badge>
        </div>
      ),
    },
    {
      key: 'entranceScore',
      header: 'Merit & Fee',
      render: (r) => (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#14142B]">
            Score: {r.entranceScore ?? '-'} {r.meritRank ? `(Rank #${r.meritRank})` : ''}
          </p>
          <Badge variant={r.applicationFeePaid ? 'success' : 'pending'} size="xs">
            {r.applicationFeePaid ? 'App Fee Paid' : 'Fee Pending'}
          </Badge>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Stage',
      render: (r) => (
        <Badge
          variant={
            r.status === 'CONVERTED' || r.status === 'OFFERED'
              ? 'success'
              : r.status === 'REJECTED'
                ? 'danger'
                : r.status === 'WAITLISTED'
                  ? 'pending'
                  : 'cyan'
          }
          size="xs"
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      render: (r) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          {r.status !== 'CONVERTED' && (
            <>
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setEditLead(r);
                  setLeadUpdate({
                    status: r.status,
                    entranceScore: String(r.entranceScore ?? 85),
                    meritRank: String(r.meritRank ?? 1),
                    interviewDate: r.interviewDate ? new Date(r.interviewDate).toISOString().slice(0, 10) : '',
                  });
                }}
              >
                Evaluate
              </Button>
              <Button size="xs" variant="soft" onClick={() => printOfferLetter(r)} leftIcon={<Printer className="w-3 h-3" />}>
                Offer
              </Button>
              <Button size="xs" variant="primary" onClick={() => handleConvert(r.id)}>
                Convert
              </Button>
            </>
          )}
          {r.status === 'CONVERTED' && <Badge variant="success" size="xs">Enrolled</Badge>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Admissions 2.0 &amp; Seat Matrix</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Shareable online application form, RTE/quota seat matrix, merit list scoring, offer letters, 1-click convert to student, and lead source analytics.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="outline" size="sm" leftIcon={<Share2 className="w-4 h-4 text-[#F2545B]" />} onClick={copyShareableLink}>
            Copy Public /apply Link
          </Button>
          <a href="/apply" target="_blank" rel="noreferrer">
            <Button variant="primary" size="sm" leftIcon={<UserPlus className="w-4 h-4" />}>
              Open Public Form
            </Button>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard compact title="Total Online Applications" value={leads.length} icon={<UserPlus className="w-6 h-6" />} variant="coral" />
        <StatCard compact title="Merit Listed / Offered" value={leads.filter((l) => ['MERIT_LISTED', 'OFFERED'].includes(l.status)).length} icon={<Award className="w-6 h-6" />} variant="coral" />
        <StatCard compact title="Converted to Students" value={leads.filter((l) => l.status === 'CONVERTED').length} icon={<CheckCircle2 className="w-6 h-6" />} variant="coral" />
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'leads', label: 'Applications & Merit List', count: leads.length, icon: <UserPlus className="w-4 h-4" /> },
          { id: 'seats', label: 'Class Seat Matrix & RTE Quota', count: seatMatrix.length, icon: <Layers className="w-4 h-4" /> },
          { id: 'analytics', label: 'Lead Source Analytics', count: sourceAnalytics.length, icon: <BarChart3 className="w-4 h-4" /> },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : activeTab === 'leads' ? (
        <DataTable columns={leadCols} data={leads} searchPlaceholder="Search applicant, class, quota, or source..." exportFilename="admissions_v2_leads" />
      ) : activeTab === 'seats' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {seatMatrix.map((s) => {
            const pct = Math.min(100, Math.round((s.filledSeats / (s.totalSeats || 1)) * 100));
            return (
              <Card key={s.id} hoverEffect className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#14142B]">{s.className}</h3>
                  <Badge variant={pct >= 90 ? 'danger' : 'cyan'} size="xs">{s.filledSeats}/{s.totalSeats} Filled</Badge>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#F2F3F7] overflow-hidden">
                  <div className="h-full rounded-full bg-[#7AD7E2]" style={{ width: `${pct}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
                  <div className="p-2 rounded-xl bg-[#FAFBFD]">
                    <p className="text-[#6B7280]">General</p>
                    <p className="font-bold text-[#14142B]">{s.generalSeats}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-[#E6F8FA]">
                    <p className="text-[#0E7490]">RTE 25%</p>
                    <p className="font-bold text-[#0E7490]">{s.rteQuotaSeats}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-[#FEF9C3]">
                    <p className="text-[#A16207]">Waitlist</p>
                    <p className="font-bold text-[#A16207]">{s.waitlistCount}</p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {sourceAnalytics.map((src) => (
            <Card key={src.source} className="space-y-2">
              <Badge variant="lavender" size="xs">{src.source}</Badge>
              <p className="text-2xl font-bold text-[#14142B]">{src.total} leads</p>
              <p className="text-xs text-[#15803D] font-semibold">
                {src.converted} converted ({src.total ? Math.round((src.converted / src.total) * 100) : 0}%)
              </p>
            </Card>
          ))}
        </div>
      )}

      {/* Evaluate / Merit Modal */}
      <Modal
        isOpen={Boolean(editLead)}
        onClose={() => setEditLead(null)}
        title={`Evaluate ${editLead?.studentName || ''}`}
        subtitle={editLead ? `${editLead.applicationNo} • ${editLead.applyingClass}` : ''}
      >
        <form onSubmit={handleUpdateLead} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Stage</label>
              <select value={leadUpdate.status} onChange={(e) => setLeadUpdate({ ...leadUpdate, status: e.target.value })} className={FORM_STYLES.select}>
                <option value="TEST_SCHEDULED">Test / Interview Scheduled</option>
                <option value="MERIT_LISTED">Merit Listed</option>
                <option value="WAITLISTED">Waitlisted</option>
                <option value="OFFERED">Offer Issued</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Entrance Score (0–100)</label>
              <input type="number" value={leadUpdate.entranceScore} onChange={(e) => setLeadUpdate({ ...leadUpdate, entranceScore: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Merit Rank</label>
              <input type="number" value={leadUpdate.meritRank} onChange={(e) => setLeadUpdate({ ...leadUpdate, meritRank: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Interview Date</label>
              <input type="date" value={leadUpdate.interviewDate} onChange={(e) => setLeadUpdate({ ...leadUpdate, interviewDate: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditLead(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save Evaluation</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
