'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  Save,
  Search,
  Users,
  XCircle,
  Bell,
  Edit3,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import type { AttendanceClass, AttendanceStudent } from '@/app/dashboard/attendance/AttendanceClient';

export type AttendanceModalMode = 'mark' | 'daily' | 'class' | null;

interface AttendanceActionModalsProps {
  activeModal: AttendanceModalMode;
  onClose: () => void;
  onSwitchModal: (mode: AttendanceModalMode) => void;
  classes: AttendanceClass[];
  allStudents: AttendanceStudent[];
  selectedClassId: string;
  selectedSectionId: string;
  selectedDate: string;
  onSelectContext: (classId: string, sectionId: string, date?: string) => void;
  onSaved?: () => void;
}

interface DailyApiRecord {
  id: string;
  studentId: string;
  sectionId: string;
  status: string;
  remarks?: string | null;
  student?: {
    admissionNumber: string;
    rollNumber?: string | null;
    user?: { firstName: string; lastName: string };
  };
  section?: {
    id: string;
    name: string;
    class?: { id: string; name: string };
  };
}

const STATUS_OPTIONS = [
  { value: 'PRESENT', label: 'Present', short: 'P', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'ABSENT', label: 'Absent', short: 'A', activeClass: 'bg-[#F2545B] text-white border-[#F2545B]' },
  { value: 'LATE', label: 'Late', short: 'L', activeClass: 'bg-amber-500 text-white border-amber-500' },
  { value: 'LEAVE', label: 'Leave', short: 'LV', activeClass: 'bg-sky-600 text-white border-sky-600' },
] as const;

export const AttendanceActionModals: React.FC<AttendanceActionModalsProps> = ({
  activeModal,
  onClose,
  onSwitchModal,
  classes,
  allStudents,
  selectedClassId,
  selectedSectionId,
  selectedDate,
  onSelectContext,
  onSaved,
}) => {
  // Local modal selections synced with parent context when opened
  const [modalClassId, setModalClassId] = useState(selectedClassId);
  const [modalSectionId, setModalSectionId] = useState(selectedSectionId);
  const [modalDate, setModalDate] = useState(selectedDate);
  const [notifyParents, setNotifyParents] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE'>('ALL');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [markMap, setMarkMap] = useState<Record<string, { status: string; remarks?: string }>>({});
  const [dailyRecords, setDailyRecords] = useState<DailyApiRecord[]>([]);
  const [classRecords, setClassRecords] = useState<DailyApiRecord[]>([]);

  useEffect(() => {
    if (activeModal) {
      setModalClassId(selectedClassId || classes[0]?.id || '');
      setModalSectionId(selectedSectionId || classes[0]?.sections[0]?.id || '');
      setModalDate(selectedDate || new Date().toISOString().slice(0, 10));
      setSearch('');
      setStatusFilter('ALL');
    }
  }, [activeModal, selectedClassId, selectedSectionId, selectedDate, classes]);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === modalClassId) || classes[0],
    [classes, modalClassId]
  );

  useEffect(() => {
    if (currentClass?.sections?.length) {
      if (!currentClass.sections.some((s) => s.id === modalSectionId)) {
        setModalSectionId(currentClass.sections[0].id);
      }
    }
  }, [currentClass, modalSectionId]);

  const sectionStudents = useMemo(() => {
    if (!modalSectionId) return [];
    return allStudents.filter(
      (s) => s.sectionId === modalSectionId || (!s.sectionId && s.classId === modalClassId)
    );
  }, [allStudents, modalSectionId, modalClassId]);

  // Load real DB records when modal or filters change
  useEffect(() => {
    if (!activeModal) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        if (activeModal === 'daily') {
          const res = await fetch(`/api/attendance?date=${modalDate}`, { cache: 'no-store' });
          const json = await res.json();
          if (!cancelled && res.ok) {
            setDailyRecords(Array.isArray(json.records) ? json.records : []);
          }
        } else if ((activeModal === 'mark' || activeModal === 'class') && modalSectionId) {
          const res = await fetch(
            `/api/attendance?sectionId=${encodeURIComponent(modalSectionId)}&date=${modalDate}`,
            { cache: 'no-store' }
          );
          const json = await res.json();
          if (!cancelled && res.ok) {
            const recs: DailyApiRecord[] = Array.isArray(json.records) ? json.records : [];
            setClassRecords(recs);
            const map: Record<string, { status: string; remarks?: string }> = {};
            for (const stu of sectionStudents) {
              map[stu.id] = { status: 'PRESENT', remarks: '' };
            }
            for (const r of recs) {
              map[r.studentId] = { status: r.status, remarks: r.remarks || '' };
            }
            setMarkMap(map);
          }
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [activeModal, modalSectionId, modalDate, sectionStudents]);

  // Save Mark Attendance Modal
  const handleSaveMarkModal = async () => {
    if (!modalSectionId || sectionStudents.length === 0) {
      showToast('Select a section with enrolled students first.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const records = sectionStudents.map((stu) => ({
        studentId: stu.id,
        status: markMap[stu.id]?.status || 'PRESENT',
        remarks: markMap[stu.id]?.remarks || '',
      }));

      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: modalSectionId,
          dateStr: modalDate,
          periodIndex: null,
          notifyParents,
          records,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Failed to save attendance', 'error');
        return;
      }

      const pres = records.filter((r) => r.status === 'PRESENT').length;
      const abs = records.filter((r) => r.status === 'ABSENT').length;
      showToast(`Attendance saved: ${pres} Present, ${abs} Absent.`, 'success');
      onSelectContext(modalClassId, modalSectionId, modalDate);
      onSaved?.();
      onClose();
    } catch {
      showToast('Network error while saving attendance.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Daily Summary Aggregations
  const dailySummary = useMemo(() => {
    const bySection = new Map<
      string,
      {
        classId: string;
        sectionId: string;
        className: string;
        sectionName: string;
        enrolled: number;
        marked: number;
        present: number;
        absent: number;
        late: number;
        leave: number;
      }
    >();

    for (const cls of classes) {
      for (const sec of cls.sections) {
        const enrolled = allStudents.filter((s) => s.sectionId === sec.id).length;
        if (enrolled === 0 && !dailyRecords.some((r) => r.sectionId === sec.id)) continue;
        bySection.set(sec.id, {
          classId: cls.id,
          sectionId: sec.id,
          className: cls.name,
          sectionName: sec.name,
          enrolled,
          marked: 0,
          present: 0,
          absent: 0,
          late: 0,
          leave: 0,
        });
      }
    }

    for (const rec of dailyRecords) {
      const entry = bySection.get(rec.sectionId);
      if (entry) {
        entry.marked += 1;
        if (rec.status === 'PRESENT') entry.present += 1;
        else if (rec.status === 'ABSENT') entry.absent += 1;
        else if (rec.status === 'LATE') entry.late += 1;
        else if (rec.status === 'LEAVE') entry.leave += 1;
      }
    }

    const sectionsList = Array.from(bySection.values());
    const totalMarked = dailyRecords.length;
    const totalPresent = dailyRecords.filter((r) => r.status === 'PRESENT').length;
    const totalAbsent = dailyRecords.filter((r) => r.status === 'ABSENT').length;
    const totalLate = dailyRecords.filter((r) => r.status === 'LATE').length;
    const totalLeave = dailyRecords.filter((r) => r.status === 'LEAVE').length;
    const pct = totalMarked > 0 ? Math.round((totalPresent / totalMarked) * 100) : 0;
    const absentees = dailyRecords.filter((r) => r.status === 'ABSENT');

    return { sectionsList, totalMarked, totalPresent, totalAbsent, totalLate, totalLeave, pct, absentees };
  }, [classes, allStudents, dailyRecords]);

  // Class Attendance Modal Rows
  const classAttendanceRows = useMemo(() => {
    const recMap = new Map(classRecords.map((r) => [r.studentId, r]));
    return sectionStudents
      .map((stu) => {
        const rec = recMap.get(stu.id);
        return {
          ...stu,
          status: rec?.status || 'NOT_MARKED',
          remarks: rec?.remarks || '',
        };
      })
      .filter((row) => {
        if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          row.name.toLowerCase().includes(q) ||
          row.admissionNumber.toLowerCase().includes(q) ||
          row.rollNumber.toLowerCase().includes(q)
        );
      });
  }, [sectionStudents, classRecords, statusFilter, search]);

  const classCounts = useMemo(() => {
    const recMap = new Map(classRecords.map((r) => [r.studentId, r]));
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;
    for (const s of sectionStudents) {
      const st = recMap.get(s.id)?.status;
      if (st === 'PRESENT') present++;
      else if (st === 'ABSENT') absent++;
      else if (st === 'LATE') late++;
      else if (st === 'LEAVE') leave++;
    }
    return {
      enrolled: sectionStudents.length,
      marked: classRecords.length,
      present,
      absent,
      late,
      leave,
    };
  }, [sectionStudents, classRecords]);

  return (
    <>
      {/* 1. MARK ATTENDANCE MODAL */}
      <Modal
        isOpen={activeModal === 'mark'}
        onClose={onClose}
        title="Mark Attendance"
        subtitle="Select class, section, and date to mark student roll call and save directly to the database."
        maxWidth="4xl"
      >
        <div className="space-y-4">
          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F5F6FA] p-3.5 rounded-2xl">
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Class</label>
              <select
                value={modalClassId}
                onChange={(e) => setModalClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Section</label>
              <select
                value={modalSectionId}
                onChange={(e) => setModalSectionId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              >
                {currentClass?.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Date</label>
              <input
                type="date"
                value={modalDate}
                onChange={(e) => setModalDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              />
            </div>
          </div>

          {/* Bulk Quick Actions + Notify Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, { status: string; remarks?: string }> = {};
                  sectionStudents.forEach((s) => (next[s.id] = { status: 'PRESENT', remarks: markMap[s.id]?.remarks || '' }));
                  setMarkMap(next);
                }}
                className="px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, { status: string; remarks?: string }> = {};
                  sectionStudents.forEach((s) => (next[s.id] = { status: 'ABSENT', remarks: markMap[s.id]?.remarks || '' }));
                  setMarkMap(next);
                }}
                className="px-3 py-1.5 rounded-full bg-[#FFF0F1] hover:bg-[#FFE0E3] text-[#F2545B] text-xs font-semibold cursor-pointer"
              >
                Mark All Absent
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#6B7280] cursor-pointer">
              <input
                type="checkbox"
                checked={notifyParents}
                onChange={(e) => setNotifyParents(e.target.checked)}
                className="accent-[#F2545B] rounded"
              />
              <Bell className="w-3.5 h-3.5 text-[#F2545B]" />
              Notify absent parents
            </label>
          </div>

          {/* Student List */}
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
              Loading students...
            </div>
          ) : sectionStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8] bg-[#FAFBFD] rounded-2xl">
              No actively enrolled students found in this section.
            </div>
          ) : (
            <div className="border border-[#F0F2F7] rounded-2xl overflow-hidden max-h-[340px] overflow-y-auto divide-y divide-[#F0F2F7]">
              {sectionStudents.map((stu) => {
                const st = markMap[stu.id]?.status || 'PRESENT';
                return (
                  <div
                    key={stu.id}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#FAFBFD]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#14142B] truncate">
                        <span className="text-[#94A3B8] mr-1.5">#{stu.rollNumber}</span>
                        {stu.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#6B7280]">{stu.admissionNumber}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {STATUS_OPTIONS.map((opt) => {
                        const active = st === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setMarkMap((prev) => ({
                                ...prev,
                                [stu.id]: { ...prev[stu.id], status: opt.value },
                              }))
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                              active
                                ? opt.activeClass
                                : 'bg-white text-[#6B7280] border-[#E5E7EB] hover:border-[#14142B]/30'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between pt-3 border-t border-[#F0F2F7]">
            <div className="text-xs text-[#6B7280]">
              <strong>{sectionStudents.length}</strong> students •{' '}
              <span className="text-emerald-700 font-semibold">
                {sectionStudents.filter((s) => (markMap[s.id]?.status || 'PRESENT') === 'PRESENT').length} Present
              </span>{' '}
              •{' '}
              <span className="text-[#F2545B] font-semibold">
                {sectionStudents.filter((s) => markMap[s.id]?.status === 'ABSENT').length} Absent
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-[#F5F6FA] text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveMarkModal}
                disabled={saving || sectionStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Attendance
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* 2. DAILY ATTENDANCE SUMMARY MODAL */}
      <Modal
        isOpen={activeModal === 'daily'}
        onClose={onClose}
        title="Daily Attendance Summary"
        subtitle="Real-time daily headcount, attendance rate, and section-wise completion status."
        maxWidth="4xl"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F6FA] p-3.5 rounded-2xl">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="w-4 h-4 text-[#F2545B]" />
              <span className="text-xs font-bold text-[#14142B]">Summary Date:</span>
              <input
                type="date"
                value={modalDate}
                onChange={(e) => setModalDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              />
            </div>
            <span className="px-3 py-1 rounded-full bg-white text-xs font-bold text-[#14142B] border border-[#ECEEF4]">
              Overall Rate: <span className="text-[#F2545B]">{dailySummary.pct}%</span>
            </span>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Total Marked', value: dailySummary.totalMarked, color: 'text-[#14142B] bg-[#F5F6FA]' },
              { label: 'Present', value: dailySummary.totalPresent, color: 'text-emerald-700 bg-emerald-50' },
              { label: 'Absent', value: dailySummary.totalAbsent, color: 'text-[#E0434A] bg-[#FFF0F1]' },
              { label: 'Late', value: dailySummary.totalLate, color: 'text-amber-700 bg-amber-50' },
              { label: 'On Leave', value: dailySummary.totalLeave, color: 'text-sky-700 bg-sky-50' },
            ].map((k) => (
              <div key={k.label} className={`rounded-2xl p-3.5 text-center ${k.color}`}>
                <p className="text-xl font-bold leading-tight">{k.value}</p>
                <p className="text-[11px] font-semibold opacity-80 mt-0.5">{k.label}</p>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
              Loading daily summary...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Section-wise Breakdown */}
              <div className="border border-[#F0F2F7] rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F9FAFC] border-b border-[#F0F2F7] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                  Class &amp; Section Daily Status ({dailySummary.sectionsList.length})
                </div>
                <div className="max-h-[230px] overflow-y-auto divide-y divide-[#F0F2F7] text-xs">
                  {dailySummary.sectionsList.length === 0 ? (
                    <div className="p-6 text-center text-[#94A3B8]">
                      No sections with active students found for this date.
                    </div>
                  ) : (
                    dailySummary.sectionsList.map((sec) => {
                      const pct = sec.marked > 0 ? Math.round((sec.present / sec.marked) * 100) : 0;
                      return (
                        <div
                          key={sec.sectionId}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#FAFBFD]"
                        >
                          <div>
                            <p className="font-bold text-[#14142B]">
                              {sec.className} – Section {sec.sectionName}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              Enrolled: {sec.enrolled} • Present: {sec.present} • Absent: {sec.absent}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                sec.marked > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {sec.marked > 0 ? `Marked (${pct}%)` : 'Pending'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectContext(sec.classId, sec.sectionId, modalDate);
                                setModalClassId(sec.classId);
                                setModalSectionId(sec.sectionId);
                                onSwitchModal('mark');
                              }}
                              className="px-3 py-1 rounded-full bg-[#FFF0F1] hover:bg-[#F2545B] text-[#F2545B] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              Mark
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Today's Absentees Strip */}
              {dailySummary.absentees.length > 0 && (
                <div className="rounded-2xl border border-[#FFE0E3] bg-[#FFF8F8] p-4 space-y-2">
                  <p className="text-xs font-bold text-[#E0434A]">
                    Absentees on {modalDate} ({dailySummary.absentees.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {dailySummary.absentees.map((a) => (
                      <span
                        key={a.id}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#FFE0E3] text-[11px] font-semibold text-[#14142B]"
                      >
                        {a.student?.user
                          ? `${a.student.user.firstName} ${a.student.user.lastName}`
                          : a.studentId}
                        {a.section?.class ? ` (${a.section.class.name}-${a.section.name})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* 3. CLASS ATTENDANCE MODAL */}
      <Modal
        isOpen={activeModal === 'class'}
        onClose={onClose}
        title="Class & Section Attendance"
        subtitle="Inspect student-by-student attendance status for a specific class section and filter by status."
        maxWidth="4xl"
      >
        <div className="space-y-4">
          {/* Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F5F6FA] p-3.5 rounded-2xl">
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Class</label>
              <select
                value={modalClassId}
                onChange={(e) => setModalClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Section</label>
              <select
                value={modalSectionId}
                onChange={(e) => setModalSectionId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              >
                {currentClass?.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Date</label>
              <input
                type="date"
                value={modalDate}
                onChange={(e) => setModalDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
              />
            </div>
          </div>

          {/* Filter Pills + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', label: `All (${classCounts.enrolled})` },
                  { id: 'PRESENT', label: `Present (${classCounts.present})` },
                  { id: 'ABSENT', label: `Absent (${classCounts.absent})` },
                  { id: 'LATE', label: `Late (${classCounts.late})` },
                  { id: 'LEAVE', label: `Leave (${classCounts.leave})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    statusFilter === pill.id
                      ? 'bg-[#14142B] text-white'
                      : 'bg-[#F5F6FA] text-[#6B7280] hover:text-[#14142B]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student..."
                className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#F5F6FA] text-xs outline-none focus:ring-2 focus:ring-[#F2545B]"
              />
            </div>
          </div>

          {/* Student Roster Table */}
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
              Loading class attendance...
            </div>
          ) : classAttendanceRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8] bg-[#FAFBFD] rounded-2xl">
              No students match the selected class/section filter.
            </div>
          ) : (
            <div className="border border-[#F0F2F7] rounded-2xl overflow-hidden max-h-[320px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F9FAFC] border-b border-[#F0F2F7] text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                    <th className="py-2.5 px-4">Roll</th>
                    <th className="py-2.5 px-4">Admission No</th>
                    <th className="py-2.5 px-4">Student Name</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F2F7]">
                  {classAttendanceRows.map((row) => {
                    const badgeClass =
                      row.status === 'PRESENT'
                        ? 'bg-emerald-50 text-emerald-700'
                        : row.status === 'ABSENT'
                          ? 'bg-[#FFF0F1] text-[#E0434A]'
                          : row.status === 'LATE'
                            ? 'bg-amber-50 text-amber-700'
                            : row.status === 'LEAVE'
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-[#F5F6FA] text-[#6B7280]';
                    return (
                      <tr key={row.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-2.5 px-4 font-semibold text-[#14142B]">{row.rollNumber}</td>
                        <td className="py-2.5 px-4 font-mono text-[#6B7280]">{row.admissionNumber}</td>
                        <td className="py-2.5 px-4 font-semibold text-[#14142B]">{row.name}</td>
                        <td className="py-2.5 px-4 text-right">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${badgeClass}`}>
                            {row.status === 'PRESENT' && <CheckCircle2 className="w-3 h-3" />}
                            {row.status === 'ABSENT' && <XCircle className="w-3 h-3" />}
                            {row.status === 'LATE' && <Clock className="w-3 h-3" />}
                            {row.status === 'NOT_MARKED' ? 'Not Marked' : row.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between pt-3 border-t border-[#F0F2F7]">
            <span className="text-xs text-[#6B7280] inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#F2545B]" />
              {classCounts.marked > 0
                ? `${classCounts.marked} of ${classCounts.enrolled} marked on ${modalDate}`
                : `Attendance not yet marked for ${modalDate}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-[#F5F6FA] text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectContext(modalClassId, modalSectionId, modalDate);
                  onSwitchModal('mark');
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Mark / Edit Attendance
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
};
