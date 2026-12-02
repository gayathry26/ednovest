'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import {
  CalendarDays,
  Clock,
  Plus,
  Printer,
  ShieldAlert,
  Edit2,
  CheckCircle2,
  Save,
  Send,
  RotateCcw,
  Eye,
  Trash2,
  Coffee,
  Lock,
  AlertTriangle,
  SlidersHorizontal,
  PlusCircle,
  Layers,
  ExternalLink,
  UserCheck,
  BarChart3,
  Download,
  GraduationCap,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { showToast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';
import {
  SubstitutionBoardView,
  WorkloadMatrixView,
} from '@/components/timetable/SubstitutionsWorkloadPanel';
import { FacultyTimetablePanel } from '@/components/timetable/FacultyTimetablePanel';
import { downloadTimetablePdf } from '@/lib/timetable/exportPdf';

const ALL_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

interface PeriodDef {
  index: number;
  label: string;
  start: string;
  end: string;
}

interface BreakDef {
  afterPeriod: number;
  label: string;
  startTime: string;
  endTime: string;
}

const DEFAULT_PERIODS: PeriodDef[] = [
  { index: 1, label: 'Period 1', start: '08:30', end: '09:15' },
  { index: 2, label: 'Period 2', start: '09:15', end: '10:00' },
  { index: 3, label: 'Period 3', start: '10:15', end: '11:00' },
  { index: 4, label: 'Period 4', start: '11:00', end: '11:45' },
  { index: 5, label: 'Period 5', start: '12:15', end: '13:00' },
  { index: 6, label: 'Period 6', start: '13:00', end: '13:45' },
];

const DEFAULT_BREAKS: BreakDef[] = [
  { afterPeriod: 2, label: 'Morning Break', startTime: '10:00', endTime: '10:15' },
  { afterPeriod: 4, label: 'Lunch Break', startTime: '11:45', endTime: '12:15' },
];

const SUBJECT_PASTELS = [
  'bg-[#E6F8FA] border-[#99E1EC] text-[#0E4F5C]',
  'bg-[#FFF0F1] border-[#FBC4C7] text-[#8F1F26]',
  'bg-[#F3EEFE] border-[#D8C7FC] text-[#4C1D95]',
  'bg-[#E7F8EE] border-[#A7E6BE] text-[#14532D]',
  'bg-[#FEF9C3] border-[#FDE047] text-[#713F12]',
  'bg-[#FFF1EB] border-[#FDBA96] text-[#7C2D12]',
];

function getSubjectTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % SUBJECT_PASTELS.length;
  return SUBJECT_PASTELS[Math.abs(hash) % SUBJECT_PASTELS.length];
}

function formatTime12(time24: string) {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

function addMinutesToTime(time24: string, addMins: number): string {
  const [hStr, mStr] = (time24 || '13:45').split(':');
  const total = Math.min(22 * 60, (parseInt(hStr, 10) || 8) * 60 + (parseInt(mStr, 10) || 0) + addMins);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const TimetableClient: React.FC<{ userRole: string }> = () => {
  const [workspaceTab, setWorkspaceTab] = useState<'matrix' | 'substitutions' | 'workload' | 'faculty'>('matrix');
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<any>({
    canEdit: false,
    academicYears: [],
    classes: [],
    subjects: [],
    teachers: [],
    classrooms: [],
  });

  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');

  const [draftTimetable, setDraftTimetable] = useState<any | null>(null);
  const [publishedTimetable, setPublishedTimetable] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<'working' | 'published'>('working');
  const [workingDays, setWorkingDays] = useState<string[]>([
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
  ]);
  const [periods, setPeriods] = useState<PeriodDef[]>(DEFAULT_PERIODS);
  const [breaks, setBreaks] = useState<BreakDef[]>(DEFAULT_BREAKS);

  const [conflicts, setConflicts] = useState<
    Array<{ code: string; dayOfWeek?: string; periodIndex?: number; message: string }>
  >([]);

  // Assignment modal state (100% master-data-driven — NO manual inputs!)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [loadingSlotOptions, setLoadingSlotOptions] = useState(false);
  const [slotOptions, setSlotOptions] = useState<{
    slotInfo: {
      dayOfWeek: string;
      periodIndex: number;
      periodLabel: string;
      startTime: string;
      endTime: string;
      className: string;
      sectionName: string;
    };
    subjects: Array<{ id: string; name: string; code: string | null; type: string }>;
    teachersBySubject: Record<
      string,
      Array<{
        id: string;
        name: string;
        specialization: string;
        sectionMatch: boolean;
        isAvailable: boolean;
        busyReason: string | null;
      }>
    >;
    allActiveTeachers?: Array<{
      id: string;
      employeeCode: string;
      name: string;
      specialization: string;
      isAvailable: boolean;
      busyReason: string | null;
    }>;
    classrooms: Array<{
      id: string;
      name: string;
      roomNumber: string;
      roomType: string;
      building: string | null;
      floor: string | null;
      capacity: number;
      isAvailable: boolean;
    }>;
    allClassroomsCount: number;
    occupiedClassroomsCount: number;
  } | null>(null);

  const [slotForm, setSlotForm] = useState({
    dayOfWeek: 'MONDAY',
    periodIndex: 1,
    subjectId: '',
    teacherId: '',
    classroomId: '',
  });
  const [modalError, setModalError] = useState<string | null>(null);
  const [savingSlot, setSavingSlot] = useState(false);
  const [quickAllocTeacherId, setQuickAllocTeacherId] = useState('');
  const [quickAllocating, setQuickAllocating] = useState(false);

  // Period Structure / Extension modal state
  const [structureModalOpen, setStructureModalOpen] = useState(false);
  const [editorPeriods, setEditorPeriods] = useState<PeriodDef[]>(DEFAULT_PERIODS);
  const [editorBreaks, setEditorBreaks] = useState<BreakDef[]>(DEFAULT_BREAKS);
  const [structureError, setStructureError] = useState<string | null>(null);
  const [savingStructure, setSavingStructure] = useState(false);

  // Class Coverage Panel toggle
  const [showCoverage, setShowCoverage] = useState(false);

  // Action states
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Target sections chosen in the Weekly Schedule save footer
  const [saveTargetSectionIds, setSaveTargetSectionIds] = useState<string[]>([]);

  useEffect(() => {
    if (selectedSectionId) {
      setSaveTargetSectionIds([selectedSectionId]);
    } else {
      setSaveTargetSectionIds([]);
    }
  }, [selectedClassId, selectedSectionId]);

  const toggleSaveTargetSection = (secId: string) => {
    setSaveTargetSectionIds((prev) => {
      if (prev.includes(secId)) {
        if (prev.length === 1) return prev; // Keep at least one section selected
        return prev.filter((id) => id !== secId);
      }
      return [...prev, secId];
    });
  };

  const fetchTimetableData = useCallback(async (yearId?: string, sectionId?: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (yearId) params.set('academicYearId', yearId);
      if (sectionId) params.set('sectionId', sectionId);

      const res = await fetch(`/api/timetable?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to load timetable', 'error');
        return;
      }

      setMeta({
        canEdit: data.canEdit,
        academicYears: data.academicYears || [],
        classes: data.classes || [],
        subjects: data.subjects || [],
        teachers: data.teachers || [],
        classrooms: data.classrooms || [],
      });

      const resolvedYearId = yearId || data.selectedAcademicYearId || '';
      const resolvedSectionId = sectionId || data.selectedSectionId || '';
      setSelectedYearId(resolvedYearId);
      setSelectedSectionId(resolvedSectionId);

      const matchedClass = (data.classes || []).find((c: any) =>
        c.sections.some((s: any) => s.id === resolvedSectionId)
      );
      if (matchedClass) setSelectedClassId(matchedClass.id);

      setDraftTimetable(data.draftTimetable || null);
      setPublishedTimetable(data.publishedTimetable || null);
      setConflicts([]);

      const activeSource = data.draftTimetable || data.publishedTimetable;
      setWorkingDays(
        activeSource?.workingDays?.length
          ? activeSource.workingDays
          : ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']
      );
      setPeriods(activeSource?.periods?.length ? activeSource.periods : DEFAULT_PERIODS);
      setBreaks(activeSource?.breaks?.length ? activeSource.breaks : DEFAULT_BREAKS);

      if (!data.publishedTimetable) {
        setViewMode('working');
      }
    } catch {
      showToast('Network error loading timetable', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTimetableData();
  }, [fetchTimetableData]);

  const currentClass = useMemo(
    () => meta.classes.find((c: any) => c.id === selectedClassId) || meta.classes[0],
    [meta.classes, selectedClassId]
  );

  const currentSection = useMemo(
    () =>
      currentClass?.sections?.find((s: any) => s.id === selectedSectionId) ||
      currentClass?.sections?.[0],
    [currentClass, selectedSectionId]
  );

  const isLockedPublished = Boolean(!draftTimetable && publishedTimetable);
  const displayedTimetable =
    viewMode === 'published' && publishedTimetable
      ? publishedTimetable
      : draftTimetable || publishedTimetable;
  const displayedEntries: any[] = displayedTimetable?.entries || [];
  const displayedDays: string[] =
    viewMode === 'published' && publishedTimetable?.workingDays?.length
      ? publishedTimetable.workingDays
      : workingDays;
  const displayedPeriods: PeriodDef[] =
    viewMode === 'published' && publishedTimetable?.periods?.length
      ? publishedTimetable.periods
      : periods;
  const displayedBreaks: BreakDef[] =
    viewMode === 'published' && publishedTimetable?.breaks?.length
      ? publishedTimetable.breaks
      : breaks;

  const canModifyCells = meta.canEdit && viewMode === 'working' && !isLockedPublished;

  // Class coverage summary counts
  const coverageStats = useMemo(() => {
    let total = 0;
    let published = 0;
    let draftOnly = 0;
    for (const c of meta.classes || []) {
      for (const s of c.sections || []) {
        total++;
        if (s.hasPublished) published++;
        else if (s.hasDraft) draftOnly++;
      }
    }
    return { total, published, draftOnly };
  }, [meta.classes]);

  const matrixColumns = useMemo(() => {
    const cols: Array<
      | { type: 'PERIOD'; index: number; label: string; start: string; end: string }
      | { type: 'BREAK'; label: string; start: string; end: string; afterPeriod: number }
    > = [];
    for (const p of displayedPeriods) {
      cols.push({ type: 'PERIOD', index: p.index, label: p.label, start: p.start, end: p.end });
      const brk = displayedBreaks.find((b) => b.afterPeriod === p.index);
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
  }, [displayedPeriods, displayedBreaks]);

  const handleYearChange = (newYearId: string) => {
    setSelectedYearId(newYearId);
    setViewMode('working');
    fetchTimetableData(newYearId, selectedSectionId);
  };

  const handleClassChange = (newClassId: string) => {
    const cls = meta.classes.find((c: any) => c.id === newClassId);
    const firstSecId = cls?.sections?.[0]?.id || '';
    setSelectedClassId(newClassId);
    setSelectedSectionId(firstSecId);
    setViewMode('working');
    if (firstSecId) fetchTimetableData(selectedYearId, firstSecId);
  };

  const handleSectionChange = (newSectionId: string) => {
    setSelectedSectionId(newSectionId);
    setViewMode('working');
    fetchTimetableData(selectedYearId, newSectionId);
  };

  // Quick 1-click Extend Period (+45 min after the last period, immediately persisted to DB!)
  const handleQuickExtendPeriod = async () => {
    if (!canModifyCells) {
      showToast('Click "Edit Timetable" first to extend periods on a published timetable.', 'warning');
      return;
    }
    if (periods.length >= 12) {
      showToast('Maximum of 12 periods per day reached.', 'warning');
      return;
    }
    const last = periods[periods.length - 1];
    const nextIdx = (last?.index || periods.length) + 1;
    const nextStart = last ? last.end : '08:30';
    const nextEnd = addMinutesToTime(nextStart, 45);
    const updatedPeriods: PeriodDef[] = [
      ...periods,
      { index: nextIdx, label: `Period ${nextIdx}`, start: nextStart, end: nextEnd },
    ];

    setActionBusy('EXTEND_PERIOD');
    try {
      const res = await fetch('/api/timetable/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_DRAFT',
          academicYearId: selectedYearId,
          sectionId: selectedSectionId,
          timetableId: draftTimetable?.id || null,
          workingDays,
          periods: updatedPeriods,
          breaks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to extend period', 'error');
        return;
      }
      setPeriods(updatedPeriods);
      showToast(
        `Extended to Period ${nextIdx} (${formatTime12(nextStart)} – ${formatTime12(nextEnd)}) & saved to draft!`,
        'success'
      );
      await fetchTimetableData(selectedYearId, selectedSectionId);
    } catch {
      showToast('Network error extending period', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const openStructureModal = () => {
    if (!canModifyCells) {
      showToast('Click "Edit Timetable" first to modify periods & breaks.', 'warning');
      return;
    }
    setEditorPeriods(periods.map((p) => ({ ...p })));
    setEditorBreaks(breaks.map((b) => ({ ...b })));
    setStructureError(null);
    setStructureModalOpen(true);
  };

  const handleAddEditorPeriod = () => {
    if (editorPeriods.length >= 12) return;
    const last = editorPeriods[editorPeriods.length - 1];
    const nextIdx = (last?.index || editorPeriods.length) + 1;
    const nextStart = last ? last.end : '08:30';
    const nextEnd = addMinutesToTime(nextStart, 45);
    setEditorPeriods([
      ...editorPeriods,
      { index: nextIdx, label: `Period ${nextIdx}`, start: nextStart, end: nextEnd },
    ]);
  };

  const handleRemoveEditorPeriod = (idxToRemove: number) => {
    if (editorPeriods.length <= 1) return;
    const filtered = editorPeriods
      .filter((p) => p.index !== idxToRemove)
      .map((p, i) => ({ ...p, index: i + 1 }));
    setEditorPeriods(filtered);
  };

  const handleAddEditorBreak = () => {
    setEditorBreaks([
      ...editorBreaks,
      {
        afterPeriod: Math.min(editorPeriods.length, 3),
        label: 'Short Break',
        startTime: '11:00',
        endTime: '11:15',
      },
    ]);
  };

  const handleSaveStructure = async (applyToWholeClass: boolean) => {
    setSavingStructure(true);
    setStructureError(null);
    try {
      const res = await fetch('/api/timetable/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: applyToWholeClass ? 'APPLY_STRUCTURE_TO_CLASS' : 'SAVE_DRAFT',
          academicYearId: selectedYearId,
          sectionId: selectedSectionId,
          timetableId: draftTimetable?.id || null,
          workingDays,
          periods: editorPeriods,
          breaks: editorBreaks,
          syncEntryTimings: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStructureError(data.error || 'Could not save period structure');
        return;
      }
      setPeriods(editorPeriods);
      setBreaks(editorBreaks);
      setStructureModalOpen(false);
      showToast(data.message || 'Period structure saved', 'success');
      await fetchTimetableData(selectedYearId, selectedSectionId);
    } catch (err: any) {
      setStructureError(err.message || 'Network error');
    } finally {
      setSavingStructure(false);
    }
  };

  const openAssignModal = async (day: string, periodIndex: number) => {
    if (!meta.canEdit) return;
    if (viewMode === 'published') {
      showToast('Switch out of Published Preview to edit draft.', 'info');
      return;
    }
    if (isLockedPublished) {
      showToast('This timetable is published. Click "Edit Timetable" first to unlock a draft version.', 'warning');
      return;
    }

    const existing = displayedEntries.find(
      (e) => e.dayOfWeek === day && e.periodIndex === periodIndex
    );

    setEditingEntryId(existing?.id || null);
    setSlotForm({
      dayOfWeek: day,
      periodIndex,
      subjectId: existing?.subjectId || '',
      teacherId: existing?.teacherId || '',
      classroomId: existing?.classroomId || '',
    });
    setModalError(null);
    setSlotOptions(null);
    setLoadingSlotOptions(true);
    setModalOpen(true);

    try {
      const params = new URLSearchParams({
        academicYearId: selectedYearId,
        sectionId: selectedSectionId,
        dayOfWeek: day,
        periodIndex: String(periodIndex),
      });
      const res = await fetch(`/api/timetable/slot-options?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Could not load configured master data for this slot.');
        return;
      }

      setSlotOptions(data);

      // Auto-select valid existing IDs if still eligible, otherwise prefer a subject that already has an available allocated teacher
      const subjectWithTeacher = data.subjects.find((s: any) =>
        (data.teachersBySubject?.[s.id] || []).some((t: any) => t.isAvailable)
      );
      const validSubjectId =
        existing?.subjectId && data.subjects.some((s: any) => s.id === existing.subjectId)
          ? existing.subjectId
          : subjectWithTeacher?.id || data.subjects[0]?.id || '';

      const subjectTeachers = validSubjectId ? data.teachersBySubject?.[validSubjectId] || [] : [];
      const validTeacherId =
        existing?.teacherId &&
        subjectTeachers.some((t: any) => t.id === existing.teacherId && t.isAvailable)
          ? existing.teacherId
          : subjectTeachers.find((t: any) => t.isAvailable)?.id || '';

      const validClassroomId =
        existing?.classroomId && data.classrooms.some((r: any) => r.id === existing.classroomId)
          ? existing.classroomId
          : data.classrooms[0]?.id || '';

      setQuickAllocTeacherId(
        (data.allActiveTeachers || []).find((t: any) => t.isAvailable)?.id ||
          data.allActiveTeachers?.[0]?.id ||
          ''
      );

      setSlotForm({
        dayOfWeek: day,
        periodIndex,
        subjectId: validSubjectId,
        teacherId: validTeacherId,
        classroomId: validClassroomId,
      });
    } catch {
      setModalError('Network error loading master data options.');
    } finally {
      setLoadingSlotOptions(false);
    }
  };

  const handleQuickAllocateTeacher = async () => {
    if (!quickAllocTeacherId || !slotForm.subjectId || !selectedYearId || !selectedClassId || !selectedSectionId) {
      return;
    }
    setQuickAllocating(true);
    setModalError(null);
    try {
      const res = await fetch('/api/hr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ALLOCATE_TEACHING_ASSIGNMENT',
          teacherId: quickAllocTeacherId,
          academicYearId: selectedYearId,
          classId: selectedClassId,
          sectionId: selectedSectionId,
          subjectId: slotForm.subjectId,
          role: 'SUBJECT_TEACHER',
          periodsPerWeek: 5,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Could not allocate teacher to this subject.');
        return;
      }

      // Refresh slot options from MySQL so the teacher dropdown updates immediately
      const params = new URLSearchParams({
        academicYearId: selectedYearId,
        sectionId: selectedSectionId,
        dayOfWeek: slotForm.dayOfWeek,
        periodIndex: String(slotForm.periodIndex),
      });
      const optRes = await fetch(`/api/timetable/slot-options?${params.toString()}`, {
        cache: 'no-store',
      });
      const optData = await optRes.json();
      if (optRes.ok) {
        setSlotOptions(optData);
        const refreshedTeachers = optData.teachersBySubject?.[slotForm.subjectId] || [];
        const picked =
          refreshedTeachers.find((t: any) => t.id === quickAllocTeacherId && t.isAvailable)?.id ||
          refreshedTeachers.find((t: any) => t.isAvailable)?.id ||
          '';
        setSlotForm((prev) => ({ ...prev, teacherId: picked }));
      }
      showToast('Faculty allocated to subject & ready to assign!', 'success');
    } catch {
      setModalError('Network error allocating faculty.');
    } finally {
      setQuickAllocating(false);
    }
  };

  const handleSubjectSelectChange = (newSubjectId: string) => {
    const eligibleTeachers = slotOptions?.teachersBySubject?.[newSubjectId] || [];
    const firstAvailableTeacher = eligibleTeachers.find((t) => t.isAvailable)?.id || '';
    setSlotForm((prev) => ({
      ...prev,
      subjectId: newSubjectId,
      teacherId: firstAvailableTeacher,
    }));
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotForm.subjectId || !slotForm.teacherId || !slotForm.classroomId) {
      setModalError('Please select a configured Subject, allocated Teacher, and registered Classroom.');
      return;
    }
    setSavingSlot(true);
    setModalError(null);

    try {
      const res = await fetch('/api/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          academicYearId: selectedYearId,
          sectionId: selectedSectionId,
          subjectId: slotForm.subjectId,
          teacherId: slotForm.teacherId,
          classroomId: slotForm.classroomId,
          dayOfWeek: slotForm.dayOfWeek,
          periodIndex: Number(slotForm.periodIndex),
          workingDays,
          periods,
          breaks,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Validation or clash error');
        if (Array.isArray(data.conflicts)) setConflicts(data.conflicts);
        return;
      }

      setDraftTimetable(data.timetable);
      setConflicts((prev) =>
        prev.filter(
          (c) => !(c.dayOfWeek === slotForm.dayOfWeek && c.periodIndex === Number(slotForm.periodIndex))
        )
      );
      setModalOpen(false);
      showToast(
        `Saved ${data.entry.subject?.name} (${slotForm.dayOfWeek} · Period ${slotForm.periodIndex})`,
        'success'
      );
    } catch (err: any) {
      setModalError(err.message || 'Network error while saving assignment');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleDeleteSlot = async () => {
    if (!editingEntryId) return;
    setSavingSlot(true);
    try {
      const res = await fetch(`/api/timetable?entryId=${encodeURIComponent(editingEntryId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Could not remove slot');
        return;
      }
      setModalOpen(false);
      showToast('Period slot cleared from draft', 'success');
      await fetchTimetableData(selectedYearId, selectedSectionId);
    } catch (err: any) {
      setModalError(err.message || 'Delete failed');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleSaveToSelectedSections = async (publishAfterSave: boolean) => {
    const targets =
      saveTargetSectionIds.length > 0 ? saveTargetSectionIds : [selectedSectionId];
    if (!targets.length || !selectedYearId || !selectedSectionId) return;

    const busyKey = publishAfterSave ? 'PUBLISH_SECTIONS' : 'SAVE_SECTIONS';
    setActionBusy(busyKey);
    setConflicts([]);
    try {
      const res = await fetch('/api/timetable/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_TO_SECTIONS',
          academicYearId: selectedYearId,
          sectionId: selectedSectionId,
          targetSectionIds: targets,
          timetableId: draftTimetable?.id || null,
          workingDays,
          periods,
          breaks,
          publishAfterSave,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data.conflicts)) setConflicts(data.conflicts);
        showToast(data.error || 'Could not save timetable to selected sections', 'error');
        return;
      }

      const hasBlocked = Array.isArray(data.results)
        ? data.results.some((r: any) => r.status === 'PUBLISH_BLOCKED' || r.skippedClashes > 0)
        : false;
      showToast(data.message || 'Timetable saved successfully', hasBlocked ? 'info' : 'success');
      await fetchTimetableData(selectedYearId, selectedSectionId);
    } catch {
      showToast('Network error saving timetable', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const runLifecycleAction = async (
    action: 'SAVE_DRAFT' | 'PUBLISH' | 'START_EDIT' | 'RESET_DRAFT'
  ) => {
    setActionBusy(action);
    try {
      const res = await fetch('/api/timetable/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          academicYearId: selectedYearId,
          sectionId: selectedSectionId,
          timetableId: draftTimetable?.id || null,
          workingDays,
          periods,
          breaks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data.conflicts)) setConflicts(data.conflicts);
        showToast(data.error || 'Action failed', 'error');
        return;
      }

      setConflicts([]);
      setResetConfirmOpen(false);
      setViewMode('working');
      showToast(data.message || 'Timetable updated', 'success');
      await fetchTimetableData(selectedYearId, selectedSectionId);
    } catch {
      showToast('Network error executing timetable action', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const toggleSaturday = () => {
    if (!canModifyCells) return;
    setWorkingDays((prev) =>
      prev.includes('SATURDAY') ? prev.filter((d) => d !== 'SATURDAY') : [...prev, 'SATURDAY']
    );
  };

  const cellHasConflict = (day: string, periodIndex: number) =>
    conflicts.find((c) => c.dayOfWeek === day && c.periodIndex === periodIndex);

  const handleDownloadPdf = async () => {
    try {
      const selectedYearObj = (meta.academicYears || []).find((y: any) => y.id === selectedYearId);
      const statusLabel =
        viewMode === 'published' && publishedTimetable
          ? `Official Published v${publishedTimetable.version}`
          : draftTimetable
          ? `Draft v${draftTimetable.version}`
          : publishedTimetable
          ? `Published v${publishedTimetable.version}`
          : 'Schedule';

      const fileName = await downloadTimetablePdf({
        className: currentClass?.name || 'Class',
        sectionName: currentSection?.name || 'A',
        academicYearName: selectedYearObj?.name || 'Current Session',
        statusLabel,
        days: displayedDays,
        columns: matrixColumns.map((col) =>
          col.type === 'BREAK'
            ? { type: 'BREAK', label: col.label, start: col.start, end: col.end }
            : { type: 'PERIOD', index: col.index, label: col.label, start: col.start, end: col.end }
        ),
        entries: displayedEntries,
      });
      showToast(`Downloaded ${fileName}`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate timetable PDF', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-[22px] font-bold text-[#14142B] tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </span>
            <span>Interactive Timetable Matrix &amp; Clash Prevention</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Configure custom periods &amp; breaks per class, extend periods anytime, save drafts per section, and publish to the live dashboard.
          </p>
        </div>

        {workspaceTab === 'matrix' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={showCoverage ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setShowCoverage((v) => !v)}
              leftIcon={<Layers className="w-3.5 h-3.5" />}
            >
              All Classes ({coverageStats.published}/{coverageStats.total} Published)
            </Button>
            {publishedTimetable && (
              <Button
                variant={viewMode === 'published' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setViewMode(viewMode === 'published' ? 'working' : 'published')}
                leftIcon={<Eye className="w-3.5 h-3.5" />}
              >
                {viewMode === 'published' ? 'Back to Editor' : 'View Published Timetable'}
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={handleDownloadPdf}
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
        )}
      </div>

      {/* Phase 2 Workspace Tabs: Matrix | Daily Substitutions | Teacher Workload | Faculty Timetable */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {[
          { id: 'matrix', label: 'Timetable Matrix', icon: CalendarDays },
          { id: 'substitutions', label: 'Daily Substitutions', icon: UserCheck },
          { id: 'workload', label: 'Teacher Workload', icon: BarChart3 },
          { id: 'faculty', label: 'Faculty Timetable', icon: GraduationCap },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = workspaceTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setWorkspaceTab(tab.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B] hover:bg-[#FAFBFD]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {workspaceTab === 'substitutions' && (
        <SubstitutionBoardView academicYearId={selectedYearId || undefined} />
      )}

      {workspaceTab === 'workload' && (
        <WorkloadMatrixView academicYearId={selectedYearId || undefined} />
      )}

      {workspaceTab === 'faculty' && (
        <FacultyTimetablePanel initialAcademicYearId={selectedYearId || undefined} />
      )}

      {workspaceTab === 'matrix' && (
        <>
      {/* Collapsible Class-by-Class Timetable Status Overview */}
      <AnimatePresence>
        {showCoverage && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden no-print"
          >
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#14142B]">
                    Class &amp; Section Timetable Status
                  </h3>
                  <p className="text-xs text-[#6B7280]">
                    Click any section chip to jump straight to its timetable, extend periods, or save/publish.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-[#15803D]">
                    <span className="w-2 h-2 rounded-full bg-[#22C55E]" /> Published ({coverageStats.published})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#A16207]">
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Draft ({coverageStats.draftOnly})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#6B7280]">
                    <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" /> Not Set ({coverageStats.total - coverageStats.published - coverageStats.draftOnly})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {meta.classes.map((cls: any) => (
                  <div
                    key={cls.id}
                    className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-2"
                  >
                    <p className="text-xs font-bold text-[#14142B]">{cls.name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(cls.sections || []).map((sec: any) => {
                        const isSelected = sec.id === selectedSectionId;
                        const statusColor = sec.hasPublished
                          ? 'bg-[#E7F8EE] text-[#15803D] border-[#A7E6BE]'
                          : sec.hasDraft
                          ? 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]'
                          : 'bg-white text-[#6B7280] border-[#E2E5EE]';
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => {
                              setSelectedClassId(cls.id);
                              setSelectedSectionId(sec.id);
                              setViewMode('working');
                              fetchTimetableData(selectedYearId, sec.id);
                            }}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${statusColor} ${
                              isSelected ? 'ring-2 ring-[#F2545B]' : 'hover:border-[#F2545B]'
                            }`}
                          >
                            Sec {sec.name} · {sec.periodCount}P
                            {sec.hasPublished ? ' ✓' : sec.hasDraft ? ' •' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Selector Bar + Lifecycle Status & Actions */}
      <Card className="p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <label className="font-bold text-[#14142B]">Academic Year:</label>
              <select
                aria-label="Academic Year"
                value={selectedYearId}
                onChange={(e) => handleYearChange(e.target.value)}
                className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
              >
                {meta.academicYears.map((y: any) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.isCurrent ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="font-bold text-[#14142B]">Class:</label>
              <select
                aria-label="Class"
                value={selectedClassId}
                onChange={(e) => handleClassChange(e.target.value)}
                className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
              >
                {meta.classes.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="font-bold text-[#14142B]">Section:</label>
              <select
                aria-label="Section"
                value={selectedSectionId}
                onChange={(e) => handleSectionChange(e.target.value)}
                className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
              >
                {(currentClass?.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name} {s.hasPublished ? '(Published)' : s.hasDraft ? '(Draft)' : '(New)'}
                  </option>
                ))}
              </select>
            </div>

            {canModifyCells && (
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={workingDays.includes('SATURDAY')}
                  onChange={toggleSaturday}
                  className="accent-[#F2545B] rounded"
                />
                <span className="font-semibold text-[#14142B]">Include Saturday</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="info">{displayedPeriods.length} Periods/Day</Badge>
            {viewMode === 'published' && publishedTimetable ? (
              <Badge variant="success">
                Official Published v{publishedTimetable.version} (Read-Only)
              </Badge>
            ) : draftTimetable ? (
              <Badge variant="amber">
                Draft v{draftTimetable.version}
                {publishedTimetable ? ` · Live v${publishedTimetable.version} Active` : ' · Unpublished'}
              </Badge>
            ) : publishedTimetable ? (
              <Badge variant="success">Published v{publishedTimetable.version}</Badge>
            ) : (
              <Badge variant="slate">Not Configured Yet</Badge>
            )}
          </div>
        </div>

        {/* Status Info + Action Buttons Row */}
        {meta.canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0F2F7]">
            <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-x-4 gap-y-1">
              {publishedTimetable?.publishedAt ? (
                <>
                  <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Published: {formatDate(publishedTimetable.publishedAt, 'dd MMM yyyy, hh:mm a')}
                  </span>
                  <span>
                    Updated: {formatDate(publishedTimetable.updatedAt, 'dd MMM yyyy, hh:mm a')}
                  </span>
                </>
              ) : (
                <span>
                  Extend or configure periods, assign subjects &amp; teachers, save draft, and{' '}
                  <strong className="text-[#14142B]">Publish Timetable</strong>.
                </span>
              )}
              {draftTimetable && publishedTimetable && (
                <span className="text-[#A16207] font-semibold">
                  Editing draft safely — dashboard still displays Published v{publishedTimetable.version} until republished.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isLockedPublished ? (
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={actionBusy === 'START_EDIT'}
                  onClick={() => runLifecycleAction('START_EDIT')}
                  leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                >
                  Edit Timetable
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={actionBusy === 'EXTEND_PERIOD'}
                    disabled={periods.length >= 12}
                    onClick={handleQuickExtendPeriod}
                    leftIcon={<PlusCircle className="w-3.5 h-3.5 text-[#F2545B]" />}
                  >
                    + Add Period
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openStructureModal}
                    leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                  >
                    Periods &amp; Breaks
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={actionBusy === 'SAVE_DRAFT'}
                    onClick={() => runLifecycleAction('SAVE_DRAFT')}
                    leftIcon={<Save className="w-3.5 h-3.5" />}
                  >
                    Save Draft
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={actionBusy === 'PUBLISH'}
                    disabled={displayedEntries.length === 0}
                    onClick={() => runLifecycleAction('PUBLISH')}
                    leftIcon={<Send className="w-3.5 h-3.5" />}
                  >
                    Publish Timetable
                  </Button>
                  {draftTimetable && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setResetConfirmOpen(true)}
                      leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                    >
                      Reset
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Validation / Clash Banner */}
      <AnimatePresence>
        {conflicts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-4 rounded-2xl bg-[#FFF0F1] border border-[#F2545B]/40 space-y-1.5 no-print"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {conflicts.length} Validation / Clash Issue{conflicts.length > 1 ? 's' : ''} Detected
              </span>
            </div>
            <ul className="list-disc pl-6 text-xs text-[#991B1B] space-y-1">
              {conflicts.map((c, idx) => (
                <li key={idx}>{c.message}</li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Weekly Timetable Grid */}
      {loading ? (
        <TableSkeleton rows={5} columns={7} />
      ) : (
        <motion.div
          key={`${selectedYearId}-${selectedSectionId}-${viewMode}-${displayedPeriods.length}-${draftTimetable?.id || publishedTimetable?.id || 'empty'}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Card className="print-container overflow-hidden">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-[#14142B]">
                  <span>
                    Weekly Schedule: {currentClass?.name || 'Class'} – Section{' '}
                    {currentSection?.name || 'A'}
                  </span>
                  {isLockedPublished && viewMode === 'working' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] bg-[#E7F8EE] px-2.5 py-0.5 rounded-full">
                      <Lock className="w-3 h-3" /> Published &amp; Locked
                    </span>
                  )}
                </CardTitle>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {canModifyCells
                    ? 'Click any cell to assign subject, teacher & room, or use "+ Add Period" / "Periods & Breaks" to extend this class timetable.'
                    : isLockedPublished
                    ? 'This official timetable is live on the dashboard. Click "Edit Timetable" above to extend periods or modify a new draft.'
                    : 'Read-only preview of the official published timetable.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-xs font-semibold text-[#6B7280]">
                  {displayedEntries.length} slot{displayedEntries.length === 1 ? '' : 's'} ·{' '}
                  {displayedPeriods.length} period{displayedPeriods.length === 1 ? '' : 's'}/day
                </div>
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
                    <th className="p-3 w-28 border-r border-[#ECEEF4]">Day / Period</th>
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
                        <th key={`p-${col.index}`} className="p-3 border-r border-[#ECEEF4] min-w-[146px]">
                          <div>
                            <span className="text-[#14142B]">{col.label}</span>
                            <span className="block text-[11px] text-[#6B7280] font-normal mt-0.5">
                              {formatTime12(col.start)} – {formatTime12(col.end)}
                            </span>
                          </div>
                        </th>
                      )
                    )}
                    {canModifyCells && periods.length < 12 && (
                      <th className="p-2 text-center w-20 bg-[#FFF0F1]/40 no-print">
                        <button
                          type="button"
                          onClick={handleQuickExtendPeriod}
                          disabled={actionBusy === 'EXTEND_PERIOD'}
                          className="inline-flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-xl text-[#F2545B] hover:bg-[#FFF0F1] transition-colors cursor-pointer"
                          title="Extend timetable by adding another period column"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span className="text-[10px] font-bold">Extend</span>
                        </button>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF4]">
                  {displayedDays.map((day) => (
                    <tr key={day} className="hover:bg-[#FAFBFD]/60 transition-colors">
                      <td className="p-3 font-bold text-[#14142B] bg-[#FAFBFD] border-r border-[#ECEEF4] uppercase tracking-wider text-xs">
                        {day}
                      </td>
                      {matrixColumns.map((col, idx) => {
                        if (col.type === 'BREAK') {
                          return (
                            <td
                              key={`brk-cell-${day}-${idx}`}
                              className="p-1.5 border-r border-[#ECEEF4] bg-[#FEF9C3]/25 text-center align-middle"
                            >
                              <span className="text-[10px] font-semibold text-[#A16207] block">
                                {col.label.split(' ')[0]}
                              </span>
                            </td>
                          );
                        }

                        const slot = displayedEntries.find(
                          (e) => e.dayOfWeek === day && e.periodIndex === col.index
                        );
                        const conflict = cellHasConflict(day, col.index);

                        return (
                          <td
                            key={`cell-${day}-${col.index}`}
                            onClick={() => openAssignModal(day, col.index)}
                            className={`p-2 border-r border-[#ECEEF4] align-top transition-colors group ${
                              canModifyCells ? 'cursor-pointer hover:bg-[#FFF0F1]/40' : ''
                            } ${conflict ? 'bg-[#FFF0F1] ring-2 ring-inset ring-[#F2545B]' : ''}`}
                          >
                            {slot ? (
                              <div
                                className={`p-2.5 rounded-xl border space-y-1 transition-all ${
                                  conflict
                                    ? 'bg-[#FFE4E6] border-[#F2545B] text-[#881337]'
                                    : getSubjectTone(slot.subject?.name || 'Subject')
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <p className="font-bold text-[12.5px] leading-snug">
                                    {slot.subject?.name || 'Subject'}
                                  </p>
                                  {canModifyCells && (
                                    <Edit2 className="w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity mt-0.5" />
                                  )}
                                </div>
                                <p className="text-[11px] opacity-85 font-medium truncate">
                                  {slot.teacher?.user
                                    ? `${slot.teacher.user.firstName} ${slot.teacher.user.lastName}`
                                    : 'Faculty'}
                                </p>
                                <div className="flex items-center justify-between text-[10px] opacity-75 pt-1 border-t border-black/10">
                                  <span className="truncate">{slot.roomNumber || 'Room TBA'}</span>
                                  <span className="shrink-0 font-semibold">
                                    {formatTime12(slot.startTime)}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div
                                className={`h-[76px] rounded-xl border border-dashed flex flex-col items-center justify-center transition-all ${
                                  canModifyCells
                                    ? 'border-[#D8DCE6] text-[#A0A4B0] group-hover:border-[#F2545B] group-hover:text-[#F2545B] group-hover:bg-white'
                                    : 'border-[#ECEEF4] text-[#CBD5E1] bg-[#FAFBFD]/50'
                                }`}
                              >
                                {canModifyCells ? (
                                  <>
                                    <Plus className="w-4 h-4" />
                                    <span className="text-[11px] font-semibold mt-0.5">Assign</span>
                                  </>
                                ) : (
                                  <span className="text-[11px]">Free Period</span>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      {canModifyCells && periods.length < 12 && (
                        <td className="p-2 bg-[#FAFBFD]/40 no-print" />
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Save & Target Section Bar right inside Weekly Schedule */}
            {meta.canEdit && viewMode === 'working' && (
              <div className="px-5 py-4 bg-[#FAFBFD] border-t border-[#ECEEF4] flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#14142B]">
                      Save / Apply to Section(s):
                    </span>
                    {(currentClass?.sections || []).map((sec: any) => {
                      const isChecked = saveTargetSectionIds.includes(sec.id);
                      const isCurrent = sec.id === selectedSectionId;
                      return (
                        <label
                          key={sec.id}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer select-none transition-all ${
                            isChecked
                              ? 'bg-[#FFF0F1] border-[#F2545B] text-[#B91C1C]'
                              : 'bg-white border-[#E2E5EE] text-[#4B5563] hover:border-[#F2545B]/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSaveTargetSection(sec.id)}
                            className="accent-[#F2545B] rounded"
                          />
                          <span>
                            {currentClass?.name} – Section {sec.name}
                            {isCurrent ? ' (Current)' : ''}
                          </span>
                        </label>
                      );
                    })}
                    {(currentClass?.sections || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const allIds = (currentClass?.sections || []).map((s: any) => s.id);
                          setSaveTargetSectionIds(
                            saveTargetSectionIds.length === allIds.length
                              ? [selectedSectionId]
                              : allIds
                          );
                        }}
                        className="text-[11px] font-bold text-[#F2545B] hover:underline ml-1 cursor-pointer"
                      >
                        {saveTargetSectionIds.length === (currentClass?.sections || []).length
                          ? 'Only Current'
                          : 'Select All Sections'}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7280]">
                    {saveTargetSectionIds.length > 1 ||
                    (saveTargetSectionIds.length === 1 &&
                      saveTargetSectionIds[0] !== selectedSectionId)
                      ? `Saves ${currentClass?.name} period timings & copies non-clashing slots to all checked sections (same-period teacher/room clashes are skipped safely).`
                      : `Saving directly to ${currentClass?.name || 'Class'} – Section ${currentSection?.name || 'A'}. Check other sections to apply this schedule to them too.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isLockedPublished ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={actionBusy === 'START_EDIT'}
                      onClick={() => runLifecycleAction('START_EDIT')}
                      leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                    >
                      Edit Timetable
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        isLoading={actionBusy === 'SAVE_SECTIONS'}
                        disabled={saveTargetSectionIds.length === 0}
                        onClick={() => handleSaveToSelectedSections(false)}
                        leftIcon={<Save className="w-3.5 h-3.5" />}
                      >
                        Save Timetable
                        {saveTargetSectionIds.length > 1
                          ? ` (${saveTargetSectionIds.length} Sections)`
                          : ''}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={actionBusy === 'PUBLISH_SECTIONS'}
                        disabled={displayedEntries.length === 0 || saveTargetSectionIds.length === 0}
                        onClick={() => handleSaveToSelectedSections(true)}
                        leftIcon={<Send className="w-3.5 h-3.5" />}
                      >
                        Save &amp; Publish
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </Card>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 1: MASTER-DATA-DRIVEN TIMETABLE SLOT SELECTOR */}
      {/* ---------------------------------------------------- */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingEntryId
            ? `Edit ${slotOptions?.slotInfo?.periodLabel || `Period ${slotForm.periodIndex}`}`
            : `Assign ${slotOptions?.slotInfo?.periodLabel || `Period ${slotForm.periodIndex}`}`
        }
        subtitle={`${currentClass?.name || ''} – Section ${currentSection?.name || ''} · Select from configured master records only`}
        maxWidth="md"
      >
        {loadingSlotOptions ? (
          <div className="py-10 text-center space-y-2 text-xs text-[#6B7280]">
            <div className="w-7 h-7 border-2 border-[#F2545B] border-t-transparent rounded-full animate-spin mx-auto" />
            <p>Loading configured subjects, allocated teachers &amp; available classrooms...</p>
          </div>
        ) : (
          <form onSubmit={handleSaveSlot} className="space-y-4 text-xs">
            {modalError && (
              <div className="p-3 bg-[#FFF0F1] border border-[#F2545B]/40 rounded-xl text-[#B91C1C] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-[#F2545B] shrink-0 mt-0.5" />
                <span className="leading-relaxed font-medium">{modalError}</span>
              </div>
            )}

            {/* READ-ONLY DAY, PERIOD & CONFIGURED TIMING SUMMARY */}
            <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-[#F5F6FA] border border-[#ECEEF4]">
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#A0A4B0]">
                  Day
                </span>
                <span className="block text-[13px] font-bold text-[#14142B] mt-0.5 capitalize">
                  {(slotOptions?.slotInfo?.dayOfWeek || slotForm.dayOfWeek).toLowerCase()}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#A0A4B0]">
                  Period
                </span>
                <span className="block text-[13px] font-bold text-[#14142B] mt-0.5">
                  {slotOptions?.slotInfo?.periodLabel || `Period ${slotForm.periodIndex}`}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#A0A4B0]">
                  Time
                </span>
                <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#F2545B] mt-0.5">
                  <Clock className="w-3 h-3 shrink-0" />
                  {slotOptions?.slotInfo
                    ? `${formatTime12(slotOptions.slotInfo.startTime)} – ${formatTime12(slotOptions.slotInfo.endTime)}`
                    : '—'}
                </span>
              </div>
            </div>

            {/* 1. SUBJECT DROPDOWN (Strictly mapped to Selected Class) */}
            <div>
              <label className={FORM_STYLES.label}>Subject *</label>
              {!slotOptions || slotOptions.subjects.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#FEF9C3]/50 border border-[#FDE047] text-[#854D0E] space-y-1.5">
                  <p className="font-semibold">
                    No eligible subjects configured. Please configure subjects in Subject Management.
                  </p>
                  <Link
                    href="/dashboard/academics?tab=subjects"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F2545B] hover:underline"
                  >
                    <span>Open Subject Management</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              ) : (
                <select
                  required
                  aria-label="Subject"
                  value={slotForm.subjectId}
                  onChange={(e) => handleSubjectSelectChange(e.target.value)}
                  className={FORM_STYLES.input}
                >
                  <option value="">Select configured subject...</option>
                  {slotOptions.subjects.map((sub) => {
                    const tCount = (slotOptions.teachersBySubject?.[sub.id] || []).length;
                    return (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} {sub.code ? `(${sub.code})` : ''} · {sub.type} ({tCount}{' '}
                        {tCount === 1 ? 'faculty' : 'faculty'})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>

            {/* 2. TEACHER DROPDOWN (Strictly allocated to Selected Subject & Class + Available) */}
            <div>
              <label className={FORM_STYLES.label}>Teacher *</label>
              {!slotForm.subjectId ? (
                <div className="p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-[#A0A4B0]">
                  Select a subject first to view eligible allocated teachers.
                </div>
              ) : (() => {
                  const eligible = slotOptions?.teachersBySubject?.[slotForm.subjectId] || [];
                  const masterFaculty = slotOptions?.allActiveTeachers || [];
                  if (eligible.length === 0) {
                    return (
                      <div className="p-3 rounded-xl bg-[#FEF9C3]/50 border border-[#FDE047] text-[#854D0E] space-y-2.5">
                        <p className="font-semibold">
                          No faculty allocated to this subject for {currentClass?.name} yet.
                        </p>
                        {masterFaculty.length > 0 && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <select
                              aria-label="Quick Allocate Faculty"
                              value={quickAllocTeacherId}
                              onChange={(e) => setQuickAllocTeacherId(e.target.value)}
                              className="flex-1 text-xs bg-white border border-[#EAB308]/50 rounded-lg px-2.5 py-2 text-[#14142B] focus:outline-none focus:border-[#F2545B]"
                            >
                              {masterFaculty.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({t.employeeCode}) · {t.specialization}
                                  {!t.isAvailable ? ` — Busy in ${t.busyReason}` : ''}
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              size="xs"
                              variant="primary"
                              isLoading={quickAllocating}
                              disabled={!quickAllocTeacherId}
                              onClick={handleQuickAllocateTeacher}
                            >
                              Allocate &amp; Select
                            </Button>
                          </div>
                        )}
                        <Link
                          href="/dashboard/hr?tab=allocations"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F2545B] hover:underline"
                        >
                          <span>Manage All Teacher-Subject Allocations in Teachers &amp; HR</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    );
                  }
                  const hasAnyAvailable = eligible.some((t) => t.isAvailable);
                  return (
                    <div className="space-y-1">
                      <select
                        required
                        aria-label="Teacher"
                        value={slotForm.teacherId}
                        onChange={(e) => setSlotForm({ ...slotForm, teacherId: e.target.value })}
                        className={FORM_STYLES.input}
                      >
                        <option value="">Select eligible teacher...</option>
                        {eligible.map((t) => (
                          <option key={t.id} value={t.id} disabled={!t.isAvailable}>
                            {t.name} ({t.specialization})
                            {!t.isAvailable ? ` — Busy in ${t.busyReason}` : ''}
                          </option>
                        ))}
                      </select>
                      {!hasAnyAvailable && (
                        <p className="text-[11px] font-medium text-[#B91C1C]">
                          All allocated teachers for this subject are occupied in other sections during this period.
                        </p>
                      )}
                    </div>
                  );
                })()}
            </div>

            {/* 3. CLASSROOM / LAB DROPDOWN (Strictly Registered & Available — NO Custom Input) */}
            <div>
              <label className={FORM_STYLES.label}>Classroom / Lab *</label>
              {!slotOptions || slotOptions.allClassroomsCount === 0 ? (
                <div className="p-3 rounded-xl bg-[#FEF9C3]/50 border border-[#FDE047] text-[#854D0E] space-y-1.5">
                  <p className="font-semibold">
                    No classrooms registered. Please add classrooms in Classroom Management.
                  </p>
                  <Link
                    href="/dashboard/academics?tab=classrooms"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F2545B] hover:underline"
                  >
                    <span>Open Classroom Management</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              ) : slotOptions.classrooms.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#FFF0F1] border border-[#F2545B]/30 text-[#B91C1C] font-semibold">
                  All {slotOptions.allClassroomsCount} registered classrooms are occupied during this period.
                </div>
              ) : (
                <select
                  required
                  aria-label="Classroom / Lab"
                  value={slotForm.classroomId}
                  onChange={(e) => setSlotForm({ ...slotForm, classroomId: e.target.value })}
                  className={FORM_STYLES.input}
                >
                  <option value="">Select registered classroom / lab...</option>
                  {slotOptions.classrooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name} ({room.roomNumber}) · {room.roomType.replace(/_/g, ' ')} · Cap {room.capacity}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="pt-3 border-t border-[#F0F2F7] flex items-center justify-between gap-2">
              <div>
                {editingEntryId && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    isLoading={savingSlot}
                    onClick={handleDeleteSlot}
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    Clear Slot
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={savingSlot}
                  disabled={!slotForm.subjectId || !slotForm.teacherId || !slotForm.classroomId}
                >
                  Save Assignment
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* ---------------------------------------------------- */}
      {/* MODAL 2: CONFIGURE & EXTEND PERIODS AND BREAKS */}
      {/* ---------------------------------------------------- */}
      <Modal
        isOpen={structureModalOpen}
        onClose={() => setStructureModalOpen(false)}
        title={`Configure Periods & Breaks — ${currentClass?.name || ''} (Sec ${currentSection?.name || ''})`}
        subtitle="Extend periods (up to 12/day), customize period labels/timings, or configure morning/lunch breaks."
        maxWidth="lg"
      >
        <div className="space-y-5 text-xs">
          {structureError && (
            <div className="p-3 bg-[#FFF0F1] border border-[#F2545B]/40 rounded-xl text-[#B91C1C] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F2545B] shrink-0 mt-0.5" />
              <span>{structureError}</span>
            </div>
          )}

          {/* Periods List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#14142B] text-sm">
                Daily Periods ({editorPeriods.length})
              </h4>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={editorPeriods.length >= 12}
                onClick={handleAddEditorPeriod}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Extend / Add Period
              </Button>
            </div>

            <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
              {editorPeriods.map((p, idx) => (
                <div
                  key={`ep-${idx}`}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]"
                >
                  <div className="col-span-4">
                    <input
                      type="text"
                      value={p.label}
                      onChange={(e) => {
                        const next = [...editorPeriods];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setEditorPeriods(next);
                      }}
                      className={FORM_STYLES.input}
                      placeholder={`Period ${p.index}`}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="time"
                      value={p.start}
                      onChange={(e) => {
                        const next = [...editorPeriods];
                        next[idx] = { ...next[idx], start: e.target.value };
                        setEditorPeriods(next);
                      }}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="time"
                      value={p.end}
                      onChange={(e) => {
                        const next = [...editorPeriods];
                        next[idx] = { ...next[idx], end: e.target.value };
                        setEditorPeriods(next);
                      }}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <button
                      type="button"
                      disabled={editorPeriods.length <= 1}
                      onClick={() => handleRemoveEditorPeriod(p.index)}
                      className="p-2 rounded-lg text-[#A0A4B0] hover:text-[#F2545B] hover:bg-[#FFF0F1] disabled:opacity-30 cursor-pointer"
                      title="Remove period"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Breaks List */}
          <div className="space-y-2.5 pt-3 border-t border-[#F0F2F7]">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#14142B] text-sm">Breaks &amp; Lunch</h4>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddEditorBreak}
                leftIcon={<Coffee className="w-3.5 h-3.5" />}
              >
                Add Break
              </Button>
            </div>
            <div className="space-y-2">
              {editorBreaks.map((b, idx) => (
                <div
                  key={`eb-${idx}`}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#FEF9C3]/35 border border-[#FDE047]/60"
                >
                  <div className="col-span-4">
                    <input
                      type="text"
                      value={b.label}
                      onChange={(e) => {
                        const next = [...editorBreaks];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setEditorBreaks(next);
                      }}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div className="col-span-2">
                    <select
                      value={b.afterPeriod}
                      onChange={(e) => {
                        const next = [...editorBreaks];
                        next[idx] = { ...next[idx], afterPeriod: Number(e.target.value) };
                        setEditorBreaks(next);
                      }}
                      className={FORM_STYLES.input}
                    >
                      {editorPeriods.map((p) => (
                        <option key={p.index} value={p.index}>
                          After P{p.index}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <input
                      type="time"
                      value={b.startTime}
                      onChange={(e) => {
                        const next = [...editorBreaks];
                        next[idx] = { ...next[idx], startTime: e.target.value };
                        setEditorBreaks(next);
                      }}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="time"
                      value={b.endTime}
                      onChange={(e) => {
                        const next = [...editorBreaks];
                        next[idx] = { ...next[idx], endTime: e.target.value };
                        setEditorBreaks(next);
                      }}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setEditorBreaks(editorBreaks.filter((_, i) => i !== idx))}
                      className="p-2 rounded-lg text-[#A16207] hover:text-[#F2545B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Save Actions */}
          <div className="pt-3 border-t border-[#F0F2F7] flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={savingStructure}
              onClick={() => handleSaveStructure(true)}
            >
              Apply to All Sections of {currentClass?.name}
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStructureModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={savingStructure}
                onClick={() => handleSaveStructure(false)}
              >
                Save Period Structure
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* ---------------------------------------------------- */}
      {/* MODAL 3: CONFIRM RESET CHANGES */}
      {/* ---------------------------------------------------- */}
      <Modal
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Reset Draft Changes?"
        subtitle="This will discard your unpublished draft edits for this class & section."
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#6B7280] leading-relaxed">
            {publishedTimetable
              ? `Discarding draft v${draftTimetable?.version} will restore the currently Published v${publishedTimetable.version} timetable view.`
              : 'Discarding this draft will clear all unassigned/draft periods for this section.'}
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F0F2F7]">
            <Button variant="outline" size="sm" onClick={() => setResetConfirmOpen(false)}>
              Keep Editing
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={actionBusy === 'RESET_DRAFT'}
              onClick={() => runLifecycleAction('RESET_DRAFT')}
            >
              Confirm Reset
            </Button>
          </div>
        </div>
      </Modal>
        </>
      )}
    </div>
  );
};
