'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Download,
  MapPin,
  Printer,
  Repeat,
  CheckCircle2,
  Bell,
  BookOpen,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { downloadTeacherTimetablePdf } from '@/lib/timetable/exportPdf';

const ALL_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;
const JS_DAY_TO_NAME = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

const SUBJECT_PALETTE = [
  'bg-[#E6F7FA] border-[#99E1EC] text-[#164E63]',
  'bg-[#F3EEFE] border-[#D8C7FC] text-[#4C1D95]',
  'bg-[#E7F8EE] border-[#A7E6BE] text-[#14532D]',
  'bg-[#FFF0F1] border-[#FBC4C7] text-[#8F1F26]',
  'bg-[#FEF9C3] border-[#FDE047] text-[#713F12]',
  'bg-[#FFF1EB] border-[#FDBA96] text-[#7C2D12]',
];

function getSubjectTone(subjectName: string): string {
  const n = (subjectName || '').toLowerCase();
  if (n.includes('eng') || n.includes('phonics') || n.includes('lit')) return SUBJECT_PALETTE[0];
  if (n.includes('math') || n.includes('algebra') || n.includes('geom')) return SUBJECT_PALETTE[1];
  if (n.includes('sci') || n.includes('phys') || n.includes('chem') || n.includes('bio') || n.includes('evs'))
    return SUBJECT_PALETTE[2];
  if (n.includes('comp') || n.includes('art') || n.includes('music')) return SUBJECT_PALETTE[3];
  if (n.includes('soc') || n.includes('hist') || n.includes('geo')) return SUBJECT_PALETTE[4];
  if (n.includes('hin') || n.includes('tam') || n.includes('lang')) return SUBJECT_PALETTE[5];

  let hash = 0;
  for (let i = 0; i < n.length; i++) hash = (hash * 31 + n.charCodeAt(i)) % SUBJECT_PALETTE.length;
  return SUBJECT_PALETTE[Math.abs(hash) % SUBJECT_PALETTE.length];
}

function formatTime12(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

function formatDayName(day: string): string {
  if (!day) return '';
  return day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
}

function getMondayIso(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dow = d.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDaysIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

export const TeacherTimetableClient: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [weekStartIso, setWeekStartIso] = useState<string>(() => getMondayIso(new Date()));
  const [selectedDay, setSelectedDay] = useState<string>(() => {
    const todayName = JS_DAY_TO_NAME[new Date().getDay()];
    return todayName === 'SUNDAY' ? 'MONDAY' : todayName;
  });
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  const fetchTeacherTimetable = useCallback(async (yearId: string, weekStart: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (yearId) params.set('academicYearId', yearId);
      if (weekStart) params.set('weekStart', weekStart);

      const res = await fetch(`/api/timetable/teacher?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not load your personal timetable');
        return;
      }
      setData(json);
      if (!yearId && json.selectedAcademicYearId) {
        setSelectedYearId(json.selectedAcademicYearId);
      }
    } catch {
      setError('Network error while loading your personal timetable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeacherTimetable(selectedYearId, weekStartIso);
  }, [fetchTeacherTimetable, selectedYearId, weekStartIso]);

  const periods: Array<{ index: number; label: string; start: string; end: string }> =
    data?.periods || [];
  const breaks: Array<{ afterPeriod: number; label: string; startTime: string; endTime: string }> =
    data?.breaks || [];
  const entries: any[] = data?.entries || [];
  const weekDates: Record<string, string> = data?.week?.dates || {};
  const workingDays: string[] =
    data?.workingDays?.length > 0 ? data.workingDays : [...ALL_DAYS];

  const matrixColumns = useMemo(() => {
    const cols: Array<
      | { type: 'PERIOD'; index: number; label: string; start: string; end: string }
      | { type: 'BREAK'; label: string; start: string; end: string; afterPeriod: number }
    > = [];
    for (const p of periods) {
      cols.push({ type: 'PERIOD', index: p.index, label: p.label, start: p.start, end: p.end });
      const brk = breaks.find((b) => b.afterPeriod === p.index);
      if (brk) {
        cols.push({
          type: 'BREAK',
          label: brk.label,
          start: brk.startTime,
          end: brk.endTime,
          afterPeriod: p.index,
        });
      }
    }
    return cols;
  }, [periods, breaks]);

  const weekRangeLabel = useMemo(() => {
    const startStr = formatShortDate(data?.week?.start || weekStartIso);
    const endStr = formatShortDate(data?.week?.end || addDaysIso(weekStartIso, 5));
    const yearNum = (data?.week?.start || weekStartIso).slice(0, 4);
    return `${startStr} – ${endStr} ${yearNum}`;
  }, [data?.week, weekStartIso]);

  const handleGoToday = () => {
    const now = new Date();
    setWeekStartIso(getMondayIso(now));
    const todayName = JS_DAY_TO_NAME[now.getDay()];
    setSelectedDay(todayName === 'SUNDAY' ? 'MONDAY' : todayName);
  };

  const handleAcknowledgeSub = async (substituteAssignmentId: string) => {
    setAcknowledgingId(substituteAssignmentId);
    try {
      const res = await fetch('/api/timetable/substitutions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: substituteAssignmentId, status: 'ACKNOWLEDGED' }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || 'Could not acknowledge substitute duty', 'error');
        return;
      }
      showToast('Substitute duty acknowledged!', 'success');
      fetchTeacherTimetable(selectedYearId, weekStartIso);
    } catch {
      showToast('Network error acknowledging duty', 'error');
    } finally {
      setAcknowledgingId(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!data?.teacher) return;
    try {
      const fileName = await downloadTeacherTimetablePdf({
        teacherName: data.teacher.name,
        employeeCode: data.teacher.employeeCode,
        academicYearName: data.academicYearName || 'Current Session',
        weekRangeLabel,
        days: workingDays,
        columns: matrixColumns.map((col) =>
          col.type === 'BREAK'
            ? { type: 'BREAK', label: col.label, start: col.start, end: col.end }
            : { type: 'PERIOD', index: col.index, label: col.label, start: col.start, end: col.end }
        ),
        entries: entries.map((e) => ({
          dayOfWeek: e.dayOfWeek,
          periodIndex: e.periodIndex,
          startTime: e.startTime,
          endTime: e.endTime,
          subjectName: e.subjectName,
          className: e.className,
          sectionName: e.sectionName,
          roomNumber: e.roomNumber,
          isSubstituteDuty: e.isSubstituteDuty,
          originalTeacherName: e.originalTeacherName,
        })),
      });
      showToast(`Downloaded ${fileName}`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate PDF', 'error');
    }
  };

  const dayEntries = useMemo(() => {
    return entries
      .filter((e) => e.dayOfWeek === selectedDay)
      .sort((a, b) => a.periodIndex - b.periodIndex);
  }, [entries, selectedDay]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-[22px] font-bold text-[#14142B] tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </span>
            <span>My Teaching Timetable</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Automatically synchronized from published Admin class timetables across all your assigned classes &amp; substitute duties.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={handleDownloadPdf}
            disabled={loading || !data}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            Download PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="w-3.5 h-3.5" />}
          >
            Print Timetable
          </Button>
        </div>
      </div>

      {/* Read-Only Sync Banner + Summary Metrics */}
      {data?.teacher && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
          <Card className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold text-[#6B7280] block">Faculty Identity</span>
              <span className="text-[15px] font-bold text-[#14142B] block mt-0.5">
                {data.teacher.name}
              </span>
              <span className="text-[11px] text-[#8E93A6]">
                {data.teacher.employeeCode} · {data.teacher.department}
              </span>
            </div>
            <span className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </Card>

          <Card className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold text-[#6B7280] block">Weekly Teaching Load</span>
              <span className="text-[22px] font-bold text-[#14142B] tabular-nums block">
                {data.stats?.weeklyTotalClasses ?? 0}
              </span>
              <span className="text-[11px] text-[#8E93A6]">
                {data.stats?.regularClassesCount ?? 0} published · {data.stats?.substituteDutiesCount ?? 0} substitute
              </span>
            </div>
            <span className="w-9 h-9 rounded-xl bg-[#E6F7FA] text-[#0891B2] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
          </Card>

          <Card className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold text-[#6B7280] block">Classes Handled</span>
              <span className="text-[22px] font-bold text-[#14142B] tabular-nums block">
                {data.stats?.distinctClassesCount ?? 0}
              </span>
              <span className="text-[11px] text-[#8E93A6] truncate max-w-[170px] block">
                {(data.stats?.distinctClasses || []).slice(0, 2).join(', ') || 'No published classes yet'}
              </span>
            </div>
            <span className="w-9 h-9 rounded-xl bg-[#F3EEFE] text-[#7C3AED] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </Card>

          <Card className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold text-[#6B7280] block">Today&apos;s Classes</span>
              <span className="text-[22px] font-bold text-[#F2545B] tabular-nums block">
                {data.today?.totalClassesToday ?? 0}
              </span>
              <span className="text-[11px] text-[#8E93A6]">
                {data.today?.freePeriodsCount ?? 0} free · {data.today?.remainingPeriodsCount ?? 0} remaining
              </span>
            </div>
            <span className="w-9 h-9 rounded-xl bg-[#E7F8EE] text-[#16A34A] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </Card>
        </div>
      )}

      {/* Navigation & Filter Bar: Day/Week Toggle | Today | Prev/Next Week | Academic Year */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {/* Day / Week View Switcher */}
          <div className="inline-flex rounded-xl bg-[#F5F6FA] p-1 border border-[#ECEEF4]">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-[#F2545B] text-white shadow-sm'
                  : 'text-[#6B7280] hover:text-[#14142B]'
              }`}
            >
              Week View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'day'
                  ? 'bg-[#F2545B] text-white shadow-sm'
                  : 'text-[#6B7280] hover:text-[#14142B]'
              }`}
            >
              Day View
            </button>
          </div>

          {/* Prev / Today / Next Week Navigation */}
          <div className="inline-flex items-center gap-1 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl px-1.5 py-1">
            <button
              type="button"
              aria-label="Previous Week"
              onClick={() => setWeekStartIso((w) => addDaysIso(w, -7))}
              className="p-1.5 rounded-lg hover:bg-white text-[#4B5563] hover:text-[#14142B] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#F2545B] hover:bg-white transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next Week"
              onClick={() => setWeekStartIso((w) => addDaysIso(w, 7))}
              className="p-1.5 rounded-lg hover:bg-white text-[#4B5563] hover:text-[#14142B] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <span className="text-xs font-bold text-[#14142B] px-2">{weekRangeLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label className="font-bold text-[#14142B]">Academic Year:</label>
            <select
              aria-label="Academic Year"
              value={selectedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {(data?.academicYears || []).map((y: any) => (
                <option key={y.id} value={y.id}>
                  {y.name} {y.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>
          <Badge variant="success">Published Master Sync (Read-Only)</Badge>
        </div>
      </Card>

      {error && (
        <Card className="p-5 bg-[#FFF0F1] border-[#F2545B]/40 text-xs text-[#B91C1C] font-semibold">
          {error}
        </Card>
      )}

      {loading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : viewMode === 'week' ? (
        /* WEEK VIEW MATRIX (Monday to Saturday) */
        <Card className="print-container overflow-hidden">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-[#14142B]">
                Weekly Personal Timetable — {data?.teacher?.name}
              </CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Consolidated view across all classes &amp; sections · {weekRangeLabel}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <Badge variant="info">{periods.length} Periods/Day</Badge>
              <Badge variant="amber">
                {data?.stats?.substituteDutiesCount ?? 0} Substitute Duties
              </Badge>
            </div>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#FAFBFD] text-[#14142B] font-bold border-y border-[#ECEEF4]">
                <tr>
                  <th className="p-3 w-32 border-r border-[#ECEEF4]">Day / Period</th>
                  {matrixColumns.map((col, idx) =>
                    col.type === 'BREAK' ? (
                      <th
                        key={`brk-${idx}`}
                        className="p-2 border-r border-[#ECEEF4] bg-[#FEF9C3]/40 text-center w-16"
                      >
                        <div className="flex flex-col items-center gap-0.5 text-[#A16207]">
                          <Coffee className="w-3.5 h-3.5" />
                          <span className="text-[10px] font-bold leading-tight">{col.label}</span>
                          <span className="text-[9.5px] font-normal">
                            {formatTime12(col.start)}
                          </span>
                        </div>
                      </th>
                    ) : (
                      <th key={`p-${col.index}`} className="p-3 border-r border-[#ECEEF4] min-w-[162px]">
                        <div>
                          <span className="text-[#14142B]">{col.label}</span>
                          <span className="block text-[11px] text-[#6B7280] font-normal mt-0.5">
                            {formatTime12(col.start)} – {formatTime12(col.end)}
                          </span>
                        </div>
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF4]">
                {workingDays.map((day) => {
                  const isTodayRow = data?.today?.date === weekDates[day];
                  return (
                    <tr
                      key={day}
                      className={isTodayRow ? 'bg-[#FFF8F8]/60' : 'hover:bg-[#FAFBFD]/60'}
                    >
                      <td className="p-3 font-bold text-[#14142B] bg-[#FAFBFD] border-r border-[#ECEEF4]">
                        <div className="flex flex-col">
                          <span className="uppercase tracking-wider text-xs flex items-center gap-1.5">
                            {formatDayName(day)}
                            {isTodayRow && (
                              <span className="w-2 h-2 rounded-full bg-[#F2545B]" title="Today" />
                            )}
                          </span>
                          {weekDates[day] && (
                            <span className="text-[10.5px] font-normal text-[#8E93A6] mt-0.5">
                              {formatShortDate(weekDates[day])}
                            </span>
                          )}
                        </div>
                      </td>

                      {matrixColumns.map((col, idx) => {
                        if (col.type === 'BREAK') {
                          return (
                            <td
                              key={`brk-cell-${day}-${idx}`}
                              className="p-1.5 border-r border-[#ECEEF4] bg-[#FEF9C3]/25 text-center align-middle"
                            >
                              <span className="text-[10px] font-semibold text-[#A16207]">
                                {col.label.split(' ')[0]}
                              </span>
                            </td>
                          );
                        }

                        const slot = entries.find(
                          (e) => e.dayOfWeek === day && e.periodIndex === col.index
                        );

                        return (
                          <td
                            key={`cell-${day}-${col.index}`}
                            className="p-2 border-r border-[#ECEEF4] align-top"
                          >
                            {slot ? (
                              <div
                                className={`p-2.5 rounded-xl border space-y-1.5 ${
                                  slot.isSubstituteDuty
                                    ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#78350F]'
                                    : getSubjectTone(slot.subjectName)
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                                    Period {slot.periodIndex}
                                  </span>
                                  {slot.isSubstituteDuty ? (
                                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#F59E0B] text-white">
                                      <Repeat className="w-2.5 h-2.5" /> Substitute Duty
                                    </span>
                                  ) : slot.coveredByTeacherName ? (
                                    <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-white/80 text-[#6B7280]">
                                      Covered
                                    </span>
                                  ) : null}
                                </div>

                                <p className="font-bold text-[13px] leading-snug">
                                  {slot.subjectName}
                                </p>

                                <p className="text-[11.5px] font-semibold">
                                  {slot.className} · Section {slot.sectionName}
                                </p>

                                <div className="flex items-center justify-between gap-1 text-[10.5px] opacity-85 pt-1 border-t border-black/10">
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{slot.roomNumber}</span>
                                  </span>
                                  <span className="shrink-0 font-semibold">
                                    {formatTime12(slot.startTime)} – {formatTime12(slot.endTime)}
                                  </span>
                                </div>

                                {slot.isSubstituteDuty && slot.originalTeacherName && (
                                  <div className="pt-1 border-t border-amber-300/60 flex items-center justify-between gap-1">
                                    <span className="text-[10px] font-medium truncate">
                                      For: {slot.originalTeacherName}
                                    </span>
                                    {slot.substituteStatus === 'ASSIGNED' &&
                                    slot.substituteAssignmentId ? (
                                      <button
                                        type="button"
                                        disabled={acknowledgingId === slot.substituteAssignmentId}
                                        onClick={() =>
                                          handleAcknowledgeSub(slot.substituteAssignmentId)
                                        }
                                        className="text-[10px] font-bold text-[#B45309] bg-white px-1.5 py-0.5 rounded border border-amber-400 hover:bg-amber-100 cursor-pointer shrink-0"
                                      >
                                        {acknowledgingId === slot.substituteAssignmentId
                                          ? '...'
                                          : 'Acknowledge'}
                                      </button>
                                    ) : (
                                      <span className="text-[10px] font-bold text-[#15803D] inline-flex items-center gap-0.5">
                                        <CheckCircle2 className="w-3 h-3" /> Ack
                                      </span>
                                    )}
                                  </div>
                                )}

                                {slot.coveredByTeacherName && (
                                  <p className="text-[10px] italic opacity-80">
                                    Covered by {slot.coveredByTeacherName}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="h-[88px] rounded-xl border border-dashed border-[#ECEEF4] bg-[#FAFBFD]/60 flex items-center justify-center text-[11px] text-[#B4B9C7]">
                                Free Period
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* DAY VIEW */
        <Card className="p-5 space-y-5 print-container">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {workingDays.map((day) => {
                const active = day === selectedDay;
                const count = entries.filter((e) => e.dayOfWeek === day).length;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#F2545B] text-white border-[#F2545B]'
                        : 'bg-[#FAFBFD] text-[#4B5563] border-[#ECEEF4] hover:border-[#F2545B]/50'
                    }`}
                  >
                    {formatDayName(day)}
                    {weekDates[day] ? ` (${formatShortDate(weekDates[day])})` : ''} · {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            {periods.map((p) => {
              const slot = dayEntries.find((e) => e.periodIndex === p.index);
              return (
                <div
                  key={p.index}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    slot
                      ? slot.isSubstituteDuty
                        ? 'bg-[#FFFBEB] border-[#F59E0B]'
                        : getSubjectTone(slot.subjectName)
                      : 'bg-[#FAFBFD] border-dashed border-[#E2E5EE]'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-4">
                    <div className="min-w-[125px]">
                      <span className="text-xs font-bold block text-[#14142B]">{p.label}</span>
                      <span className="text-[11px] opacity-80 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        {formatTime12(slot?.startTime || p.start)} –{' '}
                        {formatTime12(slot?.endTime || p.end)}
                      </span>
                    </div>

                    {slot ? (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-bold">{slot.subjectName}</span>
                          <Badge variant="info" size="xs">
                            {slot.className} – Section {slot.sectionName}
                          </Badge>
                          {slot.isSubstituteDuty && (
                            <Badge variant="amber" size="xs">
                              Substitute Duty · For {slot.originalTeacherName}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs opacity-85 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{slot.roomNumber}</span>
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-[#9CA3AF]">
                        Free Period — No class scheduled
                      </span>
                    )}
                  </div>

                  {slot?.isSubstituteDuty &&
                    slot.substituteStatus === 'ASSIGNED' &&
                    slot.substituteAssignmentId && (
                      <Button
                        size="xs"
                        variant="primary"
                        isLoading={acknowledgingId === slot.substituteAssignmentId}
                        onClick={() => handleAcknowledgeSub(slot.substituteAssignmentId)}
                      >
                        Acknowledge Duty
                      </Button>
                    )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Notifications Panel */}
      {(data?.notifications || []).length > 0 && (
        <Card className="p-5 space-y-3 no-print">
          <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#F2545B]" />
            <span>Timetable &amp; Substitution Notifications</span>
          </h3>
          <div className="divide-y divide-[#F0F2F7]">
            {data.notifications.map((n: any) => (
              <div key={n.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#14142B]">{n.title}</p>
                  <p className="text-[#4B5563] mt-0.5">{n.message}</p>
                </div>
                <Badge variant={n.type === 'SUBSTITUTE_ALERT' ? 'amber' : 'info'} size="xs">
                  {n.type === 'SUBSTITUTE_ALERT' ? 'Substitute' : 'Published Update'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
