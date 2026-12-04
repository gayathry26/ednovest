'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CalendarCheck,
  Clock,
  Save,
  Check,
  RefreshCw,
  Search,
  Users,
  Fingerprint,
  AlertTriangle,
  Bell,
  UserX,
  BarChart3,
  FileText,
  Edit3,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ModuleHubBanner } from '@/components/ui/ModuleHubBanner';
import { showToast } from '@/components/ui/Toast';
import { useModuleAction } from '@/lib/useModuleAction';
import {
  BiometricPunchPanel,
  ShortageReportPanel,
} from '@/components/attendance/AttendanceEnterpriseTabs';
import {
  MonthlyAttendancePanel,
  AttendanceCorrectionsPanel,
} from '@/components/attendance/AttendanceMonthlyAndCorrections';
import {
  AttendanceHistoryPanel,
  AbsenteesReportPanel,
  AttendanceAnalyticsPanel,
} from '@/components/attendance/AttendanceWorkspaceViews';
import {
  isOnline,
  queueOfflineAttendance,
  getOfflineAttendanceCount,
  flushOfflineAttendance,
} from '@/lib/offline-sync';

export interface AttendanceAcademicYear {
  id: string;
  name: string;
  isCurrent: boolean;
}

export interface AttendanceStudent {
  id: string;
  admissionNumber: string;
  rollNumber: string;
  name: string;
  email: string;
  parentPhone?: string | null;
  emergencyContact?: string | null;
  classId?: string | null;
  sectionId?: string | null;
  className?: string;
  sectionName?: string;
}

export interface AttendanceClass {
  id: string;
  name: string;
  numericOrder?: number;
  stream?: string | null;
  sections: Array<{ id: string; name: string; capacity?: number }>;
}

type AttendanceTabKey =
  | 'workspace'
  | 'history'
  | 'absentees'
  | 'monthly'
  | 'analytics'
  | 'corrections'
  | 'biometric'
  | 'shortage';

const FILTER_STORAGE_KEY = 'edvonest_attendance_workspace_filters_v1';

export const AttendanceClient: React.FC<{
  academicYears: AttendanceAcademicYear[];
  defaultAcademicYearId: string;
  classes: AttendanceClass[];
  initialStudents: AttendanceStudent[];
  userRole?: string;
}> = ({
  academicYears,
  defaultAcademicYearId,
  classes,
  initialStudents,
  userRole = 'SCHOOL_ADMIN',
}) => {
    // Common Attendance Workspace filters (preserved across Mark / Daily / Class card clicks)
    const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>(
      defaultAcademicYearId || academicYears[0]?.id || ''
    );
    const [selectedClassId, setSelectedClassId] = useState<string>(() => classes[0]?.id || '');
    const currentClass = useMemo(
      () => classes.find((c) => c.id === selectedClassId) || classes[0],
      [classes, selectedClassId]
    );

    const [selectedSectionId, setSelectedSectionId] = useState<string>(
      () => currentClass?.sections[0]?.id || ''
    );
    const [selectedDate, setSelectedDate] = useState<string>(
      () => new Date().toISOString().slice(0, 10)
    );
    const [selectedPeriod, setSelectedPeriod] = useState<string>('DAILY');
    const [filtersHydrated, setFiltersHydrated] = useState(false);

    // Restore persisted filters on mount so navigating between Mark / Daily / Class preserves context
    useEffect(() => {
      try {
        const raw = sessionStorage.getItem(FILTER_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.academicYearId && academicYears.some((y) => y.id === saved.academicYearId)) {
            setSelectedAcademicYearId(saved.academicYearId);
          }
          if (saved.classId && classes.some((c) => c.id === saved.classId)) {
            setSelectedClassId(saved.classId);
            const cls = classes.find((c) => c.id === saved.classId);
            if (saved.sectionId && cls?.sections.some((s) => s.id === saved.sectionId)) {
              setSelectedSectionId(saved.sectionId);
            } else if (cls?.sections[0]?.id) {
              setSelectedSectionId(cls.sections[0].id);
            }
          }
          if (saved.date && /^\d{4}-\d{2}-\d{2}$/.test(saved.date)) {
            setSelectedDate(saved.date);
          }
          if (saved.period) {
            setSelectedPeriod(String(saved.period));
          }
        }
      } catch {
        // ignore storage errors
      } finally {
        setFiltersHydrated(true);
      }
    }, [academicYears, classes]);

    // Persist filters whenever changed
    useEffect(() => {
      if (!filtersHydrated) return;
      try {
        sessionStorage.setItem(
          FILTER_STORAGE_KEY,
          JSON.stringify({
            academicYearId: selectedAcademicYearId,
            classId: selectedClassId,
            sectionId: selectedSectionId,
            date: selectedDate,
            period: selectedPeriod,
          })
        );
      } catch {
        // ignore
      }
    }, [
      filtersHydrated,
      selectedAcademicYearId,
      selectedClassId,
      selectedSectionId,
      selectedDate,
      selectedPeriod,
    ]);

    // Keep selectedSectionId valid when class changes
    useEffect(() => {
      if (currentClass?.sections && currentClass.sections.length > 0) {
        const exists = currentClass.sections.some((s) => s.id === selectedSectionId);
        if (!exists) {
          setSelectedSectionId(currentClass.sections[0].id);
        }
      } else {
        setSelectedSectionId('');
      }
    }, [currentClass, selectedSectionId]);

    const currentSection = useMemo(
      () => currentClass?.sections.find((s) => s.id === selectedSectionId),
      [currentClass, selectedSectionId]
    );

    const [activeTab, setActiveTab] = useState<AttendanceTabKey>('workspace');
    const [availablePeriods, setAvailablePeriods] = useState<
      Array<{
        periodIndex: number;
        label: string;
        startTime: string;
        endTime: string;
        timetableEntryId: string | null;
        subjectName: string;
        teacherName: string | null;
      }>
    >([]);
    const [enrolledStudents, setEnrolledStudents] = useState<AttendanceStudent[]>(() =>
      initialStudents.filter((s) => s.sectionId === selectedSectionId)
    );
    const [notifyParents, setNotifyParents] = useState(true);
    const [loadingSaved, setLoadingSaved] = useState(false);
    const [attendanceState, setAttendanceState] = useState<
      Record<string, { status: string; remarks?: string }>
    >({});
    const [recordStatus, setRecordStatus] = useState<'NOT_MARKED' | 'DRAFT' | 'SAVED'>('NOT_MARKED');
    const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

    const canEditAttendance = [
      'SUPER_ADMIN',
      'SCHOOL_ADMIN',
      'TEACHER',
      'CLASS_TEACHER',
    ].includes(userRole);
    const canManageBiometric = [
      'SUPER_ADMIN',
      'SCHOOL_ADMIN',
      'HR_MANAGER',
    ].includes(userRole);
    const canViewEnterprise = !['STUDENT', 'PARENT'].includes(userRole);

    const [studentFilter, setStudentFilter] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState(false);
    const [pendingSyncCount, setPendingSyncCount] = useState(0);

    // Synchronize card clicks & URL query params cleanly without resetting workspace date/filters
    useModuleAction({
      onTab: (tab) => {
        if (tab === 'default' || tab === 'workspace') {
          setActiveTab('workspace');
        } else if (
          tab === 'history' ||
          tab === 'absentees' ||
          tab === 'monthly' ||
          tab === 'analytics' ||
          tab === 'corrections' ||
          tab === 'biometric' ||
          tab === 'shortage'
        ) {
          setActiveTab(tab);
        }
      },
      onView: (view) => {
        // Mark / Daily / Class all open the EXACT same Common Attendance Workspace preserving state
        if (view === 'default' || view === 'daily' || view === 'class') {
          setActiveTab('workspace');
        } else if (view === 'history') {
          setActiveTab('history');
        }
      },
      onFilter: (filter) => {
        if (filter === 'absent') {
          setActiveTab('absentees');
        }
      },
    });

    // Load actual enrolled students + saved attendance records + published periods for (Year, Section, Date, Session)
    const loadRegister = useCallback(async () => {
      setPendingSyncCount(getOfflineAttendanceCount());
      setOfflineNotice(false);

      if (!selectedSectionId) {
        setEnrolledStudents([]);
        setAvailablePeriods([]);
        setAttendanceState({});
        setRecordStatus('NOT_MARKED');
        setLastSavedAt(null);
        return;
      }

      setLoadingSaved(true);
      try {
        const qs = new URLSearchParams({
          mode: 'register',
          sectionId: selectedSectionId,
          date: selectedDate,
          periodIndex: selectedPeriod,
          includePeriods: '1',
        });
        if (selectedAcademicYearId) {
          qs.set('academicYearId', selectedAcademicYearId);
        }

        const res = await fetch(`/api/attendance?${qs.toString()}`, { cache: 'no-store' });
        if (!res.ok) {
          // Fallback to SSR students for this section if offline/error
          const fallbackStudents = initialStudents.filter((s) => s.sectionId === selectedSectionId);
          setEnrolledStudents(fallbackStudents);
          const map: Record<string, { status: string; remarks?: string }> = {};
          fallbackStudents.forEach((s) => {
            map[s.id] = { status: 'PRESENT', remarks: '' };
          });
          setAttendanceState(map);
          setRecordStatus('NOT_MARKED');
          setLastSavedAt(null);
          return;
        }

        const data = await res.json();
        const studentsList: AttendanceStudent[] = Array.isArray(data.enrolledStudents)
          ? data.enrolledStudents
          : initialStudents.filter((s) => s.sectionId === selectedSectionId);
        setEnrolledStudents(studentsList);

        if (data.periodSchedule?.periods) {
          setAvailablePeriods(data.periodSchedule.periods);
        } else {
          setAvailablePeriods([]);
        }

        const nextMap: Record<string, { status: string; remarks?: string }> = {};
        studentsList.forEach((s) => {
          nextMap[s.id] = { status: 'PRESENT', remarks: '' };
        });

        if (Array.isArray(data.records) && data.records.length > 0) {
          for (const rec of data.records) {
            if (nextMap[rec.studentId]) {
              nextMap[rec.studentId] = {
                status: rec.status,
                remarks: rec.remarks || '',
              };
            }
          }
          setRecordStatus('SAVED');
          setLastSavedAt(data.lastSavedAt || null);
        } else {
          setRecordStatus('NOT_MARKED');
          setLastSavedAt(null);
        }

        setAttendanceState(nextMap);
      } catch {
        const fallbackStudents = initialStudents.filter((s) => s.sectionId === selectedSectionId);
        setEnrolledStudents(fallbackStudents);
        const map: Record<string, { status: string; remarks?: string }> = {};
        fallbackStudents.forEach((s) => {
          map[s.id] = { status: 'PRESENT', remarks: '' };
        });
        setAttendanceState(map);
        setRecordStatus('NOT_MARKED');
        setLastSavedAt(null);
      } finally {
        setLoadingSaved(false);
      }
    }, [selectedAcademicYearId, selectedSectionId, selectedDate, selectedPeriod, initialStudents]);

    useEffect(() => {
      if (!filtersHydrated) return;
      loadRegister();
    }, [filtersHydrated, loadRegister]);

    const handleStatusChange = (studentId: string, status: string) => {
      setAttendanceState((prev) => ({
        ...prev,
        [studentId]: { ...prev[studentId], status },
      }));
      setRecordStatus('DRAFT');
      setOfflineNotice(false);
    };

    const handleRemarksChange = (studentId: string, remarks: string) => {
      setAttendanceState((prev) => ({
        ...prev,
        [studentId]: { status: prev[studentId]?.status || 'PRESENT', remarks },
      }));
      setRecordStatus('DRAFT');
    };

    const handleMarkAll = (status: 'PRESENT' | 'ABSENT') => {
      if (enrolledStudents.length === 0) return;
      const updated: Record<string, { status: string; remarks?: string }> = {};
      enrolledStudents.forEach((s) => {
        updated[s.id] = { status, remarks: attendanceState[s.id]?.remarks || '' };
      });
      setAttendanceState(updated);
      setRecordStatus('DRAFT');
      setOfflineNotice(false);
      showToast(`Marked all ${enrolledStudents.length} students as ${status} (Draft — click Save Attendance)`, 'info');
    };

    const handleSave = async () => {
      if (enrolledStudents.length === 0) {
        showToast('No enrolled students found in this section to save attendance.', 'warning');
        return;
      }

      setIsSaving(true);
      setOfflineNotice(false);

      const records = enrolledStudents.map((s) => ({
        studentId: s.id,
        status: attendanceState[s.id]?.status || 'PRESENT',
        remarks: attendanceState[s.id]?.remarks || '',
      }));

      if (!isOnline()) {
        queueOfflineAttendance(selectedSectionId, selectedDate, records);
        setPendingSyncCount(getOfflineAttendanceCount());
        setIsSaving(false);
        setOfflineNotice(true);
        setRecordStatus('SAVED');
        showToast('Saved locally in offline queue. Will sync automatically when online.', 'info');
        return;
      }

      const activePeriodObj =
        selectedPeriod === 'DAILY'
          ? null
          : availablePeriods.find((p) => String(p.periodIndex) === selectedPeriod) || null;

      try {
        const res = await fetch('/api/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            academicYearId: selectedAcademicYearId || null,
            sectionId: selectedSectionId,
            dateStr: selectedDate,
            periodIndex: activePeriodObj ? activePeriodObj.periodIndex : null,
            timetableEntryId: activePeriodObj?.timetableEntryId || null,
            notifyParents,
            records,
          }),
        });

        const resData = await res.json().catch(() => ({}));
        if (res.ok) {
          setRecordStatus('SAVED');
          setLastSavedAt(resData?.savedAt || new Date().toISOString());
          const pres = records.filter((r) => r.status === 'PRESENT').length;
          const abs = records.filter((r) => r.status === 'ABSENT').length;
          const actionWord = resData?.updatedCount > 0 && resData?.createdCount === 0 ? 'updated' : 'saved';
          const notifiedMsg =
            resData?.notifiedParents > 0 ? ` • ${resData.notifiedParents} parent(s) notified` : '';
          showToast(
            `${activePeriodObj ? activePeriodObj.label : 'Daily'} attendance ${actionWord}: ${pres} Present, ${abs} Absent${notifiedMsg}.`,
            'success'
          );
        } else {
          showToast(resData?.error || 'Failed to save attendance.', 'error');
        }
      } catch {
        queueOfflineAttendance(selectedSectionId, selectedDate, records);
        setPendingSyncCount(getOfflineAttendanceCount());
        setOfflineNotice(true);
        showToast('Network issue. Saved safely to local offline queue.', 'warning');
      } finally {
        setIsSaving(false);
      }
    };

    const handleManualSync = async () => {
      const result = await flushOfflineAttendance();
      setPendingSyncCount(getOfflineAttendanceCount());
      showToast(`Synced ${result.synced} offline attendance records with the server!`, 'success');
      await loadRegister();
    };

    // Real-time Counters
    const total = enrolledStudents.length;
    const presentCount = enrolledStudents.filter(
      (s) => (attendanceState[s.id]?.status || 'PRESENT') === 'PRESENT'
    ).length;
    const absentCount = enrolledStudents.filter(
      (s) => attendanceState[s.id]?.status === 'ABSENT'
    ).length;
    const leaveCount = enrolledStudents.filter(
      (s) => attendanceState[s.id]?.status === 'LEAVE'
    ).length;
    const lateCount = enrolledStudents.filter(
      (s) => attendanceState[s.id]?.status === 'LATE'
    ).length;
    const presentPercentage = total > 0 ? Math.round(((presentCount + lateCount) / total) * 100) : 0;

    const visibleStudents = enrolledStudents.filter((s) => {
      if (!studentFilter.trim()) return true;
      const q = studentFilter.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        (s.rollNumber && s.rollNumber.toString().toLowerCase().includes(q))
      );
    });

    const handleJumpFromHistory = (target: {
      academicYearId: string;
      classId: string;
      sectionId: string;
      date: string;
      period: string;
    }) => {
      setSelectedAcademicYearId(target.academicYearId);
      setSelectedClassId(target.classId);
      setSelectedSectionId(target.sectionId);
      setSelectedDate(target.date);
      setSelectedPeriod(target.period);
      setActiveTab('workspace');
    };

    return (
      <div className="space-y-4">
        {/* Module Hub Cards: Mark / Daily / Class all open the ONE Common Attendance Workspace */}
        <ModuleHubBanner moduleId="attendance" userRole={userRole} />

        {/* Clean Single-Row Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'workspace'
              ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
              : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
              }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            Attendance Workspace
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'history'
              ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
              : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
              }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Attendance History
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('absentees')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'absentees'
              ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
              : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
              }`}
          >
            <UserX className="w-3.5 h-3.5" />
            Absentees Report
          </button>

          {canViewEnterprise && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('monthly')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'monthly'
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
                  }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Monthly Report
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'analytics'
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
                  }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Analytics
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('corrections')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'corrections'
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
                  }`}
              >
                Corrections
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('shortage')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'shortage'
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
                  }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Shortage (&lt;75%)
              </button>
            </>
          )}

          {canManageBiometric && (
            <button
              type="button"
              onClick={() => setActiveTab('biometric')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${activeTab === 'biometric'
                ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
                }`}
            >
              <Fingerprint className="w-3.5 h-3.5" />
              Biometric / RFID
            </button>
          )}
        </div>

        {/* INDEPENDENT FEATURE PANELS (Never open the attendance-taking form) */}
        {activeTab === 'history' && (
          <AttendanceHistoryPanel
            academicYears={academicYears}
            classes={classes}
            defaultAcademicYearId={selectedAcademicYearId}
            onEditInWorkspace={handleJumpFromHistory}
          />
        )}

        {activeTab === 'absentees' && (
          <AbsenteesReportPanel
            academicYears={academicYears}
            classes={classes}
            defaultAcademicYearId={selectedAcademicYearId}
            defaultDate={selectedDate}
          />
        )}

        {activeTab === 'monthly' && canViewEnterprise && (
          <MonthlyAttendancePanel classes={classes} />
        )}

        {activeTab === 'analytics' && canViewEnterprise && (
          <AttendanceAnalyticsPanel
            academicYears={academicYears}
            classes={classes}
            defaultAcademicYearId={selectedAcademicYearId}
          />
        )}

        {activeTab === 'corrections' && canViewEnterprise && <AttendanceCorrectionsPanel />}

        {activeTab === 'biometric' && canManageBiometric && (
          <BiometricPunchPanel students={initialStudents} />
        )}

        {activeTab === 'shortage' && canViewEnterprise && <ShortageReportPanel classes={classes} />}

        {/* COMMON ATTENDANCE WORKSPACE (Shared by Mark Attendance, Daily Attendance & Class Attendance) */}
        {activeTab === 'workspace' && (
          <div data-testid="common-attendance-workspace" className="space-y-4">
            {/* Action & Status Bar (Single concise header, no duplicate banner) */}
            <div className="bg-white border border-[#ECEEF4] rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#14142B]">
                  <CalendarCheck className="w-5 h-5 text-[#F2545B]" />
                  Common Attendance Workspace
                </span>

                {recordStatus === 'SAVED' && (
                  <span
                    data-testid="attendance-state-badge"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#DCFCE7] text-[#15803D]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {offlineNotice
                      ? 'Saved Locally (Offline)'
                      : `Already Submitted • Saved${lastSavedAt
                        ? ` (${new Date(lastSavedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })})`
                        : ''
                      }`}
                  </span>
                )}

                {recordStatus === 'DRAFT' && (
                  <span
                    data-testid="attendance-state-badge"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#B45309]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Draft • Unsaved Changes
                  </span>
                )}

                {recordStatus === 'NOT_MARKED' && (
                  <span
                    data-testid="attendance-state-badge"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#F5F6FA] text-[#6B7280]"
                  >
                    Not Marked Yet
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto justify-end">
                {canEditAttendance && pendingSyncCount > 0 && (
                  <Button size="sm" variant="outline" onClick={handleManualSync}>
                    <RefreshCw className="w-4 h-4 mr-1.5" />
                    Sync ({pendingSyncCount})
                  </Button>
                )}

                {canEditAttendance ? (
                  <Button
                    variant="primary"
                    size="md"
                    isLoading={isSaving}
                    onClick={handleSave}
                    disabled={enrolledStudents.length === 0}
                    leftIcon={<Save className="w-4 h-4" />}
                  >
                    {recordStatus === 'SAVED' ? 'Update Attendance' : 'Save Attendance'}
                  </Button>
                ) : (
                  <Badge variant="slate" size="sm">
                    View-Only Attendance Report
                  </Badge>
                )}
              </div>
            </div>

            {/* Unified Filters: Academic Year, Class, Section, Date, Session/Period + Notify + Quick Actions */}
            <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4] shadow-2xs space-y-3 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Academic Year */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    Academic Year
                  </label>
                  <select
                    data-testid="attendance-year-select"
                    value={selectedAcademicYearId}
                    onChange={(e) => setSelectedAcademicYearId(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-xs font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                        {y.isCurrent ? ' (Current)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Class */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    Class
                  </label>
                  <select
                    data-testid="attendance-class-select"
                    value={selectedClassId}
                    onChange={(e) => {
                      const cId = e.target.value;
                      const c = classes.find((cls) => cls.id === cId);
                      setSelectedClassId(cId);
                      setSelectedSectionId(c?.sections[0]?.id || '');
                    }}
                    className="w-full h-10 px-3 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-xs font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                  >
                    {classes.length === 0 ? (
                      <option value="">No Assigned Classes</option>
                    ) : (
                      classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Section */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    Section
                  </label>
                  <select
                    data-testid="attendance-section-select"
                    value={selectedSectionId}
                    onChange={(e) => setSelectedSectionId(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-xs font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                  >
                    {currentClass?.sections && currentClass.sections.length > 0 ? (
                      currentClass.sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          Section {s.name}
                        </option>
                      ))
                    ) : (
                      <option value="">No Sections</option>
                    )}
                  </select>
                </div>

                {/* Date */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    Date
                  </label>
                  <input
                    data-testid="attendance-date-input"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-xs font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                  />
                </div>

                {/* Attendance Session / Period */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    Session / Period
                  </label>
                  <select
                    data-testid="attendance-session-select"
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-xs font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                  >
                    <option value="DAILY">Daily Roll Call</option>
                    {availablePeriods.map((p) => (
                      <option key={p.periodIndex} value={String(p.periodIndex)}>
                        {p.label}: {p.subjectName} ({p.startTime})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Bottom Controls Row: Notify Toggle + Quick Actions (Hidden in View-Only Mode) */}
              {canEditAttendance && (
                <div className="pt-2.5 border-t border-[#F0F2F7] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#14142B] bg-[#FAFBFD] border border-[#ECEEF4] px-3 py-1.5 rounded-xl cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={notifyParents}
                        onChange={(e) => setNotifyParents(e.target.checked)}
                        className="accent-[#F2545B] rounded"
                      />
                      <Bell className="w-3.5 h-3.5 text-[#F2545B]" />
                      Notify Absent Parents
                    </label>
                    {loadingSaved && (
                      <span className="text-xs text-[#6B7280] font-medium">Loading register...</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[#6B7280] font-semibold">Quick Actions:</span>
                    <button
                      type="button"
                      onClick={() => handleMarkAll('PRESENT')}
                      disabled={enrolledStudents.length === 0}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] border border-[#ECEEF4] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                    >
                      All Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkAll('ABSENT')}
                      disabled={enrolledStudents.length === 0}
                      className="px-3.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                    >
                      All Absent
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Real-Time KPI Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4] shadow-2xs">
                <span className="text-xs text-[#6B7280] font-semibold">Present</span>
                <div className="text-2xl sm:text-3xl font-black text-[#14142B] mt-1">
                  {presentCount} / {total}
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4] shadow-2xs">
                <span className="text-xs text-[#6B7280] font-semibold">Absent</span>
                <div className="text-2xl sm:text-3xl font-black text-[#DC2626] mt-1">{absentCount}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4] shadow-2xs">
                <span className="text-xs text-[#6B7280] font-semibold">On Leave</span>
                <div className="text-2xl sm:text-3xl font-black text-[#D97706] mt-1">{leaveCount}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4] shadow-2xs">
                <span className="text-xs text-[#6B7280] font-semibold">Attendance %</span>
                <div className="text-2xl sm:text-3xl font-black text-[#F2545B] mt-1">
                  {presentPercentage}%
                </div>
              </div>
            </div>

            {/* Student Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={studentFilter}
                onChange={(e) => setStudentFilter(e.target.value)}
                placeholder={`Search ${enrolledStudents.length} enrolled students in ${currentClass?.name || 'Class'} – Section ${currentSection?.name || ''}...`}
                className="w-full pl-10 pr-16 py-2.5 bg-white border border-[#ECEEF4] rounded-xl text-sm text-[#14142B] placeholder:text-[#6B7280] focus:outline-none focus:border-[#F2545B] shadow-2xs"
              />
              {studentFilter && (
                <button
                  type="button"
                  onClick={() => setStudentFilter('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#6B7280] hover:text-[#14142B] font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Student Attendance Roster */}
            <Card>
              {enrolledStudents.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-[#F5F6FA] border border-[#ECEEF4] flex items-center justify-center mx-auto text-[#6B7280]">
                    <Users className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-[#14142B]">
                    No Enrolled Students in {currentClass?.name || 'Selected Class'} – Section{' '}
                    {currentSection?.name || '-'}
                  </h3>
                  <p className="text-xs text-[#6B7280] max-w-md mx-auto">
                    Select a class and section with active student enrollments for the chosen academic year.
                  </p>
                </div>
              ) : (
                <>
                  {/* MOBILE CARD VIEW (< sm) */}
                  <div className="sm:hidden divide-y divide-[#ECEEF4]">
                    {visibleStudents.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#6B7280]">
                        No students match &ldquo;{studentFilter}&rdquo;
                      </div>
                    ) : (
                      visibleStudents.map((s, index) => {
                        const currentStatus = attendanceState[s.id]?.status || 'PRESENT';
                        return (
                          <div key={s.id} className="p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-[#F5F6FA] text-[#14142B] flex items-center justify-center font-mono font-bold text-xs">
                                  {s.rollNumber || index + 1}
                                </span>
                                <div>
                                  <span className="font-bold text-[#14142B] text-sm block leading-tight">
                                    {s.name}
                                  </span>
                                  <span className="text-xs text-[#6B7280] font-mono">
                                    {s.admissionNumber}
                                  </span>
                                </div>
                              </div>
                              <Badge
                                variant={
                                  currentStatus === 'PRESENT'
                                    ? 'dark-red'
                                    : currentStatus === 'ABSENT'
                                      ? 'red'
                                      : currentStatus === 'LEAVE'
                                        ? 'amber'
                                        : 'slate'
                                }
                                size="sm"
                              >
                                {currentStatus}
                              </Badge>
                            </div>

                            <div className="grid grid-cols-4 gap-2 pt-1">
                              {(['PRESENT', 'ABSENT', 'LEAVE', 'LATE'] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => handleStatusChange(s.id, st)}
                                  className={`h-10 rounded-lg text-xs font-semibold transition-all cursor-pointer ${currentStatus === st
                                    ? st === 'PRESENT'
                                      ? 'bg-[#F2545B] text-white'
                                      : st === 'ABSENT'
                                        ? 'bg-[#DC2626] text-white'
                                        : st === 'LEAVE'
                                          ? 'bg-[#D97706] text-white'
                                          : 'bg-[#14142B] text-white'
                                    : 'bg-[#F5F6FA] text-[#6B7280]'
                                    }`}
                                >
                                  {st.charAt(0) + st.slice(1).toLowerCase()}
                                </button>
                              ))}
                            </div>

                            <input
                              type="text"
                              value={attendanceState[s.id]?.remarks || ''}
                              onChange={(e) => handleRemarksChange(s.id, e.target.value)}
                              placeholder="Optional remarks..."
                              className="w-full px-3 py-1.5 bg-[#F5F6FA] border border-[#ECEEF4] rounded-lg text-xs text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                            />
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* DESKTOP TABLE VIEW (>= sm) */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F5F6FA] text-[#14142B] uppercase tracking-wider text-xs font-semibold border-b border-[#ECEEF4]">
                        <tr>
                          <th className="py-3.5 px-4 w-20">Roll #</th>
                          <th className="py-3.5 px-4">Student Name</th>
                          <th className="py-3.5 px-4">Adm #</th>
                          <th className="py-3.5 px-4 text-center">Status</th>
                          <th className="py-3.5 px-4">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEEF4]">
                        {visibleStudents.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-sm text-[#6B7280]">
                              No students match &ldquo;{studentFilter}&rdquo;
                            </td>
                          </tr>
                        ) : (
                          visibleStudents.map((s) => {
                            const currentStatus = attendanceState[s.id]?.status || 'PRESENT';
                            return (
                              <tr key={s.id} className="hover:bg-[#FAFBFD] transition-colors">
                                <td className="py-3.5 px-4 font-mono font-bold text-[#14142B]">
                                  {s.rollNumber || '-'}
                                </td>
                                <td className="py-3.5 px-4">
                                  <span className="font-bold text-[#14142B] block leading-tight">
                                    {s.name}
                                  </span>
                                  <span className="text-xs text-[#6B7280] mt-0.5 block">
                                    {s.email}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 font-mono text-xs text-[#6B7280]">
                                  {s.admissionNumber}
                                </td>
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center justify-center gap-2">
                                    {(['PRESENT', 'ABSENT', 'LEAVE', 'LATE'] as const).map((st) => (
                                      <button
                                        key={st}
                                        type="button"
                                        disabled={!canEditAttendance}
                                        onClick={() => canEditAttendance && handleStatusChange(s.id, st)}
                                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${canEditAttendance ? 'cursor-pointer' : 'cursor-default opacity-80'
                                          } ${currentStatus === st
                                            ? st === 'PRESENT'
                                              ? 'bg-[#F2545B] text-white shadow-2xs'
                                              : st === 'ABSENT'
                                                ? 'bg-[#DC2626] text-white shadow-2xs'
                                                : st === 'LEAVE'
                                                  ? 'bg-[#D97706] text-white shadow-2xs'
                                                  : 'bg-[#14142B] text-white shadow-2xs'
                                            : 'bg-[#F5F6FA] text-[#6B7280]'
                                          }`}
                                      >
                                        {st.charAt(0) + st.slice(1).toLowerCase()}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                                <td className="py-3.5 px-4">
                                  <input
                                    type="text"
                                    disabled={!canEditAttendance}
                                    value={attendanceState[s.id]?.remarks || ''}
                                    onChange={(e) => canEditAttendance && handleRemarksChange(s.id, e.target.value)}
                                    placeholder={canEditAttendance ? 'Optional remarks...' : '—'}
                                    className="w-full px-3 py-1.5 bg-[#F5F6FA] border border-[#ECEEF4] rounded-lg text-xs text-[#14142B] focus:outline-none focus:border-[#F2545B] disabled:opacity-70"
                                  />
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          </div>
        )}
      </div>
    );
  };
