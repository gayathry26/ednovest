'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Sparkles,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { showToast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

const ALL_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

const DEFAULT_PERIODS = [
  { index: 1, start: '08:30', end: '09:15' },
  { index: 2, start: '09:15', end: '10:00' },
  { index: 3, start: '10:15', end: '11:00' },
  { index: 4, start: '11:00', end: '11:45' },
  { index: 5, start: '12:15', end: '13:00' },
  { index: 6, start: '13:00', end: '13:45' },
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

export const TimetableClient: React.FC<{ userRole: string }> = ({ userRole }) => {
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
  const [breaks, setBreaks] = useState<
    Array<{ afterPeriod: number; label: string; startTime: string; endTime: string }>
  >([
    { afterPeriod: 2, label: 'Morning Break', startTime: '10:00', endTime: '10:15' },
    { afterPeriod: 4, label: 'Lunch Break', startTime: '11:45', endTime: '12:15' },
  ]);

  // Conflicts returned by backend validation (to highlight cells!)
  const [conflicts, setConflicts] = useState<
    Array<{ code: string; dayOfWeek?: string; periodIndex?: number; message: string }>
  >([]);

  // Assignment modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState({
    dayOfWeek: 'MONDAY',
    periodIndex: 1,
    subjectId: '',
    teacherId: '',
    startTime: '08:30',
    endTime: '09:15',
    roomNumber: 'Room 101',
    customRoom: '',
  });
  const [modalError, setModalError] = useState<string | null>(null);
  const [savingSlot, setSavingSlot] = useState(false);

  // Action states
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const fetchTimetableData = useCallback(
    async (yearId?: string, sectionId?: string) => {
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

        // Derive classId from selected section
        const matchedClass = (data.classes || []).find((c: any) =>
          c.sections.some((s: any) => s.id === resolvedSectionId)
        );
        if (matchedClass) setSelectedClassId(matchedClass.id);

        setDraftTimetable(data.draftTimetable || null);
        setPublishedTimetable(data.publishedTimetable || null);
        setConflicts([]);

        const activeSource = data.draftTimetable || data.publishedTimetable;
        if (activeSource?.workingDays?.length) {
          setWorkingDays(activeSource.workingDays);
        } else {
          setWorkingDays(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']);
        }
        if (activeSource?.breaks?.length) {
          setBreaks(activeSource.breaks);
        }

        // If a draft exists, show working editor; otherwise stay in working view (which renders published read-only or empty grid)
        if (!data.publishedTimetable) {
          setViewMode('working');
        }
      } catch {
        showToast('Network error loading timetable', 'error');
      } finally {
        setLoading(false);
      }
    },
    []
  );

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

  // Determine which timetable is currently displayed and whether cells are editable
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
  const displayedBreaks =
    viewMode === 'published' && publishedTimetable?.breaks?.length
      ? publishedTimetable.breaks
      : breaks;

  const canModifyCells = meta.canEdit && viewMode === 'working' && !isLockedPublished;

  // Build ordered column items combining periods + break dividers
  const matrixColumns = useMemo(() => {
    const cols: Array<
      | { type: 'PERIOD'; index: number; start: string; end: string }
      | { type: 'BREAK'; label: string; start: string; end: string; afterPeriod: number }
    > = [];
    for (const p of DEFAULT_PERIODS) {
      cols.push({ type: 'PERIOD', index: p.index, start: p.start, end: p.end });
      const brk = displayedBreaks.find((b: any) => b.afterPeriod === p.index);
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
  }, [displayedBreaks]);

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
    if (firstSecId) {
      fetchTimetableData(selectedYearId, firstSecId);
    }
  };

  const handleSectionChange = (newSectionId: string) => {
    setSelectedSectionId(newSectionId);
    setViewMode('working');
    fetchTimetableData(selectedYearId, newSectionId);
  };

  const openAssignModal = (day: string, periodIndex: number) => {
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
    const defaultTiming = DEFAULT_PERIODS.find((p) => p.index === periodIndex) || DEFAULT_PERIODS[0];
    const defaultRoom = existing?.roomNumber || currentSection?.roomNo || meta.classrooms[0] || 'Room 101';
    const isKnownRoom = meta.classrooms.includes(defaultRoom);

    setEditingEntryId(existing?.id || null);
    setSlotForm({
      dayOfWeek: day,
      periodIndex,
      subjectId: existing?.subjectId || meta.subjects[0]?.id || '',
      teacherId: existing?.teacherId || meta.teachers[0]?.id || '',
      startTime: existing?.startTime || defaultTiming.start,
      endTime: existing?.endTime || defaultTiming.end,
      roomNumber: isKnownRoom ? defaultRoom : '__CUSTOM__',
      customRoom: isKnownRoom ? '' : defaultRoom,
    });
    setModalError(null);
    setModalOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSlot(true);
    setModalError(null);

    const finalRoom =
      slotForm.roomNumber === '__CUSTOM__' ? slotForm.customRoom.trim() : slotForm.roomNumber;

    try {
      const res = await fetch('/api/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          academicYearId: selectedYearId,
          sectionId: selectedSectionId,
          subjectId: slotForm.subjectId,
          teacherId: slotForm.teacherId,
          dayOfWeek: slotForm.dayOfWeek,
          periodIndex: Number(slotForm.periodIndex),
          startTime: slotForm.startTime,
          endTime: slotForm.endTime,
          roomNumber: finalRoom,
          workingDays,
          breaks,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Validation or clash error');
        if (Array.isArray(data.conflicts)) {
          setConflicts(data.conflicts);
        }
        return;
      }

      // Update working draft immediately without reloading the browser!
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
          breaks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data.conflicts)) {
          setConflicts(data.conflicts);
        }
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
      prev.includes('SATURDAY')
        ? prev.filter((d) => d !== 'SATURDAY')
        : [...prev, 'SATURDAY']
    );
  };

  const cellHasConflict = (day: string, periodIndex: number) =>
    conflicts.find((c) => c.dayOfWeek === day && c.periodIndex === periodIndex);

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
            Database-backed weekly schedules with real-time teacher, classroom &amp; overlap validation, safe draft editing, and official dashboard publishing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="w-3.5 h-3.5" />}
          >
            Print Timetable
          </Button>
        </div>
      </div>

      {/* Selector Bar + Lifecycle Status & Actions */}
      <Card className="p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Academic Year / Class / Section Selectors */}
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
                    Section {s.name}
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

          {/* Status Pill */}
          <div className="flex items-center gap-2">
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
              <Badge variant="success">
                Published v{publishedTimetable.version}
              </Badge>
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
                    Last Updated: {formatDate(publishedTimetable.updatedAt, 'dd MMM yyyy, hh:mm a')}
                  </span>
                </>
              ) : (
                <span>
                  Assign subjects &amp; teachers below, save as draft, then click{' '}
                  <strong className="text-[#14142B]">Publish Timetable</strong> to push to the main dashboard.
                </span>
              )}
              {draftTimetable && publishedTimetable && (
                <span className="text-[#A16207] font-semibold">
                  Editing draft safely — main dashboard still shows Published v{publishedTimetable.version} until republished.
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
                      Reset Changes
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
          key={`${selectedYearId}-${selectedSectionId}-${viewMode}-${draftTimetable?.id || publishedTimetable?.id || 'empty'}`}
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
                    ? 'Click any period cell to assign or edit subject, teacher, timings & classroom with real-time clash prevention.'
                    : isLockedPublished
                    ? 'This official timetable is live on the dashboard. Click "Edit Timetable" above to safely modify a new draft.'
                    : 'Read-only preview of the official published timetable.'}
                </p>
              </div>
              <div className="text-xs font-semibold text-[#6B7280]">
                {displayedEntries.length} period{displayedEntries.length === 1 ? '' : 's'} scheduled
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
                        <th key={`p-${col.index}`} className="p-3 border-r border-[#ECEEF4] min-w-[148px]">
                          <div>
                            <span className="text-[#14142B]">Period {col.index}</span>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL: ASSIGN / EDIT TIMETABLE PERIOD */}
      {/* ---------------------------------------------------- */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingEntryId
            ? `Edit Period ${slotForm.periodIndex} (${slotForm.dayOfWeek})`
            : `Assign Period ${slotForm.periodIndex} (${slotForm.dayOfWeek})`
        }
        subtitle={`${currentClass?.name || ''} – Section ${currentSection?.name || ''} · Real-time teacher, room & overlap validation`}
        maxWidth="md"
      >
        <form onSubmit={handleSaveSlot} className="space-y-4 text-xs">
          {modalError && (
            <div className="p-3 bg-[#FFF0F1] border border-[#F2545B]/40 rounded-xl text-[#B91C1C] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F2545B] shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{modalError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Day *</label>
              <select
                value={slotForm.dayOfWeek}
                onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: e.target.value })}
                className={FORM_STYLES.input}
              >
                {ALL_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Period *</label>
              <select
                value={slotForm.periodIndex}
                onChange={(e) => {
                  const pIdx = Number(e.target.value);
                  const timing = DEFAULT_PERIODS.find((p) => p.index === pIdx);
                  setSlotForm({
                    ...slotForm,
                    periodIndex: pIdx,
                    startTime: timing?.start || slotForm.startTime,
                    endTime: timing?.end || slotForm.endTime,
                  });
                }}
                className={FORM_STYLES.input}
              >
                {DEFAULT_PERIODS.map((p) => (
                  <option key={p.index} value={p.index}>
                    Period {p.index} ({formatTime12(p.start)} – {formatTime12(p.end)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={FORM_STYLES.label}>Subject *</label>
            <select
              required
              value={slotForm.subjectId}
              onChange={(e) => setSlotForm({ ...slotForm, subjectId: e.target.value })}
              className={FORM_STYLES.input}
            >
              <option value="">Select Subject...</option>
              {meta.subjects.map((sub: any) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} {sub.code ? `(${sub.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={FORM_STYLES.label}>Teacher *</label>
            <select
              required
              value={slotForm.teacherId}
              onChange={(e) => setSlotForm({ ...slotForm, teacherId: e.target.value })}
              className={FORM_STYLES.input}
            >
              <option value="">Select Active Teacher...</option>
              {meta.teachers.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.user?.firstName} {t.user?.lastName} — {t.specialization || 'Faculty'}
                  {t.eligibleSubjects?.length ? ` [${t.eligibleSubjects.join(', ')}]` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Start Time *</label>
              <input
                type="time"
                required
                value={slotForm.startTime}
                onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>End Time *</label>
              <input
                type="time"
                required
                value={slotForm.endTime}
                onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>

          <div>
            <label className={FORM_STYLES.label}>Classroom / Lab</label>
            <select
              value={slotForm.roomNumber}
              onChange={(e) => setSlotForm({ ...slotForm, roomNumber: e.target.value })}
              className={FORM_STYLES.input}
            >
              {meta.classrooms.map((room: string) => (
                <option key={room} value={room}>
                  {room}
                </option>
              ))}
              <option value="__CUSTOM__">+ Custom Room / Lab...</option>
            </select>
            {slotForm.roomNumber === '__CUSTOM__' && (
              <input
                type="text"
                required
                placeholder="e.g., Room LKG-A or Chemistry Lab"
                value={slotForm.customRoom}
                onChange={(e) => setSlotForm({ ...slotForm, customRoom: e.target.value })}
                className={`${FORM_STYLES.input} mt-2`}
              />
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
              <Button type="submit" variant="primary" size="sm" isLoading={savingSlot}>
                Save Assignment
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* ---------------------------------------------------- */}
      {/* MODAL: CONFIRM RESET CHANGES */}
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
    </div>
  );
};
