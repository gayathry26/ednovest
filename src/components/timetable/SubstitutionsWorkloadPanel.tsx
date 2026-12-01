'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  UserCheck,
  UserX,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  BarChart3,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { showToast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { FORM_STYLES } from '@/lib/designSystem';

export const SubstitutionBoardView: React.FC<{ academicYearId?: string }> = ({
  academicYearId,
}) => {
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [board, setBoard] = useState<any>(null);
  const [selectedCandidates, setSelectedCandidates] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [markTeacherId, setMarkTeacherId] = useState('');
  const [markingAbsent, setMarkingAbsent] = useState(false);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ date: dateStr });
      if (academicYearId) qs.set('academicYearId', academicYearId);
      const res = await fetch(`/api/timetable/substitutions?${qs.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load substitution board');
      setBoard(data);

      // Pre-select top-ranked free candidate for uncovered slots
      const defaults: Record<string, string> = {};
      for (const slot of data.affectedSlots || []) {
        if (slot.assignment?.substituteTeacherId) {
          defaults[slot.timetableEntryId] = slot.assignment.substituteTeacherId;
        } else if (slot.candidates?.[0]?.teacherId) {
          defaults[slot.timetableEntryId] = slot.candidates[0].teacherId;
        }
      }
      setSelectedCandidates(defaults);

      if (!markTeacherId && data.activeTeachers?.length > 0) {
        const firstPresent = data.activeTeachers.find((t: any) => !t.isAbsent);
        if (firstPresent) setMarkTeacherId(firstPresent.teacherId);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [dateStr, academicYearId, markTeacherId]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const handleMarkTeacherStatus = async (
    teacherProfileId: string,
    status: 'ABSENT' | 'PRESENT'
  ) => {
    if (!teacherProfileId) return;
    setMarkingAbsent(true);
    try {
      const res = await fetch('/api/timetable/substitutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'MARK_TEACHER_ABSENT',
          teacherProfileId,
          dateStr,
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update teacher status');
      showToast(
        status === 'ABSENT'
          ? 'Teacher marked absent — affected periods loaded.'
          : 'Teacher marked present again.',
        'success'
      );
      await loadBoard();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setMarkingAbsent(false);
    }
  };

  const handleAssignSubstitute = async (slot: any) => {
    const substituteTeacherId = selectedCandidates[slot.timetableEntryId];
    if (!substituteTeacherId) {
      showToast('Select an eligible free teacher first.', 'warning');
      return;
    }
    setAssigningId(slot.timetableEntryId);
    try {
      const res = await fetch('/api/timetable/substitutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateStr,
          timetableEntryId: slot.timetableEntryId,
          substituteTeacherId,
          reason: slot.absentReason || 'Teacher absence coverage',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assignment failed');
      showToast(
        `Substitute assigned for ${slot.className}-${slot.sectionName} (Period ${slot.periodIndex}) & notified!`,
        'success'
      );
      await loadBoard();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setAssigningId(null);
    }
  };

  const handleStatusUpdate = async (id: string, status: string) => {
    try {
      const res = await fetch('/api/timetable/substitutions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status update failed');
      showToast(`Substitution updated to ${status}`, 'success');
      await loadBoard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-[#14142B]">Date:</label>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-semibold text-[#14142B]"
            />
          </div>
          {board?.dayOfWeek && (
            <Badge variant="slate" size="xs">
              {board.dayOfWeek}
            </Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={loadBoard}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>

        {board?.canManage && board?.activeTeachers?.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={markTeacherId}
              onChange={(e) => setMarkTeacherId(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-medium text-[#14142B] max-w-[240px]"
            >
              {board.activeTeachers.map((t: any) => (
                <option key={t.teacherId} value={t.teacherId}>
                  {t.name} ({t.periodsToday}p today){t.isAbsent ? ' — ABSENT' : ''}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="danger"
              isLoading={markingAbsent}
              leftIcon={<UserX className="w-3.5 h-3.5" />}
              onClick={() => handleMarkTeacherStatus(markTeacherId, 'ABSENT')}
            >
              Mark Absent
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <TableSkeleton columns={5} rows={4} />
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Absent Faculty"
              value={board?.summary?.absentTeacherCount ?? 0}
              subtitle="From Staff Attendance & Leave"
              variant="coral"
              icon={<UserX className="w-5 h-5" />}
            />
            <StatCard
              title="Affected Periods"
              value={board?.summary?.affectedSlotCount ?? 0}
              subtitle={`Published slots on ${board?.dayOfWeek || ''}`}
              variant="amber"
              icon={<Clock className="w-5 h-5" />}
            />
            <StatCard
              title="Covered Periods"
              value={board?.summary?.coveredSlotCount ?? 0}
              subtitle="Substitutes assigned"
              variant="emerald"
              icon={<CheckCircle2 className="w-5 h-5" />}
            />
            <StatCard
              title="Uncovered Alerts"
              value={board?.summary?.uncoveredSlotCount ?? 0}
              subtitle="Needs immediate teacher"
              variant="rose"
              icon={<AlertTriangle className="w-5 h-5" />}
            />
          </div>

          {/* Absent Teachers Chips */}
          {board?.absentTeachers?.length > 0 && (
            <Card className="p-4 space-y-2.5">
              <p className="text-xs font-bold text-[#14142B]">
                Absent / On-Leave Teachers on {board.date}
              </p>
              <div className="flex flex-wrap gap-2">
                {board.absentTeachers.map((t: any) => (
                  <div
                    key={t.teacherId}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FFF0F1] border border-[#FBC4C7] text-xs"
                  >
                    <span className="font-bold text-[#8F1F26]">{t.name}</span>
                    <span className="text-[#6B7280]">
                      ({t.coveredPeriods}/{t.affectedPeriods} covered)
                    </span>
                    {board.canManage && (
                      <button
                        type="button"
                        onClick={() => handleMarkTeacherStatus(t.teacherId, 'PRESENT')}
                        className="text-[11px] font-semibold text-[#F2545B] hover:underline ml-1 cursor-pointer"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Affected Periods Auto-Finder Table */}
          <Card className="p-5 space-y-4">
            <CardHeader className="p-0">
              <div>
                <CardTitle>Rule-Based Free Teacher Auto-Finder</CardTitle>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Ranks conflict-free teachers by subject match, class familiarity, and lowest daily/weekly period load
                </p>
              </div>
            </CardHeader>

            {!board?.affectedSlots?.length ? (
              <div className="p-8 rounded-2xl border border-dashed border-[#ECEEF4] bg-[#FAFBFD] text-center text-xs text-[#6B7280]">
                No uncovered published timetable periods for absent teachers on{' '}
                <strong>{board?.date}</strong> ({board?.dayOfWeek}). Use <strong>Mark Absent</strong>{' '}
                above to simulate or record a teacher absence.
              </div>
            ) : (
              <div className="space-y-3">
                {board.affectedSlots.map((slot: any) => (
                  <div
                    key={slot.timetableEntryId}
                    className={`p-4 rounded-2xl border transition-colors ${
                      slot.assignment
                        ? 'bg-[#E7F8EE]/40 border-[#A7E6BE]'
                        : 'bg-white border-[#ECEEF4]'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="slate" size="xs">
                            Period {slot.periodIndex} ({slot.startTime}–{slot.endTime})
                          </Badge>
                          <span className="text-sm font-bold text-[#14142B]">
                            {slot.className} — Section {slot.sectionName}
                          </span>
                          <Badge variant="info" size="xs">
                            {slot.subjectName}
                          </Badge>
                          <span className="text-xs text-[#6B7280]">{slot.roomLabel}</span>
                        </div>
                        <p className="text-xs text-[#6B7280]">
                          Absent Teacher:{' '}
                          <strong className="text-[#14142B]">{slot.absentTeacherName}</strong> •{' '}
                          {slot.absentReason}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {slot.assignment ? (
                          <>
                            <Badge variant="success" size="xs">
                              Covered by {slot.assignment.substituteTeacherName} ({slot.assignment.status})
                            </Badge>
                            {slot.assignment.status === 'ASSIGNED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  handleStatusUpdate(slot.assignment.id, 'ACKNOWLEDGED')
                                }
                              >
                                Acknowledge
                              </Button>
                            )}
                            {slot.assignment.status !== 'COMPLETED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  handleStatusUpdate(slot.assignment.id, 'COMPLETED')
                                }
                              >
                                Complete
                              </Button>
                            )}
                            {board.canManage && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() =>
                                  handleStatusUpdate(slot.assignment.id, 'CANCELLED')
                                }
                                leftIcon={<XCircle className="w-3.5 h-3.5" />}
                              >
                                Cancel
                              </Button>
                            )}
                          </>
                        ) : board.canManage ? (
                          slot.candidates.length === 0 ? (
                            <Badge variant="danger" size="xs">
                              No conflict-free teacher available for P{slot.periodIndex}
                            </Badge>
                          ) : (
                            <>
                              <select
                                value={selectedCandidates[slot.timetableEntryId] || ''}
                                onChange={(e) =>
                                  setSelectedCandidates((prev) => ({
                                    ...prev,
                                    [slot.timetableEntryId]: e.target.value,
                                  }))
                                }
                                className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-semibold text-[#14142B] min-w-[260px]"
                              >
                                {slot.candidates.map((c: any) => (
                                  <option key={c.teacherId} value={c.teacherId}>
                                    {c.name} — {c.matchTags.join(' • ')}
                                  </option>
                                ))}
                              </select>
                              <Button
                                size="sm"
                                variant="primary"
                                isLoading={assigningId === slot.timetableEntryId}
                                leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                                onClick={() => handleAssignSubstitute(slot)}
                              >
                                Assign Substitute
                              </Button>
                            </>
                          )
                        ) : (
                          <Badge variant="amber" size="xs">
                            Awaiting Admin Substitution
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

export const WorkloadMatrixView: React.FC<{ academicYearId?: string }> = ({
  academicYearId,
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const loadWorkload = useCallback(async () => {
    setLoading(true);
    try {
      const qs = academicYearId ? `?academicYearId=${encodeURIComponent(academicYearId)}` : '';
      const res = await fetch(`/api/timetable/workload${qs}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load workload matrix');
      setData(json);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [academicYearId]);

  useEffect(() => {
    loadWorkload();
  }, [loadWorkload]);

  if (loading) return <TableSkeleton columns={8} rows={6} />;

  const teachers = (data?.teachers || []).filter((t: any) =>
    statusFilter === 'ALL' ? true : t.loadStatus === statusFilter
  );

  const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Faculty"
          value={data?.summary?.totalTeachers ?? 0}
          subtitle={`${data?.summary?.totalScheduledSlots ?? 0} published periods/wk`}
          variant="coral"
          icon={<BarChart3 className="w-5 h-5" />}
        />
        <StatCard
          title="Average Load"
          value={`${data?.summary?.avgPeriodsPerWeek ?? 0} / wk`}
          subtitle={`CBSE norm: max ${data?.norms?.maxWeeklyPeriods ?? 30}p/wk`}
          variant="blue"
          icon={<Clock className="w-5 h-5" />}
        />
        <StatCard
          title="Optimal Load"
          value={data?.summary?.optimalCount ?? 0}
          subtitle="18–30 periods / week"
          variant="emerald"
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          title="Overloaded / Unassigned"
          value={`${data?.summary?.overloadedCount ?? 0} / ${data?.summary?.unassignedCount ?? 0}`}
          subtitle=">30p/wk or 0 scheduled"
          variant="amber"
          icon={<AlertTriangle className="w-5 h-5" />}
        />
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>Teacher Weekly Workload Matrix</CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Live period counts computed from published timetables plus monthly substitution coverage
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-semibold text-[#14142B]"
            >
              <option value="ALL">All Faculty</option>
              <option value="OVERLOADED">Overloaded (&gt;30p)</option>
              <option value="OPTIMAL">Optimal (18–30p)</option>
              <option value="UNDERUTILIZED">Underutilized (&lt;18p)</option>
              <option value="UNASSIGNED">Unassigned (0p)</option>
            </select>
            <Button
              size="sm"
              variant="outline"
              onClick={loadWorkload}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                <th className="p-3 font-semibold">Teacher</th>
                {DAYS.map((d) => (
                  <th key={d} className="p-2.5 font-semibold text-center">
                    {d.slice(0, 3)}
                  </th>
                ))}
                <th className="p-3 font-semibold text-center">Weekly Load</th>
                <th className="p-3 font-semibold text-center">Subs (Mo)</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F6FA]">
              {teachers.map((t: any) => {
                const badgeVariant =
                  t.loadStatus === 'OVERLOADED'
                    ? 'danger'
                    : t.loadStatus === 'OPTIMAL'
                    ? 'success'
                    : t.loadStatus === 'UNDERUTILIZED'
                    ? 'amber'
                    : 'slate';
                const barColor =
                  t.loadStatus === 'OVERLOADED'
                    ? 'bg-[#F2545B]'
                    : t.loadStatus === 'OPTIMAL'
                    ? 'bg-[#10B981]'
                    : 'bg-[#F59E0B]';

                return (
                  <tr key={t.teacherId} className="hover:bg-[#FAFBFD]">
                    <td className="p-3">
                      <p className="font-bold text-[#14142B]">{t.name}</p>
                      <p className="text-[11px] text-[#6B7280]">
                        {t.employeeId} • {t.specialization}
                      </p>
                      {t.classesHandled.length > 0 && (
                        <p className="text-[10.5px] text-[#94A3B8] mt-0.5 truncate max-w-[220px]">
                          {t.classesHandled.join(', ')}
                        </p>
                      )}
                    </td>
                    {DAYS.map((d) => {
                      const cnt = t.dailyBreakdown[d] || 0;
                      return (
                        <td key={d} className="p-2 text-center">
                          <span
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold ${
                              cnt > 6
                                ? 'bg-[#FFF0F1] text-[#D93D44]'
                                : cnt >= 4
                                ? 'bg-[#E7F8EE] text-[#15803D]'
                                : cnt > 0
                                ? 'bg-[#F5F6FA] text-[#14142B]'
                                : 'text-[#CBD5E1]'
                            }`}
                          >
                            {cnt}
                          </span>
                        </td>
                      );
                    })}
                    <td className="p-3 min-w-[140px]">
                      <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                        <span className="text-[#14142B]">
                          {t.scheduledPeriodsPerWeek} / {t.maxWeeklyLimit}p
                        </span>
                        <span className="text-[#6B7280]">{t.utilizationPercent}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, t.utilizationPercent)}%` }}
                        />
                      </div>
                    </td>
                    <td className="p-3 text-center font-bold text-[#14142B]">
                      {t.substitutionsThisMonth}
                    </td>
                    <td className="p-3">
                      <Badge variant={badgeVariant} size="xs">
                        {t.loadStatus}
                      </Badge>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/dashboard/hr/${t.teacherId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#F2545B] hover:underline"
                      >
                        View <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
