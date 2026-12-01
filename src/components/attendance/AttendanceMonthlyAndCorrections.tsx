'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ClipboardCheck,
  AlertTriangle,
  Users,
} from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';

export const MonthlyAttendancePanel: React.FC<{
  classes: Array<{ id: string; name: string; sections: Array<{ id: string; name: string }> }>;
}> = ({ classes }) => {
  const [classId, setClassId] = useState(classes[0]?.id || '');
  const currentClass = classes.find((c) => c.id === classId) || classes[0];
  const [sectionId, setSectionId] = useState(currentClass?.sections[0]?.id || '');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<any>(null);

  const loadMonthly = useCallback(async () => {
    if (!sectionId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ sectionId, month });
      const res = await fetch(`/api/v1/attendance/monthly?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load monthly report');
      setReport(data);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [sectionId, month]);

  useEffect(() => {
    loadMonthly();
  }, [loadMonthly]);

  return (
    <div className="space-y-5">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={classId}
            onChange={(e) => {
              const cls = classes.find((c) => c.id === e.target.value);
              setClassId(e.target.value);
              setSectionId(cls?.sections[0]?.id || '');
            }}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold"
          >
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold"
          >
            {(currentClass?.sections || []).map((s) => (
              <option key={s.id} value={s.id}>Section {s.name}</option>
            ))}
          </select>

          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold"
          />
        </div>
        <Button size="sm" variant="outline" onClick={loadMonthly} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Refresh
        </Button>
      </Card>

      {loading ? (
        <TableSkeleton columns={7} rows={5} />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Students" value={report?.summary?.studentCount ?? 0} subtitle={`${report?.section?.className || ''}-${report?.section?.name || ''}`} variant="coral" icon={<Users className="w-5 h-5" />} />
            <StatCard title="Recorded Days" value={report?.summary?.recordedWorkingDays ?? 0} subtitle={report?.month || month} variant="blue" icon={<CalendarDays className="w-5 h-5" />} />
            <StatCard title="Section Avg %" value={`${report?.summary?.averageAttendancePercent ?? 0}%`} subtitle="Present + Late" variant="emerald" icon={<CheckCircle2 className="w-5 h-5" />} />
            <StatCard title="Below 75%" value={report?.summary?.below75Count ?? 0} subtitle="Needs follow-up" variant="rose" icon={<AlertTriangle className="w-5 h-5" />} />
          </div>

          <Card className="p-5">
            <CardTitle className="mb-3">Monthly Register — {report?.section?.className} Section {report?.section?.name} ({report?.month})</CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                    <th className="p-2.5 font-semibold">Student</th>
                    <th className="p-2.5 font-semibold text-center">P</th>
                    <th className="p-2.5 font-semibold text-center">A</th>
                    <th className="p-2.5 font-semibold text-center">Late</th>
                    <th className="p-2.5 font-semibold text-center">Leave</th>
                    <th className="p-2.5 font-semibold text-center">Monthly %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5F6FA]">
                  {(report?.students || []).map((s: any) => (
                    <tr key={s.studentId} className="hover:bg-[#FAFBFD]">
                      <td className="p-2.5">
                        <p className="font-bold text-[#14142B]">{s.name}</p>
                        <p className="text-[11px] text-[#6B7280]">{s.admissionNumber} • Roll {s.rollNumber}</p>
                      </td>
                      <td className="p-2.5 text-center font-bold text-[#15803D]">{s.present}</td>
                      <td className="p-2.5 text-center font-bold text-[#D93D44]">{s.absent}</td>
                      <td className="p-2.5 text-center font-bold text-[#A16207]">{s.late}</td>
                      <td className="p-2.5 text-center text-[#6B7280]">{s.leave}</td>
                      <td className="p-2.5 text-center">
                        <Badge variant={s.attendancePercent < 75 ? 'danger' : 'success'} size="xs">
                          {s.totalRecorded > 0 ? `${s.attendancePercent}%` : '—'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};

export const AttendanceCorrectionsPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [canApprove, setCanApprove] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/attendance/corrections', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setRequests(data.requests || []);
        setCanApprove(Boolean(data.canApprove));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const res = await fetch('/api/v1/attendance/corrections', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Decision failed');
      showToast(`Attendance correction ${decision.toLowerCase()}`, 'success');
      await load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#F2545B]" />
            Authorized Attendance Corrections
          </CardTitle>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Retrospective status edits require Principal or Admin authorization and are permanently audit-logged
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={load} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Refresh
        </Button>
      </div>

      {loading ? (
        <TableSkeleton columns={6} rows={4} />
      ) : requests.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
          No attendance correction requests pending or logged.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                <th className="p-3 font-semibold">Date &amp; Student</th>
                <th className="p-3 font-semibold">Class</th>
                <th className="p-3 font-semibold">Change Requested</th>
                <th className="p-3 font-semibold">Reason</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold text-right">Authorization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F6FA]">
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="p-3">
                    <p className="font-bold text-[#14142B]">{r.studentName}</p>
                    <p className="text-[11px] text-[#6B7280]">{r.date}{r.periodIndex ? ` • Period ${r.periodIndex}` : ' • Daily'}</p>
                  </td>
                  <td className="p-3 text-[#6B7280]">{r.classSection}</td>
                  <td className="p-3 font-semibold">
                    <Badge variant="slate" size="xs">{r.previousStatus}</Badge>
                    <span className="mx-1.5 text-[#94A3B8]">→</span>
                    <Badge variant="info" size="xs">{r.requestedStatus}</Badge>
                  </td>
                  <td className="p-3 text-[#6B7280] max-w-[260px]">{r.reason}</td>
                  <td className="p-3">
                    <Badge
                      variant={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'amber'}
                      size="xs"
                    >
                      {r.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    {canApprove && r.status === 'PENDING' ? (
                      <>
                        <Button size="sm" variant="primary" leftIcon={<CheckCircle2 className="w-3 h-3" />} onClick={() => handleDecision(r.id, 'APPROVED')}>
                          Approve
                        </Button>
                        <Button size="sm" variant="danger" leftIcon={<XCircle className="w-3 h-3" />} onClick={() => handleDecision(r.id, 'REJECTED')}>
                          Reject
                        </Button>
                      </>
                    ) : (
                      <span className="text-[11px] text-[#94A3B8]">{r.reviewRemarks || '—'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
