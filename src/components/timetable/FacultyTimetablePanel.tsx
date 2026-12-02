'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CalendarDays,
  Clock,
  Coffee,
  Download,
  Printer,
  MapPin,
  BookOpen,
  Layers,
  Users,
  Repeat,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/formatters';
import { downloadTeacherTimetablePdf } from '@/lib/timetable/exportPdf';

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

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

export interface FacultyTimetablePanelProps {
  initialAcademicYearId?: string;
}

export const FacultyTimetablePanel: React.FC<FacultyTimetablePanelProps> = ({
  initialAcademicYearId = '',
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedYearId, setSelectedYearId] = useState(initialAcademicYearId);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [viewScope, setViewScope] = useState<'week' | 'today'>('week');

  const fetchFacultyTimetable = useCallback(
    async (yearId: string, departmentId: string, teacherId: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (yearId) params.set('academicYearId', yearId);
        if (departmentId) params.set('departmentId', departmentId);
        if (teacherId) params.set('teacherId', teacherId);

        const res = await fetch(`/api/timetable/faculty?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Failed to load faculty timetable');
          return;
        }
        setData(json);
        if (!yearId && json.selectedAcademicYearId) {
          setSelectedYearId(json.selectedAcademicYearId);
        }
        if (json.selectedFaculty?.id && json.selectedFaculty.id !== teacherId) {
          setSelectedTeacherId(json.selectedFaculty.id);
        } else if (!json.selectedFaculty && teacherId) {
          setSelectedTeacherId('');
        }
      } catch {
        setError('Network error loading faculty timetable.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchFacultyTimetable(selectedYearId, selectedDepartmentId, selectedTeacherId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleYearChange = (newYearId: string) => {
    setSelectedYearId(newYearId);
    fetchFacultyTimetable(newYearId, selectedDepartmentId, selectedTeacherId);
  };

  const handleDepartmentChange = (newDeptId: string) => {
    setSelectedDepartmentId(newDeptId);
    setSelectedTeacherId('');
    fetchFacultyTimetable(selectedYearId, newDeptId, '');
  };

  const handleTeacherChange = (newTeacherId: string) => {
    setSelectedTeacherId(newTeacherId);
    fetchFacultyTimetable(selectedYearId, selectedDepartmentId, newTeacherId);
  };

  const periods: Array<{ index: number; label: string; start: string; end: string }> =
    data?.periods || [];
  const breaks: Array<{ afterPeriod: number; label: string; startTime: string; endTime: string }> =
    data?.breaks || [];
  const workingDays: string[] = data?.workingDays || [
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  const entries: any[] = data?.entries || [];
  const weekDates: Record<string, string> = data?.week?.dates || {};
  const todayDay: string = data?.todayDayOfWeek || '';
  const selectedFaculty = data?.selectedFaculty || null;
  const statusInfo = data?.statusInfo || {
    hasPublishedTimetable: false,
    publishedSlotsCount: 0,
    unpublishedDraftSlotsCount: 0,
    lastPublishedAt: null,
  };
  const summary = data?.summary || {
    totalPeriodsPerWeek: 0,
    totalClassesHandled: 0,
    classesHandled: [],
    subjectsHandledCount: 0,
    subjectsHandled: [],
    sectionsHandledCount: 0,
    sectionsHandled: [],
    freePeriodsPerWeek: 0,
    substituteDutiesCount: 0,
  };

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

  const displayedDays = useMemo(() => {
    if (viewScope === 'today') {
      return workingDays.includes(todayDay) ? [todayDay] : [workingDays[0]];
    }
    return workingDays;
  }, [viewScope, workingDays, todayDay]);

  const weekRangeLabel = useMemo(() => {
    const startStr = formatShortDate(data?.week?.start);
    const endStr = formatShortDate(data?.week?.end);
    const yr = (data?.week?.start || '').slice(0, 4);
    return startStr && endStr ? `${startStr} – ${endStr} ${yr}` : 'Weekly Schedule';
  }, [data?.week]);

  const handleDownloadPdf = async () => {
    if (!selectedFaculty) return;
    try {
      const fileName = await downloadTeacherTimetablePdf({
        teacherName: selectedFaculty.name,
        employeeCode: selectedFaculty.employeeCode,
        academicYearName: data?.academicYearName || 'Current Session',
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
      showToast(err?.message || 'Failed to export faculty timetable PDF', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Filter & Status Bar */}
      <Card className="p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Academic Year Selector */}
            <div className="flex items-center gap-2">
              <label className="font-bold text-[#14142B]">Academic Year:</label>
              <select
                aria-label="Faculty Academic Year"
                value={selectedYearId}
                onChange={(e) => handleYearChange(e.target.value)}
                className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
              >
                {(data?.academicYears || []).map((y: any) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.isCurrent ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Optional Department Filter (if departments configured) */}
            {(data?.departments || []).length > 0 && (
              <div className="flex items-center gap-2">
                <label className="font-bold text-[#14142B]">Department:</label>
                <select
                  aria-label="Department Filter"
                  value={selectedDepartmentId}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                >
                  <option value="">All Departments</option>
                  {(data?.departments || []).map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Faculty Selector (live from Teachers & HR) */}
            <div className="flex items-center gap-2">
              <label className="font-bold text-[#14142B]">Faculty:</label>
              <select
                aria-label="Select Faculty"
                value={selectedTeacherId}
                onChange={(e) => handleTeacherChange(e.target.value)}
                className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B] min-w-[230px]"
              >
                {(data?.facultyList || []).length === 0 ? (
                  <option value="">No active faculty in this department</option>
                ) : (
                  (data?.facultyList || []).map((f: any) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.employeeCode}) · {f.publishedPeriodsCount}P/wk
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Published / Draft Status Badges */}
          <div className="flex flex-wrap items-center gap-2">
            {statusInfo.hasPublishedTimetable ? (
              <Badge variant="success">
                Published Sync ({statusInfo.publishedSlotsCount} Active Slots)
              </Badge>
            ) : (
              <Badge variant="slate">No Published Schedule</Badge>
            )}
            {statusInfo.unpublishedDraftSlotsCount > 0 && (
              <Badge variant="amber">
                {statusInfo.unpublishedDraftSlotsCount} Unpublished Draft Slot
                {statusInfo.unpublishedDraftSlotsCount > 1 ? 's' : ''} (Hidden)
              </Badge>
            )}
          </div>
        </div>

        {/* Sub-row: Selected Faculty Info + Actions (View Full Week, Print, Download PDF) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0F2F7]">
          <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-x-4 gap-y-1">
            {selectedFaculty ? (
              <>
                <span className="inline-flex items-center gap-1.5 font-bold text-[#14142B]">
                  <GraduationCap className="w-4 h-4 text-[#F2545B]" />
                  {selectedFaculty.name}
                </span>
                <span>{selectedFaculty.designation}</span>
                <span>{selectedFaculty.departmentName}</span>
                {statusInfo.lastPublishedAt && (
                  <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Last Published: {formatDate(statusInfo.lastPublishedAt, 'dd MMM yyyy, hh:mm a')}
                  </span>
                )}
              </>
            ) : (
              <span>Select a faculty member to view their consolidated published schedule.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={viewScope === 'week' ? 'secondary' : 'outline'}
              onClick={() => setViewScope(viewScope === 'week' ? 'today' : 'week')}
              leftIcon={<CalendarDays className="w-3.5 h-3.5" />}
            >
              {viewScope === 'week' ? `Today Only (${formatDayName(todayDay)})` : 'View Full Week'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selectedFaculty || entries.length === 0}
              onClick={() => window.print()}
              leftIcon={<Printer className="w-3.5 h-3.5" />}
            >
              Print Faculty Timetable
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!selectedFaculty || entries.length === 0}
              onClick={handleDownloadPdf}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Download PDF
            </Button>
          </div>
        </div>
      </Card>

      {/* Faculty Summary KPI Strip (6 Metrics) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 no-print">
        <Card className="p-4">
          <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#F2545B]" /> Teaching Periods / Wk
          </span>
          <p className="text-[22px] font-bold text-[#14142B] tabular-nums mt-1">
            {summary.totalPeriodsPerWeek}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#7C3AED]" /> Classes Handled
          </span>
          <p className="text-[22px] font-bold text-[#14142B] tabular-nums mt-1">
            {summary.totalClassesHandled}
          </p>
          <p className="text-[10.5px] text-[#8E93A6] truncate">
            {summary.classesHandled.join(', ') || '—'}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#0891B2]" /> Subjects Handled
          </span>
          <p className="text-[22px] font-bold text-[#14142B] tabular-nums mt-1">
            {summary.subjectsHandledCount}
          </p>
          <p className="text-[10.5px] text-[#8E93A6] truncate">
            {summary.subjectsHandled.join(', ') || '—'}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#16A34A]" /> Sections Handled
          </span>
          <p className="text-[22px] font-bold text-[#14142B] tabular-nums mt-1">
            {summary.sectionsHandledCount}
          </p>
          <p className="text-[10.5px] text-[#8E93A6] truncate">
            {summary.sectionsHandled.join(', ') || '—'}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1.5">
            <Coffee className="w-3.5 h-3.5 text-[#64748B]" /> Free Periods / Wk
          </span>
          <p className="text-[22px] font-bold text-[#14142B] tabular-nums mt-1">
            {summary.freePeriodsPerWeek}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1.5">
            <Repeat className="w-3.5 h-3.5 text-[#D97706]" /> Substitute Duties
          </span>
          <p className="text-[22px] font-bold text-[#D97706] tabular-nums mt-1">
            {summary.substituteDutiesCount}
          </p>
        </Card>
      </div>

      {error && (
        <Card className="p-4 bg-[#FFF0F1] border-[#F2545B]/40 text-xs text-[#B91C1C] font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      {/* Main Consolidated Faculty Weekly Timetable Grid */}
      {loading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : entries.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center mx-auto">
            <CalendarDays className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[#14142B]">
            No published timetable assignments found for this faculty member.
          </h3>
          <p className="text-xs text-[#6B7280] max-w-md mx-auto">
            {statusInfo.unpublishedDraftSlotsCount > 0
              ? `This faculty member currently has ${statusInfo.unpublishedDraftSlotsCount} slot(s) in unpublished drafts. Publish the class timetable in Timetable Matrix to make them active here.`
              : 'Assign this faculty member to periods inside Timetable Matrix and publish the class timetable to automatically populate their weekly schedule.'}
          </p>
        </Card>
      ) : (
        <Card className="print-container overflow-hidden">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-[#14142B]">
                <span>
                  Faculty Timetable: {selectedFaculty?.name} ({selectedFaculty?.employeeCode})
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] bg-[#E7F8EE] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" /> Live Published View
                </span>
              </CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Consolidated schedule across all published class timetables · Session{' '}
                {data?.academicYearName} · {weekRangeLabel}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-[#6B7280]">
              <span>
                {summary.totalPeriodsPerWeek} slot{summary.totalPeriodsPerWeek === 1 ? '' : 's'} ·{' '}
                {periods.length} periods/day
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleDownloadPdf}
                leftIcon={<Download className="w-3.5 h-3.5 text-[#F2545B]" />}
                className="no-print"
              >
                Download PDF
              </Button>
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
                        key={`fbrk-${idx}`}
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
                      <th key={`fp-${col.index}`} className="p-3 border-r border-[#ECEEF4] min-w-[158px]">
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
                {displayedDays.map((day) => {
                  const isToday = day === todayDay;
                  return (
                    <tr
                      key={day}
                      className={isToday ? 'bg-[#FFF5F5]/70' : 'hover:bg-[#FAFBFD]/60'}
                    >
                      <td
                        className={`p-3 font-bold border-r border-[#ECEEF4] ${
                          isToday ? 'bg-[#FFF0F1] text-[#B91C1C]' : 'bg-[#FAFBFD] text-[#14142B]'
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="uppercase tracking-wider text-xs flex items-center gap-1.5">
                            {formatDayName(day)}
                            {isToday && (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-[#F2545B] text-white normal-case">
                                Today
                              </span>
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
                              key={`fbrk-cell-${day}-${idx}`}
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
                            key={`fcell-${day}-${col.index}`}
                            className="p-2 border-r border-[#ECEEF4] align-top"
                          >
                            {slot ? (
                              <div
                                className={`p-2.5 rounded-xl border space-y-1 transition-all ${
                                  slot.isSubstituteDuty
                                    ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#78350F]'
                                    : getSubjectTone(slot.subjectName)
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <p className="font-bold text-[12.5px] leading-snug">
                                    {slot.subjectName}
                                  </p>
                                  {slot.isSubstituteDuty && (
                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#F59E0B] text-white shrink-0">
                                      <Repeat className="w-2.5 h-2.5" /> Sub
                                    </span>
                                  )}
                                </div>

                                <p className="text-[11.5px] font-semibold">
                                  {slot.className} – Section {slot.sectionName}
                                </p>

                                <div className="flex items-center justify-between gap-1 text-[10px] opacity-80 pt-1 border-t border-black/10">
                                  <span className="inline-flex items-center gap-0.5 truncate">
                                    <MapPin className="w-2.5 h-2.5 shrink-0" />
                                    <span className="truncate">{slot.roomNumber}</span>
                                  </span>
                                  <span className="shrink-0 font-semibold">
                                    {formatTime12(slot.startTime)}
                                  </span>
                                </div>

                                {slot.isSubstituteDuty && slot.originalTeacherName && (
                                  <p className="text-[10px] font-medium text-[#92400E] pt-0.5">
                                    For: {slot.originalTeacherName}
                                  </p>
                                )}
                                {slot.coveredByTeacherName && (
                                  <p className="text-[10px] italic opacity-80 pt-0.5">
                                    Covered by {slot.coveredByTeacherName}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="h-[78px] rounded-xl border border-dashed border-[#ECEEF4] bg-[#FAFBFD]/60 flex items-center justify-center text-[11px] text-[#B4B9C7]">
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
      )}
    </div>
  );
};
