'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  BarChart3,
  UserCheck,
  SlidersHorizontal,
  Save,
  Send,
  Lock,
  Unlock,
  RotateCcw,
  Search,
  Plus,
  Trash2,
  AlertTriangle,
  History,
  ArrowUpDown,
  Eye,
  Edit3,
  Award,
  Users,
  Table2,
  Printer,
  Download,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/formatters';

type WorkspaceView = 'entry' | 'overview' | 'matrix' | 'student' | 'analytics' | 'config';

interface EditableRow {
  studentId: string;
  rollNumber: string;
  admissionNumber: string;
  studentName: string;
  status: string;
  attendanceStatus: 'PRESENT' | 'ABSENT' | 'EXEMPTED' | 'MEDICAL_LEAVE' | 'WITHHELD';
  remarks: string;
  returnReason: string | null;
  components: Record<string, { marksObtained: string; attendanceStatus: string; remarks: string }>;
}

function resolveBand(
  pct: number,
  bands: Array<{ minPercent: number; maxPercent: number; gradeLabel: string; isPassing: boolean }>
) {
  for (const b of bands) {
    if (pct >= b.minPercent && pct <= b.maxPercent + 0.01) {
      return { grade: b.gradeLabel, isPassing: b.isPassing };
    }
  }
  return { grade: pct >= 33 ? 'D' : 'E', isPassing: pct >= 33 };
}

function statusBadgeVariant(status: string): 'success' | 'info' | 'amber' | 'danger' | 'slate' {
  switch (status) {
    case 'PUBLISHED':
    case 'FINALIZED':
      return 'success';
    case 'APPROVED':
    case 'SUBMITTED':
      return 'info';
    case 'RETURNED':
      return 'danger';
    case 'DRAFT':
      return 'amber';
    default:
      return 'slate';
  }
}

export const GradebookWorkspace: React.FC<{ userRole: string; refreshSignal?: number }> = ({
  userRole,
  refreshSignal = 0,
}) => {
  const isPrincipalReadOnly = userRole === 'PRINCIPAL';
  const [view, setView] = useState<WorkspaceView>('entry');
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [meta, setMeta] = useState<any>({
    permissions: { isAdmin: false, canConfigure: false, canApprove: false, canPublish: false, isTeacher: false },
    academicYears: [],
    classes: [],
    exams: [],
    gradingSchemes: [],
  });

  // Hierarchical Selection Controls: Academic Year -> Class -> Section -> Exam -> Subject
  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');

  // Active View Payloads
  const [loadingView, setLoadingView] = useState(false);
  const [entryData, setEntryData] = useState<any>(null);
  const [editableRows, setEditableRows] = useState<EditableRow[]>([]);
  const [overviewData, setOverviewData] = useState<any>(null);
  const [matrixData, setMatrixData] = useState<any>(null);
  const [matrixSearch, setMatrixSearch] = useState('');
  const [studentData, setStudentData] = useState<any>(null);
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  // Table UX Controls
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'roll' | 'name' | 'total'>('roll');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showAudit, setShowAudit] = useState(false);

  // Action Busy States & Confirmation Prompts
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [reasonPrompt, setReasonPrompt] = useState<{
    action: 'RETURN' | 'REOPEN' | 'FINALIZE' | 'PUBLISH';
    reason: string;
  } | null>(null);

  // Assessment Configuration Editor State (Phase 5)
  const [configForm, setConfigForm] = useState<{
    passingMarks: string;
    calculationMethod: string;
    roundingRule: string;
    gradingSchemeId: string;
    components: Array<{
      id?: string;
      componentName: string;
      componentType: string;
      maximumMarks: string;
      passingMarks: string;
      weightage: string;
      isRequired: boolean;
    }>;
  }>({
    passingMarks: '33',
    calculationMethod: 'SUM',
    roundingRule: 'TWO_DECIMALS',
    gradingSchemeId: '',
    components: [
      { componentName: 'Theory', componentType: 'THEORY', maximumMarks: '80', passingMarks: '', weightage: '80', isRequired: true },
      { componentName: 'Internal', componentType: 'INTERNAL', maximumMarks: '20', passingMarks: '', weightage: '20', isRequired: true },
    ],
  });
  const [configLocked, setConfigLocked] = useState(false);

  const loadMeta = useCallback(async (yearId?: string) => {
    setLoadingMeta(true);
    try {
      const params = new URLSearchParams({ mode: 'meta' });
      if (yearId) params.set('academicYearId', yearId);
      const res = await fetch(`/api/v1/exams/gradebook?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not load gradebook metadata', 'error');
        return;
      }
      setMeta(data);

      const nextYearId = yearId || data.selectedAcademicYearId || data.academicYears?.[0]?.id || '';
      setSelectedYearId(nextYearId);

      // Prefer a class that has both sections & subjects
      const validClass =
        data.classes.find((c: any) => c.id === selectedClassId) ||
        data.classes.find((c: any) => c.subjects?.length > 0 && c.sections?.length > 0) ||
        data.classes[0];
      const nextClassId = validClass?.id || '';
      const nextSectionId =
        validClass?.sections?.find((s: any) => s.id === selectedSectionId)?.id ||
        validClass?.sections?.[0]?.id ||
        '';
      const nextSubjectId =
        validClass?.subjects?.find((s: any) => s.id === selectedSubjectId)?.id ||
        validClass?.subjects?.[0]?.id ||
        '';
      const nextExamId =
        data.exams.find((e: any) => e.id === selectedExamId)?.id ||
        data.exams[0]?.id ||
        '';

      setSelectedClassId(nextClassId);
      setSelectedSectionId(nextSectionId);
      setSelectedSubjectId(nextSubjectId);
      setSelectedExamId(nextExamId);
    } catch {
      showToast('Network error loading gradebook metadata', 'error');
    } finally {
      setLoadingMeta(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadMeta(selectedYearId || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  const currentClass = useMemo(
    () => (meta.classes || []).find((c: any) => c.id === selectedClassId) || null,
    [meta.classes, selectedClassId]
  );

  // Fetch data for active view whenever hierarchical selection or tab changes
  const loadActiveView = useCallback(async () => {
    if (!selectedClassId || !selectedSectionId || !selectedExamId) {
      setEntryData(null);
      setEditableRows([]);
      setOverviewData(null);
      setMatrixData(null);
      setStudentData(null);
      setAnalyticsData(null);
      return;
    }
    if ((view === 'entry' || view === 'analytics' || view === 'config') && !selectedSubjectId) {
      setEntryData(null);
      setEditableRows([]);
      setAnalyticsData(null);
      return;
    }

    setLoadingView(true);
    try {
      if (view === 'config') {
        const params = new URLSearchParams({
          examId: selectedExamId,
          classId: selectedClassId,
          subjectId: selectedSubjectId,
        });
        const res = await fetch(`/api/v1/exams/assessment-config?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (res.ok && data.config) {
          setConfigLocked(Boolean(data.isLockedByFinalizedMarks));
          setConfigForm({
            passingMarks: String(data.config.passingMarks ?? 33),
            calculationMethod: data.config.calculationMethod || 'SUM',
            roundingRule: data.config.roundingRule || 'TWO_DECIMALS',
            gradingSchemeId: data.config.gradingSchemeId || data.gradingSchemes?.[0]?.id || '',
            components: (data.config.components || []).map((c: any) => ({
              id: c.id,
              componentName: c.componentName,
              componentType: c.componentType,
              maximumMarks: String(c.maximumMarks),
              passingMarks: c.passingMarks !== null && c.passingMarks !== undefined ? String(c.passingMarks) : '',
              weightage: String(c.weightage ?? c.maximumMarks),
              isRequired: c.isRequired !== false,
            })),
          });
        }
        return;
      }

      const params = new URLSearchParams({
        mode: view,
        academicYearId: selectedYearId,
        classId: selectedClassId,
        sectionId: selectedSectionId,
        examId: selectedExamId,
      });
      if (selectedSubjectId && (view === 'entry' || view === 'analytics')) {
        params.set('subjectId', selectedSubjectId);
      }
      if (selectedStudentId && view === 'student') {
        params.set('studentId', selectedStudentId);
      }

      const res = await fetch(`/api/v1/exams/gradebook?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not load gradebook view', 'error');
        return;
      }

      if (view === 'entry') {
        setEntryData(data);
        setEditableRows(
          (data.rows || []).map((r: any) => {
            const comps: EditableRow['components'] = {};
            for (const c of data.configuration?.components || []) {
              const cur = r.components?.[c.id];
              comps[c.id] = {
                marksObtained:
                  cur?.marksObtained !== null && cur?.marksObtained !== undefined
                    ? String(cur.marksObtained)
                    : '',
                attendanceStatus: cur?.attendanceStatus || 'PRESENT',
                remarks: cur?.remarks || '',
              };
            }
            return {
              studentId: r.studentId,
              rollNumber: r.rollNumber,
              admissionNumber: r.admissionNumber,
              studentName: r.studentName,
              status: r.status,
              attendanceStatus: r.attendanceStatus || 'PRESENT',
              remarks: r.remarks || '',
              returnReason: r.returnReason || null,
              components: comps,
            };
          })
        );
        setCurrentPage(1);
      } else if (view === 'overview') {
        setOverviewData(data);
      } else if (view === 'matrix') {
        setMatrixData(data);
      } else if (view === 'student') {
        setStudentData(data);
        if (data.selectedStudent?.id && data.selectedStudent.id !== selectedStudentId) {
          setSelectedStudentId(data.selectedStudent.id);
        }
      } else if (view === 'analytics') {
        setAnalyticsData(data);
      }
    } catch {
      showToast('Network error loading gradebook view', 'error');
    } finally {
      setLoadingView(false);
    }
  }, [view, selectedYearId, selectedClassId, selectedSectionId, selectedExamId, selectedSubjectId, selectedStudentId]);

  useEffect(() => {
    if (!loadingMeta) loadActiveView();
  }, [loadingMeta, loadActiveView]);

  const handleClassChange = (newClassId: string) => {
    const cls = (meta.classes || []).find((c: any) => c.id === newClassId);
    setSelectedClassId(newClassId);
    setSelectedSectionId(cls?.sections?.[0]?.id || '');
    setSelectedSubjectId(cls?.subjects?.[0]?.id || '');
    setSelectedStudentId('');
  };

  // Live preview calculation for each editable student row
  const componentsDef: any[] = entryData?.configuration?.components || [];
  const gradingBands: any[] = entryData?.configuration?.gradingScheme?.bands || [];
  const calcMethod: string = entryData?.configuration?.calculationMethod || 'SUM';

  const computeLiveRow = useCallback(
    (row: EditableRow) => {
      if (row.attendanceStatus === 'ABSENT') {
        return { total: null, max: entryData?.configuration?.maximumMarks || 100, pct: null, grade: 'AB', error: null };
      }
      if (row.attendanceStatus === 'EXEMPTED') {
        return { total: null, max: 0, pct: null, grade: 'EX', error: null };
      }
      if (row.attendanceStatus === 'MEDICAL_LEAVE') {
        return { total: null, max: 0, pct: null, grade: 'ML', error: null };
      }
      if (row.attendanceStatus === 'WITHHELD') {
        return { total: null, max: entryData?.configuration?.maximumMarks || 100, pct: null, grade: 'WH', error: null };
      }

      let effMax = 0;
      let sum = 0;
      let weightedSum = 0;
      let weightTotal = 0;
      let anyEntered = false;
      let validationError: string | null = null;

      for (const comp of componentsDef) {
        const cell = row.components[comp.id];
        if (!cell) continue;
        if (cell.attendanceStatus === 'EXEMPTED' || cell.attendanceStatus === 'MEDICAL_LEAVE') {
          continue;
        }
        effMax += comp.maximumMarks;
        if (cell.attendanceStatus === 'ABSENT') continue;
        if (cell.marksObtained.trim() === '') continue;

        const val = Number(cell.marksObtained);
        if (isNaN(val) || val < 0) {
          validationError = `${comp.componentName} cannot be negative`;
          continue;
        }
        if (val > comp.maximumMarks) {
          validationError = `${comp.componentName} (${val}) > max (${comp.maximumMarks})`;
          continue;
        }
        anyEntered = true;
        sum += val;
        if (comp.maximumMarks > 0 && comp.weightage > 0) {
          weightedSum += (val / comp.maximumMarks) * comp.weightage;
          weightTotal += comp.weightage;
        }
      }

      if (!anyEntered || effMax === 0) {
        return { total: null, max: effMax, pct: null, grade: '-', error: validationError };
      }

      const pct =
        calcMethod === 'WEIGHTED' && weightTotal > 0
          ? Number(((weightedSum / weightTotal) * 100).toFixed(1))
          : Number(((sum / effMax) * 100).toFixed(1));
      const total =
        calcMethod === 'WEIGHTED' && weightTotal > 0
          ? Number(((pct / 100) * effMax).toFixed(1))
          : Number(sum.toFixed(1));
      const g = resolveBand(pct, gradingBands);
      return { total, max: effMax, pct, grade: g.grade, error: validationError };
    },
    [componentsDef, gradingBands, calcMethod, entryData?.configuration?.maximumMarks]
  );

  // Filter, sort & paginate rows
  const processedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = editableRows.filter(
      (r) =>
        !q ||
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNumber.toLowerCase().includes(q) ||
        r.rollNumber.toLowerCase().includes(q)
    );
    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'roll') cmp = a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true });
      else if (sortBy === 'name') cmp = a.studentName.localeCompare(b.studentName);
      else {
        const ta = computeLiveRow(a).total ?? -1;
        const tb = computeLiveRow(b).total ?? -1;
        cmp = ta - tb;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [editableRows, searchQuery, sortBy, sortDir, computeLiveRow]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return processedRows.slice(start, start + pageSize);
  }, [processedRows, currentPage, pageSize]);

  const anyRowValidationError = useMemo(
    () => editableRows.some((r) => Boolean(computeLiveRow(r).error)),
    [editableRows, computeLiveRow]
  );

  const isSubjectLocked =
    isPrincipalReadOnly ||
    Boolean(meta.permissions?.isReadOnly) ||
    Boolean(entryData?.context?.examLocked) ||
    ['FINALIZED', 'PUBLISHED'].includes(entryData?.summary?.aggregateStatus || '') ||
    (meta.permissions?.isTeacher &&
      ['SUBMITTED', 'APPROVED'].includes(entryData?.summary?.aggregateStatus || ''));

  const updateCell = (studentId: string, componentId: string, value: string) => {
    setEditableRows((prev) =>
      prev.map((r) =>
        r.studentId === studentId
          ? {
              ...r,
              components: {
                ...r.components,
                [componentId]: {
                  ...(r.components[componentId] || { attendanceStatus: 'PRESENT', remarks: '' }),
                  marksObtained: value,
                },
              },
            }
          : r
      )
    );
  };

  const updateComponentAttendance = (studentId: string, componentId: string, status: string) => {
    setEditableRows((prev) =>
      prev.map((r) =>
        r.studentId === studentId
          ? {
              ...r,
              components: {
                ...r.components,
                [componentId]: {
                  ...(r.components[componentId] || { marksObtained: '', remarks: '' }),
                  attendanceStatus: status,
                  marksObtained: status === 'PRESENT' ? r.components[componentId]?.marksObtained || '' : '',
                },
              },
            }
          : r
      )
    );
  };

  const updateRowField = (studentId: string, field: 'attendanceStatus' | 'remarks', value: any) => {
    setEditableRows((prev) =>
      prev.map((r) => (r.studentId === studentId ? { ...r, [field]: value } : r))
    );
  };

  // Keyboard-friendly Enter navigation (moves directly to the same component input on the next row)
  const handleCellKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number, compIdx: number) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = document.getElementById(`gb-input-${rowIdx + 1}-${compIdx}`) as HTMLInputElement | null;
      next?.focus();
      next?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = document.getElementById(`gb-input-${rowIdx - 1}-${compIdx}`) as HTMLInputElement | null;
      prev?.focus();
      prev?.select();
    }
  };

  const handleSaveMarks = async (mode: 'SAVE_DRAFT' | 'SAVE_MARKS') => {
    if (anyRowValidationError) {
      showToast('Please correct highlighted out-of-range marks before saving.', 'error');
      return;
    }
    setBusyAction(mode);
    try {
      const payloadEntries = editableRows.map((r) => ({
        studentId: r.studentId,
        attendanceStatus: r.attendanceStatus,
        remarks: r.remarks,
        components: componentsDef.map((c) => {
          const cell = r.components[c.id];
          return {
            assessmentComponentId: c.id,
            marksObtained:
              r.attendanceStatus === 'PRESENT' &&
              (cell?.attendanceStatus || 'PRESENT') === 'PRESENT' &&
              cell?.marksObtained !== '' &&
              cell?.marksObtained !== undefined
                ? Number(cell.marksObtained)
                : null,
            attendanceStatus: cell?.attendanceStatus || 'PRESENT',
            remarks: cell?.remarks || null,
          };
        }),
      }));

      const res = await fetch('/api/v1/exams/gradebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          examId: selectedExamId,
          classId: selectedClassId,
          sectionId: selectedSectionId,
          subjectId: selectedSubjectId,
          entries: payloadEntries,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to save marks', 'error');
        return;
      }
      showToast(
        mode === 'SAVE_DRAFT'
          ? `Saved draft marks for ${data.savedCount} students.`
          : `Saved & validated marks for ${data.savedCount} students!`,
        'success'
      );
      await loadActiveView();
    } catch {
      showToast('Network error saving marks', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWorkflowTransition = async (
    action: 'SUBMIT' | 'APPROVE' | 'RETURN' | 'FINALIZE' | 'REOPEN' | 'PUBLISH',
    reason?: string
  ) => {
    setBusyAction(action);
    try {
      const res = await fetch('/api/v1/exams/gradebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          examId: selectedExamId,
          classId: selectedClassId,
          sectionId: selectedSectionId,
          subjectId: selectedSubjectId,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || `Workflow ${action} failed`, 'error');
        return;
      }
      setReasonPrompt(null);
      showToast(`Marks transitioned to ${data.targetStatus} (${data.affectedCount} records).`, 'success');
      await loadActiveView();
    } catch {
      showToast('Network error executing workflow action', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAssessmentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('SAVE_CONFIG');
    try {
      const res = await fetch('/api/v1/exams/assessment-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPSERT_CONFIG',
          examId: selectedExamId,
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          passingMarks: Number(configForm.passingMarks || 33),
          calculationMethod: configForm.calculationMethod,
          roundingRule: configForm.roundingRule,
          gradingSchemeId: configForm.gradingSchemeId || null,
          components: configForm.components.map((c) => ({
            id: c.id,
            componentName: c.componentName,
            componentType: c.componentType,
            maximumMarks: Number(c.maximumMarks),
            passingMarks: c.passingMarks !== '' ? Number(c.passingMarks) : null,
            weightage: Number(c.weightage || c.maximumMarks),
            isRequired: c.isRequired,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not save assessment configuration', 'error');
        return;
      }
      showToast('Assessment configuration saved & synced!', 'success');
      await loadActiveView();
    } catch {
      showToast('Network error saving assessment configuration', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const applyPreset = (preset: 'THEORY_ONLY' | 'THEORY_INTERNAL' | 'THEORY_PRACTICAL_INTERNAL') => {
    if (preset === 'THEORY_ONLY') {
      setConfigForm((f) => ({
        ...f,
        passingMarks: '33',
        components: [
          { componentName: 'Theory', componentType: 'THEORY', maximumMarks: '100', passingMarks: '', weightage: '100', isRequired: true },
        ],
      }));
    } else if (preset === 'THEORY_INTERNAL') {
      setConfigForm((f) => ({
        ...f,
        passingMarks: '33',
        components: [
          { componentName: 'Theory', componentType: 'THEORY', maximumMarks: '80', passingMarks: '', weightage: '80', isRequired: true },
          { componentName: 'Internal', componentType: 'INTERNAL', maximumMarks: '20', passingMarks: '', weightage: '20', isRequired: true },
        ],
      }));
    } else {
      setConfigForm((f) => ({
        ...f,
        passingMarks: '33',
        components: [
          { componentName: 'Theory', componentType: 'THEORY', maximumMarks: '80', passingMarks: '', weightage: '80', isRequired: true },
          { componentName: 'Practical', componentType: 'PRACTICAL', maximumMarks: '10', passingMarks: '', weightage: '10', isRequired: true },
          { componentName: 'Internal', componentType: 'INTERNAL', maximumMarks: '10', passingMarks: '', weightage: '10', isRequired: true },
        ],
      }));
    }
  };

  const toggleSort = (col: 'roll' | 'name' | 'total') => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  if (loadingMeta) {
    return <TableSkeleton rows={6} columns={7} />;
  }

  const aggStatus = entryData?.summary?.aggregateStatus || 'PENDING';

  return (
    <div className="space-y-5">
      {/* PHASE 1: HIERARCHICAL SELECTION BAR (Academic Year -> Class -> Section -> Exam -> Subject) */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#14142B] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#F2545B]" />
              <span>Subject-Wise Marks Entry &amp; Gradebook Workspace</span>
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Select Academic Year → Class → Section → Examination → Subject to load enrolled students and dynamic assessment components.
            </p>
          </div>
          {meta.permissions?.isTeacher && (
            <Badge variant="info">Faculty Scoped Access (Assigned Subjects Only)</Badge>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* 1. Academic Year */}
          <div>
            <label className="block font-bold text-[#14142B] mb-1">1. Academic Year</label>
            <select
              aria-label="Gradebook Academic Year"
              value={selectedYearId}
              onChange={(e) => {
                setSelectedYearId(e.target.value);
                loadMeta(e.target.value);
              }}
              className="w-full px-3 py-2.5 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {(meta.academicYears || []).map((y: any) => (
                <option key={y.id} value={y.id}>
                  {y.name} {y.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Class */}
          <div>
            <label className="block font-bold text-[#14142B] mb-1">2. Class</label>
            <select
              aria-label="Gradebook Class"
              value={selectedClassId}
              onChange={(e) => handleClassChange(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {(meta.classes || []).length === 0 ? (
                <option value="">No classes available</option>
              ) : (
                (meta.classes || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* 3. Section (strictly belongs to selected Class) */}
          <div>
            <label className="block font-bold text-[#14142B] mb-1">3. Section</label>
            <select
              aria-label="Gradebook Section"
              value={selectedSectionId}
              onChange={(e) => {
                setSelectedSectionId(e.target.value);
                setSelectedStudentId('');
              }}
              className="w-full px-3 py-2.5 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {(currentClass?.sections || []).length === 0 ? (
                <option value="">No sections configured</option>
              ) : (
                (currentClass?.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* 4. Examination / Assessment */}
          <div>
            <label className="block font-bold text-[#14142B] mb-1">4. Examination</label>
            <select
              aria-label="Gradebook Examination"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {(meta.exams || []).length === 0 ? (
                <option value="">No exams created yet</option>
              ) : (
                (meta.exams || []).map((ex: any) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.term})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* 5. Subject (strictly assigned to selected Class) */}
          <div>
            <label className="block font-bold text-[#14142B] mb-1">5. Subject</label>
            <select
              aria-label="Gradebook Subject"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {(currentClass?.subjects || []).length === 0 ? (
                <option value="">No subjects mapped to class</option>
              ) : (
                (currentClass?.subjects || []).map((sub: any) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} {sub.code ? `(${sub.code})` : ''}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Workspace View Switcher Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F0F2F7]">
          {[
            { id: 'entry', label: 'Marks Entry', icon: Edit3 },
            { id: 'overview', label: 'Subject-wise Overview', icon: BookOpen },
            { id: 'matrix', label: 'All Students × All Subjects', icon: Table2 },
            { id: 'student', label: 'Student-wise Performance', icon: UserCheck },
            { id: 'analytics', label: 'Subject Analytics', icon: BarChart3 },
            ...(meta.permissions?.canConfigure
              ? [{ id: 'config', label: 'Assessment Configuration', icon: SlidersHorizontal }]
              : []),
          ].map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id as WorkspaceView)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.22)]'
                    : 'bg-[#F5F6FA] text-[#4B5563] border border-[#ECEEF4] hover:text-[#14142B] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* ================================================================= */}
      {/* VIEW A: FULL-PAGE SUBJECT-WISE MARKS ENTRY TABLE (PHASE 2 & 8)    */}
      {/* ================================================================= */}
      {view === 'entry' && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          {loadingView ? (
            <TableSkeleton rows={8} columns={8} />
          ) : !entryData ? (
            <Card className="p-10 text-center text-sm text-[#6B7280]">
              Select Class, Section, Examination, and Subject above to load enrolled students.
            </Card>
          ) : (
            <>
              {/* Context & Max Marks Breakdown Banner */}
              <Card className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-[#14142B]">
                        {entryData.context.className} – Section {entryData.context.sectionName} ·{' '}
                        {entryData.context.subjectName}
                      </h4>
                      <Badge variant={statusBadgeVariant(aggStatus)}>{aggStatus}</Badge>
                      {entryData.configuration.isLocked && (
                        <Badge variant="success">
                          <Lock className="w-3 h-3 mr-1 inline" /> Locked
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Exam: <strong className="text-[#14142B]">{entryData.context.examName}</strong> ·{' '}
                      Scale: <strong className="text-[#14142B]">{entryData.configuration.gradingScheme?.name || 'School Policy'}</strong> ·{' '}
                      Passing: <strong className="text-[#14142B]">{entryData.configuration.passingMarks}/{entryData.configuration.maximumMarks}</strong>
                    </p>
                  </div>

                  {/* Dynamic Component Max Marks Pills */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {componentsDef.map((c) => (
                      <span
                        key={c.id}
                        className="px-3 py-1.5 rounded-xl bg-[#FFF0F1] border border-[#F2545B]/25 text-[#8F1F26] font-bold"
                      >
                        {c.componentName}: {c.maximumMarks} marks
                      </span>
                    ))}
                    <span className="px-3 py-1.5 rounded-xl bg-[#14142B] text-white font-bold">
                      Total: {entryData.configuration.maximumMarks} marks
                    </span>
                  </div>
                </div>

                {entryData.summary.returnReason && (
                  <div className="p-3 rounded-xl bg-[#FFF0F1] border border-[#F2545B]/40 text-xs text-[#B91C1C] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>Returned for Correction:</strong> {entryData.summary.returnReason}
                    </span>
                  </div>
                )}

                {/* Quick Class Subject Pills + Search, Sort, Pagination & Progress Bar */}
                {(currentClass?.subjects || []).length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0F2F7] text-xs">
                    <span className="font-bold text-[#6B7280] text-[11px] uppercase tracking-wider">
                      Subjects:
                    </span>
                    {(currentClass?.subjects || []).map((sub: any) => {
                      const active = sub.id === selectedSubjectId;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setSelectedSubjectId(sub.id)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#FFF0F1] border-[#F2545B] text-[#B91C1C]'
                              : 'bg-[#F5F6FA] border-[#E2E5EE] text-[#4B5563] hover:border-[#F2545B]/50 hover:text-[#14142B]'
                          }`}
                        >
                          {sub.name} {sub.code ? `(${sub.code})` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Search, Sort, Pagination & Progress Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F0F2F7] text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setCurrentPage(1);
                        }}
                        placeholder="Search student name or admission no..."
                        className="pl-8 pr-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl text-xs w-64 focus:outline-none focus:border-[#F2545B]"
                      />
                    </div>

                    <select
                      aria-label="Rows per page"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="px-2.5 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B]"
                    >
                      <option value={25}>25 / page</option>
                      <option value={50}>50 / page</option>
                      <option value={200}>All Students</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-semibold text-[#4B5563]">
                      Entered:{' '}
                      <strong className="text-[#16A34A]">{entryData.summary.enteredCount}</strong> /{' '}
                      {entryData.summary.totalStudents} ({entryData.summary.pendingCount} pending)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAudit((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#F2545B] hover:underline cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Audit Trail ({entryData.auditTrail?.length || 0})</span>
                    </button>
                  </div>
                </div>
              </Card>

              {/* Full-Page Marks Entry Table with Sticky Header */}
              <Card className="overflow-hidden">
                {editableRows.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <Users className="w-8 h-8 text-[#9CA3AF] mx-auto" />
                    <p className="text-sm font-bold text-[#14142B]">
                      No students enrolled in {entryData.context.className} – Section {entryData.context.sectionName}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      Enroll students into this section via Admissions or Students before entering marks.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[560px]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-[#FAFBFD] text-[#14142B] font-bold border-b border-[#E2E5EE] shadow-xs">
                        <tr>
                          <th className="p-3 w-20">
                            <button
                              type="button"
                              onClick={() => toggleSort('roll')}
                              className="inline-flex items-center gap-1 cursor-pointer"
                            >
                              Roll No <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                          <th className="p-3 w-32">Admission No</th>
                          <th className="p-3 min-w-[180px]">
                            <button
                              type="button"
                              onClick={() => toggleSort('name')}
                              className="inline-flex items-center gap-1 cursor-pointer"
                            >
                              Student Name <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                          <th className="p-3 min-w-[150px]">Subject</th>
                          <th className="p-3 w-36">Attendance / Status</th>
                          {componentsDef.map((comp) => (
                            <th key={comp.id} className="p-3 min-w-[130px] text-center">
                              <span className="block">{comp.componentName}</span>
                              <span className="block text-[10.5px] font-semibold text-[#F2545B]">
                                Max {comp.maximumMarks}
                              </span>
                            </th>
                          ))}
                          <th className="p-3 w-24 text-center">
                            <button
                              type="button"
                              onClick={() => toggleSort('total')}
                              className="inline-flex items-center gap-1 cursor-pointer"
                            >
                              Total <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                          <th className="p-3 w-20 text-center">Grade</th>
                          <th className="p-3 min-w-[160px]">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEEF4]">
                        {paginatedRows.map((row, rowIdx) => {
                          const live = computeLiveRow(row);
                          const rowDisabled = isSubjectLocked;
                          const nonNumeric = row.attendanceStatus !== 'PRESENT';

                          return (
                            <tr
                              key={row.studentId}
                              className={`transition-colors ${
                                live.error
                                  ? 'bg-[#FFF0F1]/70'
                                  : nonNumeric
                                  ? 'bg-[#FFFBEB]/50'
                                  : 'hover:bg-[#FAFBFD]'
                              }`}
                            >
                              <td className="p-3 font-bold text-[#14142B] tabular-nums">{row.rollNumber}</td>
                              <td className="p-3 font-mono text-[11px] text-[#6B7280]">
                                {row.admissionNumber}
                              </td>
                              <td className="p-3">
                                <span className="font-bold text-[#14142B] block text-[13px]">
                                  {row.studentName}
                                </span>
                                {live.error && (
                                  <span className="text-[11px] font-semibold text-[#B91C1C]">
                                    {live.error}
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <span className="inline-flex flex-col">
                                  <span className="font-bold text-[#14142B] capitalize">
                                    {entryData.context.subjectName}
                                  </span>
                                  {entryData.context.subjectCode && (
                                    <span className="text-[10.5px] font-mono text-[#6B7280]">
                                      {entryData.context.subjectCode}
                                    </span>
                                  )}
                                </span>
                              </td>
                              <td className="p-3">
                                <select
                                  aria-label={`Attendance status for ${row.studentName}`}
                                  disabled={rowDisabled}
                                  value={row.attendanceStatus}
                                  onChange={(e) =>
                                    updateRowField(row.studentId, 'attendanceStatus', e.target.value)
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#D8DCE6] bg-white text-xs font-semibold text-[#14142B] disabled:opacity-60"
                                >
                                  <option value="PRESENT">Present</option>
                                  <option value="ABSENT">Absent (AB)</option>
                                  <option value="EXEMPTED">Exempted (EX)</option>
                                  <option value="MEDICAL_LEAVE">Medical Leave (ML)</option>
                                  <option value="WITHHELD">Withheld (WH)</option>
                                </select>
                              </td>

                              {componentsDef.map((comp, compIdx) => {
                                const cell = row.components[comp.id] || {
                                  marksObtained: '',
                                  attendanceStatus: 'PRESENT',
                                  remarks: '',
                                };
                                const valNum = cell.marksObtained !== '' ? Number(cell.marksObtained) : null;
                                const isInvalid =
                                  !nonNumeric &&
                                  cell.attendanceStatus === 'PRESENT' &&
                                  valNum !== null &&
                                  (isNaN(valNum) || valNum < 0 || valNum > comp.maximumMarks);

                                return (
                                  <td key={comp.id} className="p-2.5 text-center">
                                    {nonNumeric ? (
                                      <span className="text-[11px] font-bold text-[#92400E]">
                                        {row.attendanceStatus === 'ABSENT'
                                          ? 'AB'
                                          : row.attendanceStatus === 'EXEMPTED'
                                          ? 'EX'
                                          : row.attendanceStatus === 'MEDICAL_LEAVE'
                                          ? 'ML'
                                          : 'WH'}
                                      </span>
                                    ) : (
                                      <div className="flex flex-col items-center gap-1">
                                        <input
                                          id={`gb-input-${rowIdx}-${compIdx}`}
                                          type="number"
                                          step="0.5"
                                          min={0}
                                          max={comp.maximumMarks}
                                          disabled={rowDisabled || cell.attendanceStatus !== 'PRESENT'}
                                          value={cell.marksObtained}
                                          placeholder={
                                            cell.attendanceStatus === 'PRESENT'
                                              ? `0–${comp.maximumMarks}`
                                              : cell.attendanceStatus
                                          }
                                          onChange={(e) =>
                                            updateCell(row.studentId, comp.id, e.target.value)
                                          }
                                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, compIdx)}
                                          className={`w-24 text-center px-2 py-1.5 rounded-lg border text-sm font-bold tabular-nums focus:outline-none focus:ring-2 ${
                                            isInvalid
                                              ? 'border-[#F2545B] bg-[#FFF0F1] text-[#B91C1C] focus:ring-[#F2545B]/30'
                                              : 'border-[#D8DCE6] bg-white text-[#14142B] focus:border-[#F2545B] focus:ring-[#F2545B]/20'
                                          } disabled:bg-[#F5F6FA] disabled:text-[#9CA3AF]`}
                                        />
                                        {!rowDisabled && (
                                          <select
                                            aria-label={`${comp.componentName} status for ${row.studentName}`}
                                            value={cell.attendanceStatus}
                                            onChange={(e) =>
                                              updateComponentAttendance(row.studentId, comp.id, e.target.value)
                                            }
                                            className="text-[10px] text-[#6B7280] bg-transparent border-0 cursor-pointer focus:outline-none"
                                          >
                                            <option value="PRESENT">Present</option>
                                            <option value="ABSENT">Comp. Absent</option>
                                            <option value="EXEMPTED">Comp. Exempt</option>
                                          </select>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                );
                              })}

                              <td className="p-3 text-center">
                                <span className="font-bold text-[14px] text-[#14142B] tabular-nums block">
                                  {live.total !== null ? `${live.total}/${live.max}` : '—'}
                                </span>
                                {live.pct !== null && (
                                  <span className="text-[10.5px] font-semibold text-[#6B7280]">
                                    {live.pct}%
                                  </span>
                                )}
                              </td>

                              <td className="p-3 text-center">
                                <Badge
                                  variant={
                                    live.grade === 'AB' || live.grade === 'E' || live.grade === 'RA'
                                      ? 'danger'
                                      : live.grade === 'EX' || live.grade === 'ML'
                                      ? 'amber'
                                      : live.grade === '-'
                                      ? 'slate'
                                      : 'success'
                                  }
                                >
                                  {live.grade}
                                </Badge>
                              </td>

                              <td className="p-2.5">
                                <input
                                  type="text"
                                  disabled={rowDisabled}
                                  value={row.remarks}
                                  placeholder="Optional remark..."
                                  onChange={(e) => updateRowField(row.studentId, 'remarks', e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E5EE] bg-white text-xs text-[#14142B] focus:outline-none focus:border-[#F2545B] disabled:bg-[#F5F6FA]"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Pagination + Save / Workflow Action Footer */}
                {editableRows.length > 0 && (
                  <div className="p-4 bg-[#FAFBFD] border-t border-[#ECEEF4] space-y-3">
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between text-xs text-[#6B7280]">
                        <span>
                          Showing {(currentPage - 1) * pageSize + 1}–
                          {Math.min(currentPage * pageSize, processedRows.length)} of {processedRows.length}{' '}
                          students
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={currentPage <= 1}
                            onClick={() => setCurrentPage((p) => p - 1)}
                          >
                            Previous
                          </Button>
                          <span className="px-2 font-bold text-[#14142B]">
                            Page {currentPage} / {totalPages}
                          </span>
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={currentPage >= totalPages}
                            onClick={() => setCurrentPage((p) => p + 1)}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Inline Confirmation / Reason Strip for Return, Finalize, Reopen, Publish */}
                    {reasonPrompt && (
                      <div className="p-3.5 rounded-xl bg-white border-2 border-[#F2545B]/40 flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="flex-1 space-y-1">
                          <span className="text-xs font-bold text-[#14142B] block">
                            {reasonPrompt.action === 'RETURN'
                              ? 'Return Marks for Correction — Enter Reason:'
                              : reasonPrompt.action === 'REOPEN'
                              ? 'Authorize Reopening Finalized Marks — Enter Audit Reason:'
                              : reasonPrompt.action === 'FINALIZE'
                              ? 'Confirm Finalization: This will lock marks & assessment configuration for this subject.'
                              : 'Confirm Result Publish: This will publish finalized marks to Student & Parent Portals and Report Cards.'}
                          </span>
                          {(reasonPrompt.action === 'RETURN' || reasonPrompt.action === 'REOPEN') && (
                            <input
                              type="text"
                              value={reasonPrompt.reason}
                              onChange={(e) =>
                                setReasonPrompt({ ...reasonPrompt, reason: e.target.value })
                              }
                              placeholder="Enter detailed reason..."
                              className="w-full px-3 py-1.5 rounded-lg border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#F2545B]"
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => setReasonPrompt(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="xs"
                            variant="primary"
                            isLoading={busyAction === reasonPrompt.action}
                            onClick={() =>
                              handleWorkflowTransition(reasonPrompt.action, reasonPrompt.reason)
                            }
                          >
                            Confirm {reasonPrompt.action}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Primary Save & Workflow Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-[11.5px] text-[#6B7280]">
                        Tip: Use <strong>Tab</strong> to move across components and <strong>Enter</strong> to jump to the next student.
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isSubjectLocked && !isPrincipalReadOnly && !meta.permissions?.isReadOnly && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              isLoading={busyAction === 'SAVE_DRAFT'}
                              onClick={() => handleSaveMarks('SAVE_DRAFT')}
                              leftIcon={<Save className="w-3.5 h-3.5" />}
                            >
                              Save Draft
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              isLoading={busyAction === 'SAVE_MARKS'}
                              onClick={() => handleSaveMarks('SAVE_MARKS')}
                              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Save Marks
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              isLoading={busyAction === 'SUBMIT'}
                              onClick={() => handleWorkflowTransition('SUBMIT')}
                              leftIcon={<Send className="w-3.5 h-3.5" />}
                            >
                              Submit for Review
                            </Button>
                          </>
                        )}

                        {meta.permissions?.canApprove &&
                          ['SUBMITTED', 'DRAFT', 'RETURNED'].includes(aggStatus) && (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                isLoading={busyAction === 'APPROVE'}
                                onClick={() => handleWorkflowTransition('APPROVE')}
                                leftIcon={<CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />}
                              >
                                Approve
                              </Button>
                              {aggStatus === 'SUBMITTED' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setReasonPrompt({ action: 'RETURN', reason: '' })}
                                  leftIcon={<RotateCcw className="w-3.5 h-3.5 text-[#F2545B]" />}
                                >
                                  Return
                                </Button>
                              )}
                            </>
                          )}

                        {meta.permissions?.canApprove &&
                          !['FINALIZED', 'PUBLISHED', 'PENDING'].includes(aggStatus) && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => setReasonPrompt({ action: 'FINALIZE', reason: '' })}
                              leftIcon={<Lock className="w-3.5 h-3.5" />}
                            >
                              Finalize Marks
                            </Button>
                          )}

                        {meta.permissions?.canPublish && aggStatus === 'FINALIZED' && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setReasonPrompt({ action: 'PUBLISH', reason: '' })}
                            leftIcon={<Award className="w-3.5 h-3.5" />}
                          >
                            Publish Results
                          </Button>
                        )}

                        {meta.permissions?.canPublish &&
                          ['FINALIZED', 'PUBLISHED'].includes(aggStatus) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setReasonPrompt({ action: 'REOPEN', reason: '' })}
                              leftIcon={<Unlock className="w-3.5 h-3.5" />}
                            >
                              Authorize Reopen
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>
                )}
              </Card>

              {/* Marks Audit Trail Drawer/Section */}
              {showAudit && (
                <Card className="p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                    <History className="w-4 h-4 text-[#F2545B]" />
                    <span>Marks Audit History</span>
                  </h4>
                  {(entryData.auditTrail || []).length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No audit history recorded for this subject yet.</p>
                  ) : (
                    <div className="divide-y divide-[#F0F2F7] text-xs max-h-60 overflow-y-auto">
                      {entryData.auditTrail.map((log: any) => (
                        <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#14142B]">{log.studentName}</span> ·{' '}
                            <Badge variant="info" size="xs">{log.action}</Badge>{' '}
                            <span className="text-[#4B5563]">{log.reason}</span>
                          </div>
                          <span className="text-[11px] text-[#8E93A6]">
                            By {log.changedByName} · {formatDate(log.changedAt, 'dd MMM yyyy, hh:mm a')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </>
          )}
        </motion.div>
      )}

      {/* ================================================================= */}
      {/* VIEW B: ALL SUBJECTS OVERVIEW (PHASE 3)                           */}
      {/* ================================================================= */}
      {view === 'overview' && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
          {loadingView ? (
            <TableSkeleton rows={6} columns={7} />
          ) : !overviewData ? null : (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-[#14142B]">
                    All Subjects Marks Overview — {overviewData.className} (Section {overviewData.sectionName})
                  </CardTitle>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Exam: {overviewData.examName} · {overviewData.totalStudents} enrolled students
                  </p>
                </div>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#FAFBFD] text-[#14142B] font-bold border-y border-[#ECEEF4]">
                    <tr>
                      <th className="p-3">Subject</th>
                      <th className="p-3">Assigned Faculty</th>
                      <th className="p-3">Assessment Split</th>
                      <th className="p-3 text-center">Max Marks</th>
                      <th className="p-3 text-center">Students</th>
                      <th className="p-3 text-center">Entered</th>
                      <th className="p-3 text-center">Pending</th>
                      <th className="p-3 w-36">Completion</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEF4]">
                    {(overviewData.subjects || []).map((sub: any) => (
                      <tr key={sub.subjectId} className="hover:bg-[#FAFBFD]">
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSubjectId(sub.subjectId);
                              setView('entry');
                            }}
                            className="font-bold text-[#14142B] hover:text-[#F2545B] text-left cursor-pointer"
                          >
                            {sub.subjectName}
                          </button>
                          {sub.subjectCode && (
                            <span className="block text-[10.5px] text-[#8E93A6]">{sub.subjectCode}</span>
                          )}
                        </td>
                        <td className="p-3 text-[#4B5563] font-medium">{sub.assignedTeacher}</td>
                        <td className="p-3 text-[11px] text-[#6B7280]">{sub.componentsSummary}</td>
                        <td className="p-3 text-center font-bold tabular-nums">{sub.maxMarks}</td>
                        <td className="p-3 text-center tabular-nums">{sub.totalStudents}</td>
                        <td className="p-3 text-center font-bold text-[#16A34A] tabular-nums">
                          {sub.enteredCount}
                        </td>
                        <td className="p-3 text-center font-bold text-[#F2545B] tabular-nums">
                          {sub.pendingCount}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-[#ECEEF4] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#F2545B] rounded-full"
                                style={{ width: `${sub.completionPercent}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-bold tabular-nums w-9 text-right">
                              {sub.completionPercent}%
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <Badge variant={statusBadgeVariant(sub.status)} size="xs">
                            {sub.status}
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                setSelectedSubjectId(sub.subjectId);
                                setView('analytics');
                              }}
                              leftIcon={<Eye className="w-3 h-3" />}
                            >
                              Analytics
                            </Button>
                            <Button
                              size="xs"
                              variant="primary"
                              onClick={() => {
                                setSelectedSubjectId(sub.subjectId);
                                setView('entry');
                              }}
                              leftIcon={<Edit3 className="w-3 h-3" />}
                            >
                              {sub.canEdit ? 'Edit Marks' : 'View Marks'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </motion.div>
      )}

      {/* ================================================================= */}
      {/* VIEW B2: ALL STUDENTS × ALL SUBJECTS MARKS BROADSHEET             */}
      {/* ================================================================= */}
      {view === 'matrix' && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
          {loadingView ? (
            <TableSkeleton rows={6} columns={8} />
          ) : !matrixData ? (
            <Card className="p-10 text-center text-sm text-[#6B7280]">
              Select Class, Section, and Examination above to view all students&apos; marks across every subject.
            </Card>
          ) : (
            <Card className="overflow-hidden print-container">
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-[#14142B]">
                    All Subjects Marks Sheet — {matrixData.className} (Section {matrixData.sectionName})
                  </CardTitle>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Exam: <strong className="text-[#14142B]">{matrixData.examName}</strong> ·{' '}
                    {matrixData.totalStudents} students · {(matrixData.subjects || []).length} subjects (Click any subject header to edit marks or any student to open their full report)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={matrixSearch}
                      onChange={(e) => setMatrixSearch(e.target.value)}
                      placeholder="Filter student..."
                      className="pl-8 pr-3 py-1.5 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl text-xs w-48 focus:outline-none focus:border-[#F2545B]"
                    />
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const subs: any[] = matrixData.subjects || [];
                      const headers = [
                        'Roll No',
                        'Admission No',
                        'Student Name',
                        ...subs.map((s) => `${s.subjectName} (/${s.maxMarks})`),
                        'Grand Total',
                        'Overall %',
                        'Grade',
                        'Status',
                      ];
                      const csvRows = (matrixData.rows || []).map((r: any) => [
                        r.rollNumber,
                        r.admissionNumber,
                        `"${String(r.studentName).replace(/"/g, '""')}"`,
                        ...subs.map((s) => {
                          const cell = r.subjectMarks?.[s.subjectId];
                          if (!cell || cell.attendanceStatus === 'PENDING') return '';
                          if (cell.attendanceStatus !== 'PRESENT') return cell.grade;
                          return cell.totalMarks ?? '';
                        }),
                        r.enteredObtained !== null ? `${r.enteredObtained}/${r.enteredMax}` : '',
                        r.overallPercentage !== null ? `${r.overallPercentage}%` : '',
                        r.overallGrade || '',
                        r.resultStatus || '',
                      ]);
                      const csv = [headers.join(','), ...csvRows.map((row: any[]) => row.join(','))].join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `EdvoNest_MarksSheet_${matrixData.className}_Sec_${matrixData.sectionName}_${matrixData.examName}.csv`.replace(
                        /\s+/g,
                        '_'
                      );
                      a.click();
                      URL.revokeObjectURL(url);
                      showToast('Exported All-Subjects Marks Sheet CSV', 'success');
                    }}
                    leftIcon={<Download className="w-3.5 h-3.5 text-[#F2545B]" />}
                  >
                    Export CSV
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => window.print()}
                    leftIcon={<Printer className="w-3.5 h-3.5" />}
                  >
                    Print Sheet
                  </Button>
                </div>
              </CardHeader>

              {(matrixData.rows || []).length === 0 ? (
                <div className="p-12 text-center text-xs text-[#6B7280]">
                  No enrolled students found in {matrixData.className} – Section {matrixData.sectionName}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAFBFD] text-[#14142B] font-bold border-y border-[#ECEEF4]">
                      <tr>
                        <th className="p-3 w-16">Roll No</th>
                        <th className="p-3 w-32">Admission No</th>
                        <th className="p-3 min-w-[170px] border-r border-[#ECEEF4]">Student Name</th>
                        {(matrixData.subjects || []).map((sub: any) => (
                          <th key={sub.subjectId} className="p-3 min-w-[130px] text-center border-r border-[#ECEEF4]">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSubjectId(sub.subjectId);
                                setView('entry');
                              }}
                              className="hover:text-[#F2545B] cursor-pointer capitalize block mx-auto"
                              title="Click to open Marks Entry for this subject"
                            >
                              {sub.subjectName}
                            </button>
                            <span className="block text-[10.5px] font-semibold text-[#F2545B] mt-0.5">
                              Max {sub.maxMarks} ({sub.enteredCount}/{matrixData.totalStudents})
                            </span>
                          </th>
                        ))}
                        <th className="p-3 w-28 text-center">Grand Total</th>
                        <th className="p-3 w-20 text-center">Overall %</th>
                        <th className="p-3 w-20 text-center">Grade</th>
                        <th className="p-3 w-28 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF4]">
                      {(matrixData.rows || [])
                        .filter((r: any) => {
                          const q = matrixSearch.trim().toLowerCase();
                          return (
                            !q ||
                            r.studentName.toLowerCase().includes(q) ||
                            r.admissionNumber.toLowerCase().includes(q) ||
                            r.rollNumber.toLowerCase().includes(q)
                          );
                        })
                        .map((row: any) => (
                          <tr key={row.studentId} className="hover:bg-[#FAFBFD]">
                            <td className="p-3 font-bold text-[#14142B] tabular-nums">{row.rollNumber}</td>
                            <td className="p-3 font-mono text-[11px] text-[#6B7280]">{row.admissionNumber}</td>
                            <td className="p-3 border-r border-[#ECEEF4]">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentId(row.studentId);
                                  setView('student');
                                }}
                                className="font-bold text-[13px] text-[#14142B] hover:text-[#F2545B] text-left cursor-pointer"
                              >
                                {row.studentName}
                              </button>
                            </td>

                            {(matrixData.subjects || []).map((sub: any) => {
                              const cell = row.subjectMarks?.[sub.subjectId];
                              if (!cell || cell.attendanceStatus === 'PENDING') {
                                return (
                                  <td
                                    key={sub.subjectId}
                                    className="p-3 text-center border-r border-[#ECEEF4] text-[#9CA3AF]"
                                  >
                                    <span className="text-[11px]">—</span>
                                  </td>
                                );
                              }
                              const isSpecial = cell.attendanceStatus !== 'PRESENT';
                              return (
                                <td
                                  key={sub.subjectId}
                                  className="p-2.5 text-center border-r border-[#ECEEF4]"
                                >
                                  {isSpecial ? (
                                    <Badge
                                      variant={cell.attendanceStatus === 'ABSENT' ? 'danger' : 'amber'}
                                      size="xs"
                                    >
                                      {cell.grade}
                                    </Badge>
                                  ) : (
                                    <div className="space-y-0.5">
                                      <div className="flex items-center justify-center gap-1.5">
                                        <span className="font-bold text-[13px] text-[#14142B] tabular-nums">
                                          {cell.totalMarks}
                                        </span>
                                        <Badge
                                          variant={cell.isPassed === false ? 'danger' : 'success'}
                                          size="xs"
                                        >
                                          {cell.grade}
                                        </Badge>
                                      </div>
                                      {cell.componentSummary && (
                                        <span className="block text-[10px] text-[#6B7280] font-mono">
                                          {cell.componentSummary}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>
                              );
                            })}

                            <td className="p-3 text-center font-bold text-[#14142B] tabular-nums">
                              {row.enteredObtained !== null
                                ? `${row.enteredObtained}/${row.enteredMax}`
                                : '—'}
                            </td>
                            <td className="p-3 text-center font-bold text-[#F2545B] tabular-nums">
                              {row.overallPercentage !== null ? `${row.overallPercentage}%` : '—'}
                            </td>
                            <td className="p-3 text-center">
                              <Badge
                                variant={
                                  row.overallGrade === '-'
                                    ? 'slate'
                                    : row.failedCount > 0
                                    ? 'danger'
                                    : 'success'
                                }
                              >
                                {row.overallGrade}
                              </Badge>
                            </td>
                            <td className="p-3 text-center">
                              <Badge
                                variant={
                                  row.resultStatus === 'PASS'
                                    ? 'success'
                                    : row.resultStatus === 'IN_PROGRESS'
                                    ? 'amber'
                                    : row.resultStatus === 'PENDING'
                                    ? 'slate'
                                    : 'danger'
                                }
                                size="xs"
                              >
                                {row.resultStatus === 'IN_PROGRESS'
                                  ? `${row.enteredSubjectsCount}/${row.totalSubjectsCount} Subj`
                                  : row.resultStatus}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                    <tfoot className="bg-[#FAFBFD] border-t-2 border-[#E2E5EE] font-bold">
                      <tr>
                        <td colSpan={3} className="p-3 text-[#14142B] border-r border-[#ECEEF4]">
                          Class Subject Average
                        </td>
                        {(matrixData.subjects || []).map((sub: any) => (
                          <td
                            key={sub.subjectId}
                            className="p-3 text-center text-[#14142B] tabular-nums border-r border-[#ECEEF4]"
                          >
                            {sub.averageMarks !== null ? `${sub.averageMarks} / ${sub.maxMarks}` : '—'}
                          </td>
                        ))}
                        <td colSpan={4} className="p-3 text-center text-[11px] text-[#6B7280] font-semibold">
                          Synced live from Gradebook
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </Card>
          )}
        </motion.div>
      )}

      {/* ================================================================= */}
      {/* VIEW C: STUDENT-WISE COMPLETE MARKS VIEW (PHASE 4)                */}
      {/* ================================================================= */}
      {view === 'student' && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          {loadingView ? (
            <TableSkeleton rows={6} columns={7} />
          ) : !studentData || !studentData.selectedStudent ? (
            <Card className="p-10 text-center text-sm text-[#6B7280]">
              No enrolled students found in this section.
            </Card>
          ) : (
            <>
              <Card className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="font-bold text-[#14142B]">Select Student:</label>
                  <select
                    aria-label="Select Student for Complete Marks"
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold text-[#14142B] min-w-[240px]"
                  >
                    {(studentData.students || []).map((s: any) => (
                      <option key={s.id} value={s.id}>
                        Roll {s.rollNumber} · {s.name} ({s.admissionNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">
                    {studentData.className} – Section {studentData.sectionName}
                  </Badge>
                  <Badge
                    variant={
                      studentData.overall?.overallStatus === 'PASS'
                        ? 'success'
                        : studentData.overall?.overallStatus === 'PENDING_FINALIZATION'
                        ? 'amber'
                        : 'danger'
                    }
                  >
                    {studentData.overall?.overallStatus === 'PENDING_FINALIZATION'
                      ? `Pending Finalization (${studentData.overall.pendingSubjects} subject(s))`
                      : studentData.overall?.overallStatus}
                  </Badge>
                </div>
              </Card>

              {/* Overall Performance Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Overall Marks</span>
                  <span className="text-[20px] font-bold text-[#14142B] tabular-nums">
                    {studentData.overall?.overallResultReady
                      ? `${studentData.overall.overallObtained}/${studentData.overall.overallMax}`
                      : 'Pending'}
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Overall %</span>
                  <span className="text-[20px] font-bold text-[#F2545B] tabular-nums">
                    {studentData.overall?.overallPercentage !== null
                      ? `${studentData.overall.overallPercentage}%`
                      : '—'}
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Overall Grade</span>
                  <span className="text-[20px] font-bold text-[#14142B]">
                    {studentData.overall?.overallGrade || '—'}
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Total Subjects</span>
                  <span className="text-[20px] font-bold text-[#14142B] tabular-nums">
                    {studentData.overall?.totalSubjects ?? 0}
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Passed</span>
                  <span className="text-[20px] font-bold text-[#16A34A] tabular-nums">
                    {studentData.overall?.passedSubjects ?? 0}
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Failed</span>
                  <span className="text-[20px] font-bold text-[#DC2626] tabular-nums">
                    {studentData.overall?.failedSubjects ?? 0}
                  </span>
                </Card>
              </div>

              {!studentData.overall?.overallResultReady && (
                <div className="p-3.5 rounded-xl bg-[#FEF9C3]/60 border border-[#FDE047] text-xs text-[#854D0E] font-medium">
                  Overall marks, percentage, and final result status remain locked until all required subjects have finalized marks.
                </div>
              )}

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle className="text-[#14142B]">
                    {studentData.selectedStudent.name} — {studentData.examName} Subject Breakdown
                  </CardTitle>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAFBFD] text-[#14142B] font-bold border-y border-[#ECEEF4]">
                      <tr>
                        <th className="p-3">Subject</th>
                        <th className="p-3 text-center">Theory</th>
                        <th className="p-3 text-center">Practical</th>
                        <th className="p-3 text-center">Internal</th>
                        <th className="p-3 text-center">Total</th>
                        <th className="p-3 text-center">%</th>
                        <th className="p-3 text-center">Grade</th>
                        <th className="p-3 text-center">Workflow Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF4]">
                      {(studentData.subjects || []).map((row: any) => (
                        <tr key={row.subjectId} className="hover:bg-[#FAFBFD]">
                          <td className="p-3 font-bold text-[#14142B]">
                            {row.subjectName}
                            {row.attendanceStatus !== 'PRESENT' && row.attendanceStatus !== 'PENDING' && (
                              <Badge variant="amber" size="xs" className="ml-2">
                                {row.attendanceStatus}
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 text-center tabular-nums">
                            {row.theory.configured
                              ? row.theory.status !== 'PRESENT' && row.theory.status !== 'PENDING'
                                ? row.theory.status
                                : row.theory.value ?? '—'
                              : '—'}
                          </td>
                          <td className="p-3 text-center tabular-nums">
                            {row.practical.configured
                              ? row.practical.status !== 'PRESENT' && row.practical.status !== 'PENDING'
                                ? row.practical.status
                                : row.practical.value ?? '—'
                              : '—'}
                          </td>
                          <td className="p-3 text-center tabular-nums">
                            {row.internal.configured
                              ? row.internal.status !== 'PRESENT' && row.internal.status !== 'PENDING'
                                ? row.internal.status
                                : row.internal.value ?? '—'
                              : '—'}
                          </td>
                          <td className="p-3 text-center font-bold tabular-nums">
                            {row.totalMarks !== null ? `${row.totalMarks}/${row.maxMarks}` : '—'}
                          </td>
                          <td className="p-3 text-center tabular-nums">
                            {row.percentage !== null ? `${row.percentage}%` : '—'}
                          </td>
                          <td className="p-3 text-center">
                            <Badge
                              variant={
                                row.isPassed === false
                                  ? 'danger'
                                  : row.isPassed === true
                                  ? 'success'
                                  : 'slate'
                              }
                            >
                              {row.grade}
                            </Badge>
                          </td>
                          <td className="p-3 text-center">
                            <Badge variant={statusBadgeVariant(row.status)} size="xs">
                              {row.status}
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
        </motion.div>
      )}

      {/* ================================================================= */}
      {/* VIEW D: SUBJECT-WISE ANALYTICS (PHASE 9)                          */}
      {/* ================================================================= */}
      {view === 'analytics' && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          {loadingView ? (
            <TableSkeleton rows={5} columns={5} />
          ) : !analyticsData ? null : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Class Average</span>
                  <span className="text-[22px] font-bold text-[#14142B] tabular-nums">
                    {analyticsData.metrics.classAverage}
                  </span>
                  <span className="text-[11px] text-[#8E93A6] block">
                    {analyticsData.metrics.averagePercentage}% avg
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Highest Marks</span>
                  <span className="text-[22px] font-bold text-[#16A34A] tabular-nums">
                    {analyticsData.metrics.highestMarks}
                  </span>
                  <span className="text-[11px] text-[#8E93A6] block">out of {analyticsData.maxMarks}</span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Lowest Marks</span>
                  <span className="text-[22px] font-bold text-[#F2545B] tabular-nums">
                    {analyticsData.metrics.lowestMarks}
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Pass Percentage</span>
                  <span className="text-[22px] font-bold text-[#16A34A] tabular-nums">
                    {analyticsData.metrics.passPercentage}%
                  </span>
                  <span className="text-[11px] text-[#8E93A6] block">
                    {analyticsData.metrics.passCount} passed
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Failure / Absent</span>
                  <span className="text-[22px] font-bold text-[#DC2626] tabular-nums">
                    {analyticsData.metrics.failureCount}
                  </span>
                  <span className="text-[11px] text-[#8E93A6] block">
                    {analyticsData.metrics.absentCount} absent
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] font-semibold text-[#6B7280] block">Missing Marks</span>
                  <span className="text-[22px] font-bold text-[#D97706] tabular-nums">
                    {analyticsData.metrics.missingMarksCount}
                  </span>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Grade Distribution */}
                <Card className="p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#14142B]">
                    Grade Distribution — {analyticsData.subjectName}
                  </h4>
                  {(analyticsData.gradeDistribution || []).length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No scored marks available yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {analyticsData.gradeDistribution.map((g: any) => (
                        <div key={g.grade} className="flex items-center gap-3 text-xs">
                          <span className="w-12 font-bold text-[#14142B]">{g.grade}</span>
                          <div className="flex-1 h-3 bg-[#F0F2F7] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#F2545B] rounded-full"
                              style={{ width: `${Math.max(4, g.percent)}%` }}
                            />
                          </div>
                          <span className="w-20 text-right font-semibold text-[#4B5563] tabular-nums">
                            {g.count} ({g.percent}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Students Requiring Attention + Missing Marks Drill-Down */}
                <Card className="p-5 space-y-4">
                  <div>
                    <h4 className="text-sm font-bold text-[#14142B]">
                      Students Requiring Attention ({analyticsData.attentionStudents?.length || 0})
                    </h4>
                    <p className="text-xs text-[#6B7280]">Click any student to open their complete subject report.</p>
                  </div>
                  {(analyticsData.attentionStudents || []).length === 0 ? (
                    <p className="text-xs text-[#16A34A] font-medium">
                      All evaluated students scored above the attention threshold.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0F2F7] text-xs">
                      {analyticsData.attentionStudents.map((stu: any) => (
                        <div key={stu.studentId} className="py-2 flex items-center justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStudentId(stu.studentId);
                                setView('student');
                              }}
                              className="font-bold text-[#14142B] hover:text-[#F2545B] cursor-pointer"
                            >
                              {stu.name}
                            </button>
                            <span className="block text-[11px] text-[#8E93A6]">
                              Roll {stu.rollNumber} · {stu.admissionNumber}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-[#DC2626] tabular-nums">
                              {stu.totalMarks}/{stu.maxMarks} ({stu.percentage}%)
                            </span>
                            <Badge variant="danger" size="xs" className="ml-2">
                              {stu.grade}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {(analyticsData.missingStudents || []).length > 0 && (
                    <div className="pt-3 border-t border-[#F0F2F7] space-y-1.5">
                      <span className="text-xs font-bold text-[#D97706] block">
                        Students Missing Marks ({analyticsData.missingStudents.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {analyticsData.missingStudents.map((ms: any) => (
                          <span
                            key={ms.studentId}
                            className="px-2.5 py-1 rounded-full bg-[#FEF9C3] text-[#854D0E] text-[11px] font-semibold"
                          >
                            {ms.name} ({ms.admissionNumber})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* ================================================================= */}
      {/* VIEW E: ASSESSMENT CONFIGURATION (PHASE 5 — ADMIN ONLY)           */}
      {/* ================================================================= */}
      {view === 'config' && meta.permissions?.canConfigure && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#14142B]">
                  Assessment Structure &amp; Component Configuration
                </h4>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Configure dynamic components, maximum marks, passing criteria, rounding rules, and board grading scale (CBSE / ICSE / State Board) per subject.
                </p>
              </div>
              {!configLocked && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="xs" variant="outline" onClick={() => applyPreset('THEORY_ONLY')}>
                    Theory Only (100)
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => applyPreset('THEORY_INTERNAL')}>
                    Theory 80 + Internal 20
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => applyPreset('THEORY_PRACTICAL_INTERNAL')}
                  >
                    Theory 80 + Practical 10 + Internal 10
                  </Button>
                </div>
              )}
            </div>

            {configLocked && (
              <div className="p-3.5 rounded-xl bg-[#FFF0F1] border border-[#F2545B]/40 text-xs text-[#B91C1C] font-semibold flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  This assessment configuration is locked because marks have already been finalized/published. Reopen marks first to prevent silent alteration of finalized grades.
                </span>
              </div>
            )}

            <form onSubmit={handleSaveAssessmentConfig} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Minimum Passing Marks</label>
                  <input
                    type="number"
                    min={0}
                    disabled={configLocked}
                    value={configForm.passingMarks}
                    onChange={(e) => setConfigForm({ ...configForm, passingMarks: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Calculation Rule</label>
                  <select
                    disabled={configLocked}
                    value={configForm.calculationMethod}
                    onChange={(e) =>
                      setConfigForm({ ...configForm, calculationMethod: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold"
                  >
                    <option value="SUM">Direct Component Sum</option>
                    <option value="WEIGHTED">Weighted Percentage Aggregation</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Rounding Rule</label>
                  <select
                    disabled={configLocked}
                    value={configForm.roundingRule}
                    onChange={(e) => setConfigForm({ ...configForm, roundingRule: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold"
                  >
                    <option value="TWO_DECIMALS">Two Decimals (e.g. 84.50)</option>
                    <option value="NEAREST_INT">Nearest Integer (e.g. 85)</option>
                    <option value="NEAREST_HALF">Nearest 0.5</option>
                    <option value="CEIL">Round Up (Ceiling)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Board Grade Scale</label>
                  <select
                    disabled={configLocked}
                    value={configForm.gradingSchemeId}
                    onChange={(e) =>
                      setConfigForm({ ...configForm, gradingSchemeId: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#E2E5EE] rounded-xl font-semibold"
                  >
                    {(meta.gradingSchemes || []).map((gs: any) => (
                      <option key={gs.id} value={gs.id}>
                        {gs.name} ({gs.board})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Components Editor */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#14142B] text-sm">
                    Assessment Components (Total Max:{' '}
                    {configForm.components.reduce((s, c) => s + (Number(c.maximumMarks) || 0), 0)}{' '}
                    marks)
                  </span>
                  {!configLocked && (
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={() =>
                        setConfigForm((f) => ({
                          ...f,
                          components: [
                            ...f.components,
                            {
                              componentName: 'Project',
                              componentType: 'PROJECT',
                              maximumMarks: '10',
                              passingMarks: '',
                              weightage: '10',
                              isRequired: true,
                            },
                          ],
                        }))
                      }
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Add Component
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  {configForm.components.map((comp, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]"
                    >
                      <div className="col-span-3">
                        <label className="text-[10px] font-bold text-[#6B7280] block mb-0.5">Name</label>
                        <input
                          type="text"
                          required
                          disabled={configLocked}
                          value={comp.componentName}
                          onChange={(e) => {
                            const next = [...configForm.components];
                            next[idx] = { ...next[idx], componentName: e.target.value };
                            setConfigForm({ ...configForm, components: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8DCE6] bg-white"
                        />
                      </div>
                      <div className="col-span-3">
                        <label className="text-[10px] font-bold text-[#6B7280] block mb-0.5">Type</label>
                        <select
                          disabled={configLocked}
                          value={comp.componentType}
                          onChange={(e) => {
                            const next = [...configForm.components];
                            next[idx] = { ...next[idx], componentType: e.target.value };
                            setConfigForm({ ...configForm, components: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8DCE6] bg-white"
                        >
                          <option value="THEORY">Theory</option>
                          <option value="PRACTICAL">Practical</option>
                          <option value="INTERNAL">Internal Assessment</option>
                          <option value="PROJECT">Project</option>
                          <option value="ORAL">Oral / Viva</option>
                          <option value="CUSTOM">Custom</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-[#6B7280] block mb-0.5">Max Marks</label>
                        <input
                          type="number"
                          min={1}
                          required
                          disabled={configLocked}
                          value={comp.maximumMarks}
                          onChange={(e) => {
                            const next = [...configForm.components];
                            next[idx] = {
                              ...next[idx],
                              maximumMarks: e.target.value,
                              weightage: e.target.value,
                            };
                            setConfigForm({ ...configForm, components: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8DCE6] bg-white font-bold"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-[#6B7280] block mb-0.5">Weight %</label>
                        <input
                          type="number"
                          min={1}
                          disabled={configLocked}
                          value={comp.weightage}
                          onChange={(e) => {
                            const next = [...configForm.components];
                            next[idx] = { ...next[idx], weightage: e.target.value };
                            setConfigForm({ ...configForm, components: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8DCE6] bg-white"
                        />
                      </div>
                      <div className="col-span-2 flex items-end justify-end pt-4">
                        {!configLocked && configForm.components.length > 1 && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              setConfigForm((f) => ({
                                ...f,
                                components: f.components.filter((_, i) => i !== idx),
                              }))
                            }
                            leftIcon={<Trash2 className="w-3 h-3 text-[#F2545B]" />}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {!configLocked && (
                <div className="flex justify-end pt-3 border-t border-[#F0F2F7]">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={busyAction === 'SAVE_CONFIG'}
                    leftIcon={<Save className="w-3.5 h-3.5" />}
                  >
                    Save Assessment Configuration
                  </Button>
                </div>
              )}
            </form>
          </Card>
        </motion.div>
      )}
    </div>
  );
};
