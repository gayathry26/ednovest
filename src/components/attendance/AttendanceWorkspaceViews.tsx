'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  UserX,
  BarChart3,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Bell,
  Edit3,
  Loader2,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export interface SimpleClassItem {
  id: string;
  name: string;
  sections: Array<{ id: string; name: string }>;
}

export interface SimpleAcademicYear {
  id: string;
  name: string;
  isCurrent: boolean;
}

// =====================================================================
// 1. ATTENDANCE HISTORY PANEL (Previously Saved Attendance Registers)
// =====================================================================
export const AttendanceHistoryPanel: React.FC<{
  academicYears: SimpleAcademicYear[];
  classes: SimpleClassItem[];
  defaultAcademicYearId: string;
  onEditInWorkspace?: (target: {
    academicYearId: string;
    classId: string;
    sectionId: string;
    date: string;
    period: string;
  }) => void;
}> = ({ academicYears, classes, defaultAcademicYearId, onEditInWorkspace }) => {
  const [academicYearId, setAcademicYearId] = useState(defaultAcademicYearId);
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<any[]>([]);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const selectedClass = classes.find((c) => c.id === classId);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ mode: 'history' });
      if (academicYearId) qs.set('academicYearId', academicYearId);
      if (classId) qs.set('classId', classId);
      if (sectionId) qs.set('sectionId', sectionId);
      const res = await fetch(`/api/attendance?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setSessions(data.sessions || []);
    } finally {
      setLoading(false);
    }
  }, [academicYearId, classId, sectionId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div data-testid="attendance-history-panel" className="space-y-4">
      <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-[#14142B] flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#F2545B]" />
            Attendance History
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Inspect previously submitted attendance registers across dates, sections, and periods.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold text-[#14142B]"
          >
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>

          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSectionId('');
            }}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold text-[#14142B]"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {selectedClass && (
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold text-[#14142B]"
            >
              <option value="">All Sections</option>
              {selectedClass.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  Section {s.name}
                </option>
              ))}
            </select>
          )}

          <Button size="sm" variant="outline" onClick={loadHistory} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <Card className="p-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
          Loading saved attendance history...
        </Card>
      ) : sessions.length === 0 ? (
        <Card className="p-10 text-center space-y-1.5">
          <Clock className="w-8 h-8 text-[#A0A4B0] mx-auto" />
          <p className="text-sm font-bold text-[#14142B]">No Saved Attendance History Yet</p>
          <p className="text-xs text-[#6B7280]">
            Submitted registers from the Common Attendance Workspace will appear here automatically.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => {
            const expanded = expandedKey === s.key;
            return (
              <Card key={s.key} className="overflow-hidden border border-[#ECEEF4]">
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F1] text-[#F2545B] text-xs font-bold">
                      <Calendar className="w-3.5 h-3.5" />
                      {s.date}
                    </span>
                    <span className="text-sm font-bold text-[#14142B]">
                      {s.className} – Section {s.sectionName}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F5F6FA] text-[#6B7280] text-[11px] font-semibold">
                      {s.sessionLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#DCFCE7] text-[#15803D] font-bold">
                      Present: {s.present}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FEE2E2] text-[#DC2626] font-bold">
                      Absent: {s.absent}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#B45309] font-bold">
                      Leave: {s.leave}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#F5F6FA] text-[#14142B] font-bold">
                      {s.attendancePercent}%
                    </span>

                    {onEditInWorkspace && (
                      <button
                        type="button"
                        onClick={() =>
                          onEditInWorkspace({
                            academicYearId: s.academicYearId,
                            classId: s.classId,
                            sectionId: s.sectionId,
                            date: s.date,
                            period: s.periodIndex ? String(s.periodIndex) : 'DAILY',
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#14142B] hover:bg-[#F2545B] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedKey(expanded ? null : s.key)}
                      className="p-1.5 rounded-lg bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#6B7280] cursor-pointer"
                      aria-label="Toggle student records"
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-[#ECEEF4] bg-[#FAFBFD] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[11px] uppercase tracking-wider text-[#6B7280] border-b border-[#ECEEF4]">
                        <tr>
                          <th className="py-2.5 px-4">Admission #</th>
                          <th className="py-2.5 px-4">Student Name</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEEF4]">
                        {s.records.map((r: any) => (
                          <tr key={r.id}>
                            <td className="py-2 px-4 font-mono text-[#6B7280]">{r.admissionNumber}</td>
                            <td className="py-2 px-4 font-semibold text-[#14142B]">{r.studentName}</td>
                            <td className="py-2 px-4">
                              <Badge
                                variant={
                                  r.status === 'PRESENT'
                                    ? 'dark-red'
                                    : r.status === 'ABSENT'
                                    ? 'red'
                                    : r.status === 'LEAVE'
                                    ? 'amber'
                                    : 'slate'
                                }
                                size="xs"
                              >
                                {r.status}
                              </Badge>
                            </td>
                            <td className="py-2 px-4 text-[#6B7280]">{r.remarks || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

// =====================================================================
// 2. ABSENTEES REPORT & PARENT NOTIFICATION HISTORY
// =====================================================================
export const AbsenteesReportPanel: React.FC<{
  academicYears: SimpleAcademicYear[];
  classes: SimpleClassItem[];
  defaultAcademicYearId: string;
  defaultDate: string;
}> = ({ academicYears, classes, defaultAcademicYearId, defaultDate }) => {
  const [academicYearId, setAcademicYearId] = useState(defaultAcademicYearId);
  const [date, setDate] = useState(defaultDate);
  const [classId, setClassId] = useState('');
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<any>(null);

  const loadAbsentees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ mode: 'absentees', date });
      if (academicYearId) qs.set('academicYearId', academicYearId);
      if (classId) qs.set('classId', classId);
      const res = await fetch(`/api/attendance?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setReport(data);
    } finally {
      setLoading(false);
    }
  }, [academicYearId, date, classId]);

  useEffect(() => {
    loadAbsentees();
  }, [loadAbsentees]);

  return (
    <div data-testid="absentees-report-panel" className="space-y-4">
      <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-[#14142B] flex items-center gap-2">
            <UserX className="w-5 h-5 text-[#F2545B]" />
            Absentees Report &amp; Parent Notification History
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Track absent &amp; on-leave students and verify absence alerts sent to parents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold"
          >
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold"
          />

          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <Button size="sm" variant="outline" onClick={loadAbsentees} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
          <p className="text-xs font-semibold text-[#6B7280]">Absent Students ({date})</p>
          <p className="text-2xl font-black text-[#DC2626] mt-1">{report?.summary?.totalAbsent ?? 0}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
          <p className="text-xs font-semibold text-[#6B7280]">On Approved Leave</p>
          <p className="text-2xl font-black text-[#D97706] mt-1">{report?.summary?.totalLeave ?? 0}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
          <p className="text-xs font-semibold text-[#6B7280]">Parent Alerts Logged</p>
          <p className="text-2xl font-black text-[#14142B] mt-1">{report?.summary?.notifiedCount ?? 0}</p>
        </div>
      </div>

      {loading ? (
        <Card className="p-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
          Loading absentees report...
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-7 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#ECEEF4]">
              <h4 className="text-sm font-bold text-[#14142B]">Absent &amp; On-Leave List</h4>
            </div>
            {!report?.absentees?.length ? (
              <div className="p-8 text-center text-xs text-[#6B7280] space-y-1">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <p className="font-semibold text-[#14142B]">No absentees recorded for {date}.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F5F6FA] text-[11px] uppercase tracking-wider text-[#6B7280]">
                    <tr>
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4">Class / Session</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Parent Contact</th>
                      <th className="py-2.5 px-4">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEF4]">
                    {report.absentees.map((a: any) => (
                      <tr key={a.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-2.5 px-4">
                          <p className="font-bold text-[#14142B]">{a.studentName}</p>
                          <p className="font-mono text-[11px] text-[#6B7280]">{a.admissionNumber}</p>
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-[#14142B]">
                            {a.className} – {a.sectionName}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">{a.sessionLabel}</p>
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge variant={a.status === 'ABSENT' ? 'red' : 'amber'} size="xs">
                            {a.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-[#14142B]">{a.parentName}</p>
                          <p className="text-[11px] text-[#6B7280]">{a.parentPhone}</p>
                        </td>
                        <td className="py-2.5 px-4 text-[#6B7280]">{a.remarks || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="lg:col-span-5 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#ECEEF4] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#F2545B]" />
              <h4 className="text-sm font-bold text-[#14142B]">Parent Notification History</h4>
            </div>
            {!report?.notifications?.length ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No parent absence notifications dispatched for this period.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEF4] max-h-[420px] overflow-y-auto">
                {report.notifications.map((n: any) => (
                  <div key={n.id} className="p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#14142B]">{n.title}</span>
                      <span className="text-[10.5px] text-[#94A3B8]">
                        {new Date(n.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[#6B7280] leading-relaxed">{n.message}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      To: {n.recipientName} ({n.recipientContact})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

// =====================================================================
// 3. ATTENDANCE ANALYTICS PANEL (Trends, Percentages & Insights)
// =====================================================================
export const AttendanceAnalyticsPanel: React.FC<{
  academicYears: SimpleAcademicYear[];
  classes: SimpleClassItem[];
  defaultAcademicYearId: string;
}> = ({ academicYears, classes, defaultAcademicYearId }) => {
  const [academicYearId, setAcademicYearId] = useState(defaultAcademicYearId);
  const [classId, setClassId] = useState('');
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<any>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ mode: 'analytics', days: String(days) });
      if (academicYearId) qs.set('academicYearId', academicYearId);
      if (classId) qs.set('classId', classId);
      const res = await fetch(`/api/attendance?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setAnalytics(data);
    } finally {
      setLoading(false);
    }
  }, [academicYearId, classId, days]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div data-testid="attendance-analytics-panel" className="space-y-4">
      <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-[#14142B] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#F2545B]" />
            Attendance Analytics &amp; Insights
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Track daily attendance trends, section-wise performance, and threshold compliance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold"
          >
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>

          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold"
          >
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={30}>Last 30 Days</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Card className="p-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
          Computing attendance trends...
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
              <p className="text-xs font-semibold text-[#6B7280]">Overall Attendance</p>
              <p className="text-2xl font-black text-[#F2545B] mt-1">{analytics?.overallPercent ?? 0}%</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
              <p className="text-xs font-semibold text-[#6B7280]">Present / Late Entries</p>
              <p className="text-2xl font-black text-[#14142B] mt-1">{analytics?.presentTotal ?? 0}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
              <p className="text-xs font-semibold text-[#6B7280]">Absent Entries</p>
              <p className="text-2xl font-black text-[#DC2626] mt-1">{analytics?.absentTotal ?? 0}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#ECEEF4]">
              <p className="text-xs font-semibold text-[#6B7280]">On Leave Entries</p>
              <p className="text-2xl font-black text-[#D97706] mt-1">{analytics?.leaveTotal ?? 0}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-5 space-y-3">
              <h4 className="text-sm font-bold text-[#14142B]">Daily Attendance Trend</h4>
              {!analytics?.dailyTrend?.length ? (
                <p className="text-xs text-[#94A3B8] py-6 text-center">No attendance entries recorded in this window.</p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.dailyTrend.map((d: any) => (
                    <div key={d.date} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#14142B]">{d.date}</span>
                        <span className="text-[#6B7280]">
                          {d.present + d.late}/{d.total} ({d.percent}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#F5F6FA] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            d.percent >= 85
                              ? 'bg-[#15803D]'
                              : d.percent >= 75
                              ? 'bg-[#F2545B]'
                              : 'bg-[#DC2626]'
                          }`}
                          style={{ width: `${Math.min(100, d.percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <h4 className="text-sm font-bold text-[#14142B]">Class &amp; Section Breakdown</h4>
              {!analytics?.sectionBreakdown?.length ? (
                <p className="text-xs text-[#94A3B8] py-6 text-center">No section attendance data yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.sectionBreakdown.map((s: any) => (
                    <div key={s.sectionId} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#F0F2F7] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#14142B]">{s.label}</span>
                        <span
                          className={`font-bold ${
                            s.percent >= 75 ? 'text-[#15803D]' : 'text-[#DC2626]'
                          }`}
                        >
                          {s.percent}%
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-[#6B7280]">
                        <span>Present: {s.present}</span>
                        <span>Absent: {s.absent}</span>
                        <span>Leave: {s.leave}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
