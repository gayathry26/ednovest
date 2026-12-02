'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Users,
  CheckCircle2,
  Clock,
  FileCheck2,
  Send,
  ShieldCheck,
  BarChart3,
  LayoutTemplate,
  Search,
  Eye,
  Download,
  Printer,
  Archive,
  RefreshCw,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Lock,
  Loader2,
  Save,
  ArrowUpDown,
} from 'lucide-react';
import { showToast } from '@/components/ui/Toast';
import { ReportCardPreviewModal } from './ReportCardPreviewModal';
import {
  PrintableReportCardData,
  downloadBulkReportCardsZip,
  downloadIndividualReportCardPdf,
  printCombinedReportCardsPdf,
} from '@/lib/report-cards/exportReportCardPdf';

type MainTab = 'overview' | 'results' | 'generate' | 'approval' | 'templates' | 'analytics';

const STATUS_BADGE_MAP: Record<string, string> = {
  DRAFT: 'bg-[#F5F6FA] text-[#4B5563]',
  MARKS_VERIFIED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  TEACHER_APPROVED: 'bg-[#E0E7FF] text-[#4338CA]',
  PRINCIPAL_APPROVED: 'bg-[#FEF3C7] text-[#B45309]',
  PUBLISHED: 'bg-[#DCFCE7] text-[#15803D]',
  REJECTED: 'bg-[#FEE2E2] text-[#DC2626]',
  REVISION_REQUESTED: 'bg-[#FFEDD5] text-[#C2410C]',
  NOT_GENERATED: 'bg-[#F3F4F6] text-[#9CA3AF]',
};

export const ReportCardManagementClient: React.FC<{ userRole?: string }> = ({
  userRole = 'SCHOOL_ADMIN',
}) => {
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [meta, setMeta] = useState<any>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Filters
  const [academicYearId, setAcademicYearId] = useState('');
  const [board, setBoard] = useState('CBSE');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [examId, setExamId] = useState('');
  const [resultStatusFilter, setResultStatusFilter] = useState('ALL');

  // Results & Analytics data
  const [resultsData, setResultsData] = useState<any>(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Table search, sort, pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'roll' | 'name' | 'percentage'>('roll');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Bulk selection & actions
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [allowPartialDraft, setAllowPartialDraft] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastValidationReport, setLastValidationReport] = useState<any>(null);

  // Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDetail, setPreviewDetail] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Reason modal for Reject / Request Revision
  const [reasonModal, setReasonModal] = useState<{
    open: boolean;
    action: 'REJECT' | 'REQUEST_REVISION';
    reportCardIds: string[];
    reason: string;
  }>({ open: false, action: 'REJECT', reportCardIds: [], reason: '' });

  // Template editor state
  const [editingTemplate, setEditingTemplate] = useState<any>(null);

  const loadMeta = useCallback(async (yearParam?: string) => {
    setLoadingMeta(true);
    try {
      const qs = new URLSearchParams({ mode: 'meta' });
      if (yearParam) qs.set('academicYearId', yearParam);
      const res = await fetch(`/api/v1/report-cards?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load report card metadata');
      setMeta(data);

      const activeYear = yearParam || data.activeAcademicYearId || data.academicYears?.[0]?.id || '';
      if (!yearParam && activeYear) setAcademicYearId(activeYear);

      const clsList = data.classes || [];
      if (clsList.length > 0 && !classId) {
        // Prefer class with students/exams if available (e.g. LKG or first class)
        const defaultCls = clsList.find((c: any) => c.name === 'LKG') || clsList[0];
        setClassId(defaultCls.id);
        const defaultSec = defaultCls.sections?.find((s: any) => s.name === 'B') || defaultCls.sections?.[0];
        if (defaultSec) setSectionId(defaultSec.id);
      }

      if (data.exams?.length > 0 && !examId) {
        setExamId(data.exams[0].id);
      }
      if (data.templates?.length > 0) {
        setSelectedTemplateId((prev) => prev || data.templates[0].id);
        setEditingTemplate((prev: any) => prev || data.templates[0]);
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to load metadata', 'error');
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const currentClass = useMemo(
    () => (meta?.classes || []).find((c: any) => c.id === classId) || meta?.classes?.[0],
    [meta, classId]
  );

  const loadResults = useCallback(async () => {
    if (!academicYearId || !classId || !sectionId || !examId) {
      setResultsData(null);
      return;
    }
    setLoadingResults(true);
    try {
      const qs = new URLSearchParams({
        mode: 'results',
        academicYearId,
        classId,
        sectionId,
        examId,
        board,
        resultStatus: resultStatusFilter,
      });
      const res = await fetch(`/api/v1/report-cards?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load student results');
      setResultsData(data);
      setSelectedStudentIds([]);
      setPage(1);
    } catch (e: any) {
      showToast(e.message || 'Failed to load results', 'error');
    } finally {
      setLoadingResults(false);
    }
  }, [academicYearId, classId, sectionId, examId, board, resultStatusFilter]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const loadAnalytics = useCallback(async () => {
    if (!academicYearId || !classId || !sectionId || !examId) return;
    setLoadingAnalytics(true);
    try {
      const qs = new URLSearchParams({
        mode: 'analytics',
        academicYearId,
        classId,
        sectionId,
        examId,
        board,
      });
      const res = await fetch(`/api/v1/report-cards?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setAnalyticsData(data.analytics);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [academicYearId, classId, sectionId, examId, board]);

  useEffect(() => {
    if (activeTab === 'analytics') loadAnalytics();
  }, [activeTab, loadAnalytics]);

  // Open Student Printable Report Card Preview
  const openStudentPreview = async (stu: any) => {
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewDetail(null);
    try {
      const qs = new URLSearchParams({ mode: 'detail' });
      if (stu.reportCard?.id) {
        qs.set('reportCardId', stu.reportCard.id);
      } else {
        qs.set('academicYearId', academicYearId);
        qs.set('examId', examId);
        qs.set('classId', classId);
        qs.set('sectionId', sectionId);
        qs.set('studentId', stu.studentId);
      }
      const res = await fetch(`/api/v1/report-cards?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load preview');
      setPreviewDetail(data.reportCard);
    } catch (e: any) {
      showToast(e.message, 'error');
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Fetch Printable Detail helper for PDF / ZIP / Print
  const fetchPrintableForStudents = async (studentRows: any[]): Promise<PrintableReportCardData[]> => {
    const out: PrintableReportCardData[] = [];
    for (const stu of studentRows) {
      const qs = new URLSearchParams({ mode: 'detail' });
      if (stu.reportCard?.id) {
        qs.set('reportCardId', stu.reportCard.id);
      } else {
        qs.set('academicYearId', academicYearId);
        qs.set('examId', examId);
        qs.set('classId', classId);
        qs.set('sectionId', sectionId);
        qs.set('studentId', stu.studentId);
      }
      const res = await fetch(`/api/v1/report-cards?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.reportCard) out.push(data.reportCard);
    }
    return out;
  };

  // Generate individual or bulk report cards
  const handleGenerate = async (studentIds?: string[]) => {
    setBusyAction('generate');
    setLastValidationReport(null);
    try {
      const res = await fetch('/api/v1/report-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'GENERATE',
          academicYearId,
          examId,
          classId,
          sectionId,
          board,
          templateId: selectedTemplateId || undefined,
          studentIds,
          allowPartialMarks: allowPartialDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');
      setLastValidationReport(data);

      if (data.generatedCount > 0) {
        showToast(
          `Generated ${data.generatedCount} report card(s)${
            data.incompleteCount > 0 ? ` (${data.incompleteCount} incomplete skipped)` : ''
          }.`,
          'success'
        );
      } else {
        showToast(data.message || 'No eligible report cards generated — review validation issues below.', 'warning');
      }
      await loadResults();
      await loadMeta(academicYearId);
    } catch (e: any) {
      showToast(e.message || 'Generation error', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  // Workflow Transition
  const handleWorkflow = async (
    reportCardIds: string[],
    workflowAction: 'VERIFY_MARKS' | 'TEACHER_APPROVE' | 'PRINCIPAL_APPROVE' | 'REJECT' | 'PUBLISH' | 'REQUEST_REVISION',
    comments?: string
  ) => {
    if (reportCardIds.length === 0) {
      showToast('Select at least one generated report card first.', 'warning');
      return;
    }
    setBusyAction(workflowAction);
    try {
      const res = await fetch('/api/v1/report-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'WORKFLOW',
          reportCardIds,
          workflowAction,
          comments,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Workflow update failed');
      showToast(`${workflowAction.replace(/_/g, ' ')} completed for ${data.updatedCount} report card(s).`, 'success');
      setReasonModal({ open: false, action: 'REJECT', reportCardIds: [], reason: '' });
      await loadResults();
    } catch (e: any) {
      showToast(e.message || 'Workflow failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  // Bulk PDF / ZIP / Print
  const handleBulkExport = async (mode: 'zip' | 'print' | 'individual', targetRows: any[]) => {
    if (targetRows.length === 0) {
      showToast('Select at least one student first.', 'warning');
      return;
    }
    setBusyAction(mode);
    try {
      const items = await fetchPrintableForStudents(targetRows);
      if (items.length === 0) throw new Error('No printable report card records found.');

      if (mode === 'individual') {
        for (const item of items) {
          await downloadIndividualReportCardPdf(item);
        }
        showToast(`Downloaded ${items.length} individual PDF(s).`, 'success');
      } else if (mode === 'zip') {
        const label = `${resultsData?.classInfo?.name || 'Class'}_${resultsData?.sectionInfo?.name || 'Sec'}_${resultsData?.exam?.name || 'Exam'}`;
        await downloadBulkReportCardsZip(items, label);
        showToast(`Bulk ZIP downloaded (${items.length} PDFs).`, 'success');
      } else {
        await printCombinedReportCardsPdf(items);
      }
    } catch (e: any) {
      showToast(e.message || 'Export failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTemplate = async () => {
    if (!editingTemplate) return;
    setBusyAction('template');
    try {
      const res = await fetch('/api/v1/report-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_TEMPLATE',
          ...editingTemplate,
          coScholasticCategories: editingTemplate.coScholasticCategories,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save template');
      showToast(`Template "${data.template.name}" saved.`, 'success');
      await loadMeta(academicYearId);
      await loadResults();
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  // Filtered, sorted, paginated students
  const processedStudents = useMemo(() => {
    const raw: any[] = resultsData?.students || [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? raw.filter(
          (s) =>
            s.studentName.toLowerCase().includes(q) ||
            s.admissionNumber.toLowerCase().includes(q) ||
            String(s.rollNumber).toLowerCase().includes(q)
        )
      : raw;

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.studentName.localeCompare(b.studentName);
      else if (sortBy === 'percentage') cmp = a.percentage - b.percentage;
      else cmp = String(a.rollNumber).localeCompare(String(b.rollNumber), undefined, { numeric: true });
      return sortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [resultsData, searchQuery, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(processedStudents.length / pageSize));
  const pagedStudents = processedStudents.slice((page - 1) * pageSize, page * pageSize);

  const summary = resultsData?.summary || {
    totalEnrolledStudents: 0,
    marksEntryCompleted: 0,
    resultsPending: 0,
    reportCardsGenerated: 0,
    awaitingPrincipalApproval: 0,
    publishedReportCards: 0,
  };

  const caps = meta?.capabilities || {
    canGenerate: true,
    canVerify: true,
    canPrincipalApprove: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(userRole),
    canPublish: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(userRole),
    canManageTemplates: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(userRole),
  };

  const toggleSelectAll = () => {
    if (selectedStudentIds.length === processedStudents.length) setSelectedStudentIds([]);
    else setSelectedStudentIds(processedStudents.map((s) => s.studentId));
  };

  const toggleSort = (col: 'roll' | 'name' | 'percentage') => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(col !== 'percentage');
    }
  };

  if (loadingMeta && !meta) {
    return (
      <div className="bg-white rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm text-[#6B7280]">
        <Loader2 className="w-5 h-5 animate-spin text-[#F2545B]" />
        Loading Report Card Management System...
      </div>
    );
  }

  return (
    <div data-testid="report-card-management-system" className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-[24px] p-6 border border-[#ECEEF4] shadow-[0_6px_24px_rgba(20,20,43,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF0F1] text-[#F2545B]">
              <Award className="w-3.5 h-3.5" />
              Official Academic Assessment &amp; Report Cards
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F5F6FA] text-[#6B7280]">
              {board.replace('_', ' ')} Board
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">
            Report Card Management System
          </h1>
          <p className="text-sm text-[#6B7280]">
            Real-time marks aggregation, board-compliant grading, bulk PDF/ZIP generation, principal approval, and parent publication.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadResults()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-xs font-semibold text-[#14142B] cursor-pointer self-start lg:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingResults ? 'animate-spin text-[#F2545B]' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Phase 1: Top 6 Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {[
          { label: 'Total Enrolled Students', value: summary.totalEnrolledStudents, icon: Users, color: 'text-[#14142B] bg-[#F5F6FA]' },
          { label: 'Marks Entry Completed', value: summary.marksEntryCompleted, icon: CheckCircle2, color: 'text-[#15803D] bg-[#DCFCE7]' },
          { label: 'Results Pending', value: summary.resultsPending, icon: Clock, color: 'text-[#B45309] bg-[#FEF3C7]' },
          { label: 'Report Cards Generated', value: summary.reportCardsGenerated, icon: FileCheck2, color: 'text-[#1D4ED8] bg-[#DBEAFE]' },
          { label: 'Awaiting Principal Approval', value: summary.awaitingPrincipalApproval, icon: ShieldCheck, color: 'text-[#C2410C] bg-[#FFEDD5]' },
          { label: 'Published Report Cards', value: summary.publishedReportCards, icon: Send, color: 'text-[#F2545B] bg-[#FFF0F1]' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white rounded-2xl p-4 border border-[#ECEEF4] shadow-2xs space-y-2">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${kpi.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-2xl font-extrabold text-[#14142B] leading-none">{kpi.value}</p>
              <p className="text-[11px] font-semibold text-[#6B7280] leading-tight">{kpi.label}</p>
            </div>
          );
        })}
      </div>

      {/* Phase 1: Unified Hierarchical Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-[#ECEEF4] shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[10.5px] font-bold uppercase text-[#6B7280] mb-1">Academic Year</label>
          <select
            value={academicYearId}
            onChange={(e) => {
              setAcademicYearId(e.target.value);
              loadMeta(e.target.value);
            }}
            className="w-full h-10 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
          >
            {(meta?.academicYears || []).map((y: any) => (
              <option key={y.id} value={y.id}>
                {y.name}
                {y.isCurrent ? ' (Current)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold uppercase text-[#6B7280] mb-1">Board</label>
          <select
            value={board}
            onChange={(e) => setBoard(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
          >
            <option value="CBSE">CBSE</option>
            <option value="ICSE">ICSE</option>
            <option value="STATE_BOARD">State Board</option>
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold uppercase text-[#6B7280] mb-1">Class</label>
          <select
            value={classId}
            onChange={(e) => {
              const cid = e.target.value;
              setClassId(cid);
              const cls = (meta?.classes || []).find((c: any) => c.id === cid);
              setSectionId(cls?.sections?.[0]?.id || '');
            }}
            className="w-full h-10 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
          >
            {(meta?.classes || []).map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold uppercase text-[#6B7280] mb-1">Section</label>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
          >
            {(currentClass?.sections || []).map((s: any) => (
              <option key={s.id} value={s.id}>
                Section {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold uppercase text-[#6B7280] mb-1">Examination / Term</label>
          <select
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
          >
            {(meta?.exams || []).length === 0 ? (
              <option value="">No examinations</option>
            ) : (
              (meta?.exams || []).map((ex: any) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.term})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold uppercase text-[#6B7280] mb-1">Result Status</label>
          <select
            value={resultStatusFilter}
            onChange={(e) => setResultStatusFilter(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-semibold text-[#14142B]"
          >
            <option value="ALL">All Statuses</option>
            <option value="PASS">Pass</option>
            <option value="FAIL">Fail</option>
            <option value="COMPARTMENT">Compartment</option>
            <option value="INCOMPLETE">Incomplete Marks</option>
            <option value="DRAFT">Draft</option>
            <option value="MARKS_VERIFIED">Marks Verified</option>
            <option value="TEACHER_APPROVED">Teacher Approved</option>
            <option value="PRINCIPAL_APPROVED">Principal Approved</option>
            <option value="PUBLISHED">Published</option>
            <option value="NOT_GENERATED">Not Generated</option>
          </select>
        </div>
      </div>

      {/* Phase 1: 6 Main Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'overview', label: '1. Report Card Overview', icon: Award },
          { id: 'results', label: '2. Student Results', icon: Users },
          { id: 'generate', label: '3. Generate Report Cards', icon: FileCheck2 },
          { id: 'approval', label: '4. Approval & Publishing', icon: ShieldCheck },
          { id: 'templates', label: '5. Report Card Templates', icon: LayoutTemplate },
          { id: 'analytics', label: '6. Result Analytics', icon: BarChart3 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as MainTab)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* TAB 1: REPORT CARD OVERVIEW                                  */}
      {/* ============================================================ */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-[#ECEEF4] space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#14142B]">
                  Approval &amp; Publishing Pipeline
                </h2>
                <p className="text-xs text-[#6B7280]">
                  {resultsData?.classInfo?.name} – Section {resultsData?.sectionInfo?.name} •{' '}
                  {resultsData?.exam?.name} ({board.replace('_', ' ')})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('generate')}
                className="px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold cursor-pointer"
              >
                Go to Generation →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
              {[
                { stage: '1. Draft', count: (resultsData?.students || []).filter((s: any) => s.reportCard?.status === 'DRAFT').length },
                { stage: '2. Marks Verified', count: (resultsData?.students || []).filter((s: any) => s.reportCard?.status === 'MARKS_VERIFIED').length },
                { stage: '3. Teacher Approved', count: (resultsData?.students || []).filter((s: any) => s.reportCard?.status === 'TEACHER_APPROVED').length },
                { stage: '4. Principal Approved', count: (resultsData?.students || []).filter((s: any) => s.reportCard?.status === 'PRINCIPAL_APPROVED').length },
                { stage: '5. Published', count: summary.publishedReportCards },
              ].map((st) => (
                <div key={st.stage} className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4]">
                  <p className="text-2xl font-extrabold text-[#14142B]">{st.count}</p>
                  <p className="text-[11px] font-semibold text-[#6B7280] mt-1">{st.stage}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                Recent Generation Batches
              </h3>
              {!meta?.recentBatches?.length ? (
                <p className="text-xs text-[#94A3B8] py-4 bg-[#FAFBFD] rounded-xl text-center">
                  No generation batches run yet for this academic year.
                </p>
              ) : (
                <div className="divide-y divide-[#F0F2F7] border border-[#ECEEF4] rounded-xl overflow-hidden text-xs">
                  {meta.recentBatches.slice(0, 6).map((b: any) => (
                    <div key={b.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#14142B]">
                          {b.class?.name} – Section {b.section?.name}
                        </span>
                        <span className="text-[#6B7280]"> • {b.exam?.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] font-bold">
                          {b.generatedCount}/{b.totalStudents} Generated
                        </span>
                        <span className="text-[11px] text-[#94A3B8]">
                          {new Date(b.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-[#ECEEF4] space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#14142B]">Active Board Grading Scheme</h3>
              <p className="text-xs text-[#6B7280]">
                {resultsData?.gradingScheme?.name || 'Configured from Database'} (Pass:{' '}
                {resultsData?.gradingScheme?.passPercent ?? 33}%)
              </p>
            </div>
            <div className="space-y-1.5 text-xs">
              {(resultsData?.gradingScheme?.bands || []).map((band: any) => (
                <div
                  key={band.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAFBFD] border border-[#F0F2F7]"
                >
                  <span className="font-bold text-[#F2545B]">{band.gradeLabel}</span>
                  <span className="text-[#6B7280]">
                    {band.minPercent}% – {band.maxPercent}%
                  </span>
                  <span className="text-[11px] font-semibold text-[#14142B]">{band.descriptor}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: STUDENT RESULTS (Phase 2 & 3)                         */}
      {/* ============================================================ */}
      {activeTab === 'results' && (
        <div className="bg-white rounded-2xl border border-[#ECEEF4] shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-[#ECEEF4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search roll no, admission no, or student name..."
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F5F6FA] text-xs text-[#14142B] outline-none focus:ring-2 focus:ring-[#F2545B]"
              />
            </div>
            <p className="text-xs text-[#6B7280] font-semibold">
              Showing {pagedStudents.length} of {processedStudents.length} enrolled students
            </p>
          </div>

          {loadingResults ? (
            <div className="p-12 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
              Calculating results from Marks Entry...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F9FAFC] border-b border-[#ECEEF4] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                  <tr>
                    <th className="py-3.5 px-4 cursor-pointer" onClick={() => toggleSort('roll')}>
                      Roll No <ArrowUpDown className="w-3 h-3 inline ml-0.5" />
                    </th>
                    <th className="py-3.5 px-4">Admission No</th>
                    <th className="py-3.5 px-4 cursor-pointer" onClick={() => toggleSort('name')}>
                      Student Name <ArrowUpDown className="w-3 h-3 inline ml-0.5" />
                    </th>
                    <th className="py-3.5 px-3 text-center">Subjects</th>
                    <th className="py-3.5 px-3 text-center">Marks Entry</th>
                    <th className="py-3.5 px-3 text-center">Total Marks</th>
                    <th className="py-3.5 px-3 text-center cursor-pointer" onClick={() => toggleSort('percentage')}>
                      Percentage <ArrowUpDown className="w-3 h-3 inline ml-0.5" />
                    </th>
                    <th className="py-3.5 px-3 text-center">Grade</th>
                    <th className="py-3.5 px-3 text-center">Result</th>
                    <th className="py-3.5 px-3 text-center">Report Card</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF4]">
                  {pagedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-[#94A3B8]">
                        No enrolled students found for the selected Class, Section, and Academic Year.
                      </td>
                    </tr>
                  ) : (
                    pagedStudents.map((stu: any) => {
                      const rcStatus = stu.reportCard?.status || 'NOT_GENERATED';
                      return (
                        <tr key={stu.studentId} className="hover:bg-[#FAFBFD] transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#14142B]">{stu.rollNumber}</td>
                          <td className="py-3 px-4 font-mono text-[#6B7280]">{stu.admissionNumber}</td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => openStudentPreview(stu)}
                              className="font-bold text-[#14142B] hover:text-[#F2545B] text-left cursor-pointer"
                            >
                              {stu.studentName}
                            </button>
                            {stu.classRank && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-[#FFF0F1] text-[#F2545B] text-[10px] font-bold">
                                Rank #{stu.classRank}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold">
                            {stu.enteredSubjects}/{stu.totalSubjects}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                stu.marksEntryStatus === 'COMPLETED'
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : stu.marksEntryStatus === 'PARTIAL'
                                  ? 'bg-[#FEF3C7] text-[#B45309]'
                                  : 'bg-[#F3F4F6] text-[#6B7280]'
                              }`}
                            >
                              {stu.marksEntryStatus}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-[#14142B]">
                            {stu.totalObtainedMarks} / {stu.totalMaxMarks}
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold text-[#F2545B]">
                            {stu.percentage}%
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-[#14142B]">
                            {stu.overallGrade}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                stu.resultStatus === 'PASS'
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : stu.resultStatus === 'FAIL'
                                  ? 'bg-[#FEE2E2] text-[#DC2626]'
                                  : 'bg-[#FEF3C7] text-[#B45309]'
                              }`}
                            >
                              {stu.resultStatus}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                STATUS_BADGE_MAP[rcStatus] || 'bg-[#F5F6FA] text-[#6B7280]'
                              }`}
                            >
                              {rcStatus.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openStudentPreview(stu)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFF0F1] hover:bg-[#F2545B] text-[#F2545B] hover:text-white font-semibold transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View Result
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[#ECEEF4] flex items-center justify-between text-xs">
              <span className="text-[#6B7280]">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1 rounded-full bg-[#F5F6FA] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded-full bg-[#F5F6FA] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: GENERATE REPORT CARDS (Phase 5)                       */}
      {/* ============================================================ */}
      {activeTab === 'generate' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#6B7280] mb-1">Report Card Template</label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] font-semibold text-[#14142B]"
                >
                  {(meta?.templates || []).map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.board})
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex items-center gap-2 mt-4 px-3 py-2 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] font-semibold text-[#14142B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPartialDraft}
                  onChange={(e) => setAllowPartialDraft(e.target.checked)}
                  className="accent-[#F2545B]"
                />
                Allow partial-subject draft generation
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {caps.canGenerate && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleGenerate()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'generate' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
                  Generate All Students
                </button>
              )}

              <button
                type="button"
                disabled={busyAction !== null || selectedStudentIds.length === 0}
                onClick={() =>
                  handleBulkExport(
                    'individual',
                    processedStudents.filter((s) => selectedStudentIds.includes(s.studentId))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#14142B] hover:bg-[#232346] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                Download Selected ({selectedStudentIds.length})
              </button>

              <button
                type="button"
                disabled={busyAction !== null || processedStudents.length === 0}
                onClick={() =>
                  handleBulkExport(
                    'zip',
                    selectedStudentIds.length > 0
                      ? processedStudents.filter((s) => selectedStudentIds.includes(s.studentId))
                      : processedStudents.filter((s) => s.reportCard || s.enteredSubjects > 0)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {busyAction === 'zip' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5 text-[#F2545B]" />}
                Bulk Download ZIP
              </button>

              <button
                type="button"
                disabled={busyAction !== null || processedStudents.length === 0}
                onClick={() =>
                  handleBulkExport(
                    'print',
                    selectedStudentIds.length > 0
                      ? processedStudents.filter((s) => selectedStudentIds.includes(s.studentId))
                      : processedStudents.filter((s) => s.reportCard || s.enteredSubjects > 0)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Printer className="w-3.5 h-3.5 text-[#F2545B]" />
                Print Report Cards
              </button>
            </div>
          </div>

          {lastValidationReport && (lastValidationReport.skippedIncomplete?.length > 0 || lastValidationReport.skippedLocked?.length > 0) && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#B45309]">
                <AlertTriangle className="w-4 h-4" />
                Pre-Generation Validation Notice
              </div>
              {lastValidationReport.skippedIncomplete?.map((inc: any) => (
                <p key={inc.studentId} className="text-[#92400E]">
                  <strong>{inc.studentName}</strong> ({inc.admissionNumber}): {inc.issues.join(', ')}
                </p>
              ))}
              {lastValidationReport.skippedLocked?.map((lk: any) => (
                <p key={lk.studentId} className="text-[#92400E]">
                  <strong>{lk.studentName}</strong>: {lk.reason}
                </p>
              ))}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#ECEEF4] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F9FAFC] border-b border-[#ECEEF4] text-[11px] font-bold uppercase text-[#6B7280]">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={processedStudents.length > 0 && selectedStudentIds.length === processedStudents.length}
                        onChange={toggleSelectAll}
                        className="accent-[#F2545B]"
                      />
                    </th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-3 text-center">Validation Readiness</th>
                    <th className="py-3 px-3 text-center">Score / %</th>
                    <th className="py-3 px-3 text-center">Status / Ver.</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF4]">
                  {processedStudents.map((stu: any) => {
                    const checked = selectedStudentIds.includes(stu.studentId);
                    const isPublished = stu.reportCard?.status === 'PUBLISHED';
                    return (
                      <tr key={stu.studentId} className="hover:bg-[#FAFBFD]">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedStudentIds((prev) =>
                                checked ? prev.filter((id) => id !== stu.studentId) : [...prev, stu.studentId]
                              )
                            }
                            className="accent-[#F2545B]"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-[#14142B]">{stu.studentName}</p>
                          <p className="text-[11px] text-[#6B7280] font-mono">
                            Roll {stu.rollNumber} • {stu.admissionNumber}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {stu.isReadyForGeneration ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> Ready ({stu.enteredSubjects}/{stu.totalSubjects})
                            </span>
                          ) : (
                            <div className="text-left inline-block max-w-xs">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] font-bold">
                                <AlertTriangle className="w-3 h-3" /> Incomplete
                              </span>
                              <p className="text-[10.5px] text-[#92400E] mt-0.5">
                                {stu.validationIssues.slice(0, 2).join('; ')}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-[#14142B]">
                          {stu.totalObtainedMarks}/{stu.totalMaxMarks} ({stu.percentage}%)
                        </td>
                        <td className="py-3 px-3 text-center">
                          {stu.reportCard ? (
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-bold text-[10.5px] ${
                                STATUS_BADGE_MAP[stu.reportCard.status]
                              }`}
                            >
                              v{stu.reportCard.version} • {stu.reportCard.status.replace(/_/g, ' ')}
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">Not Generated</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openStudentPreview(stu)}
                              className="px-2.5 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] font-semibold cursor-pointer"
                            >
                              Preview
                            </button>
                            {caps.canGenerate && !isPublished && (
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => handleGenerate([stu.studentId])}
                                className="px-2.5 py-1 rounded-full bg-[#FFF0F1] hover:bg-[#F2545B] text-[#F2545B] hover:text-white font-semibold cursor-pointer"
                              >
                                {stu.reportCard ? 'Regenerate' : 'Generate'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleBulkExport('individual', [stu])}
                              className="px-2.5 py-1 rounded-full bg-[#14142B] hover:bg-[#232346] text-white font-semibold cursor-pointer"
                            >
                              PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: APPROVAL & PUBLISHING (Phase 6)                       */}
      {/* ============================================================ */}
      {activeTab === 'approval' && (
        <div className="space-y-4">
          {(() => {
            const generatedStudents = processedStudents.filter((s) => s.reportCard);
            const selectedCardIds = generatedStudents
              .filter((s) => selectedStudentIds.includes(s.studentId))
              .map((s) => s.reportCard.id);
            const allCardIds = generatedStudents.map((s) => s.reportCard.id);
            const targetIds = selectedCardIds.length > 0 ? selectedCardIds : allCardIds;

            return (
              <>
                <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <p className="font-bold text-[#14142B] text-sm">
                      Workflow: Draft → Marks Verified → Teacher Approval → Principal Approval → Published
                    </p>
                    <p className="text-[#6B7280] mt-0.5">
                      {generatedStudents.length} generated report card(s) •{' '}
                      {selectedCardIds.length > 0 ? `${selectedCardIds.length} selected` : 'Bulk actions apply to eligible cards'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {caps.canVerify && (
                      <>
                        <button
                          type="button"
                          disabled={busyAction !== null || targetIds.length === 0}
                          onClick={() =>
                            handleWorkflow(
                              generatedStudents
                                .filter((s) => targetIds.includes(s.reportCard.id) && s.reportCard.status !== 'PUBLISHED')
                                .map((s) => s.reportCard.id),
                              'VERIFY_MARKS',
                              'Marks verified by faculty'
                            )
                          }
                          className="px-3.5 py-2 rounded-full bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[#1D4ED8] text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          1. Verify Marks
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null || targetIds.length === 0}
                          onClick={() =>
                            handleWorkflow(
                              generatedStudents
                                .filter((s) => targetIds.includes(s.reportCard.id) && s.reportCard.status !== 'PUBLISHED')
                                .map((s) => s.reportCard.id),
                              'TEACHER_APPROVE',
                              'Approved by class advisor / teacher'
                            )
                          }
                          className="px-3.5 py-2 rounded-full bg-[#E0E7FF] hover:bg-[#C7D2FE] text-[#4338CA] text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          2. Teacher Approve
                        </button>
                      </>
                    )}

                    {caps.canPrincipalApprove && (
                      <button
                        type="button"
                        disabled={busyAction !== null || targetIds.length === 0}
                        onClick={() =>
                          handleWorkflow(
                            generatedStudents
                              .filter((s) => targetIds.includes(s.reportCard.id) && s.reportCard.status !== 'PUBLISHED')
                              .map((s) => s.reportCard.id),
                            'PRINCIPAL_APPROVE',
                            'Approved by Principal'
                          )
                        }
                        className="px-3.5 py-2 rounded-full bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#B45309] text-xs font-bold cursor-pointer disabled:opacity-40"
                      >
                        3. Principal Approve
                      </button>
                    )}

                    {caps.canPublish && (
                      <button
                        type="button"
                        disabled={busyAction !== null || targetIds.length === 0}
                        onClick={() =>
                          handleWorkflow(
                            generatedStudents
                              .filter(
                                (s) =>
                                  targetIds.includes(s.reportCard.id) &&
                                  ['PRINCIPAL_APPROVED', 'TEACHER_APPROVED', 'MARKS_VERIFIED'].includes(s.reportCard.status)
                              )
                              .map((s) => s.reportCard.id),
                            'PUBLISH',
                            'Officially published to Parent Portal'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" />
                        4. Publish to Parents
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#ECEEF4] overflow-hidden">
                  {generatedStudents.length === 0 ? (
                    <div className="p-10 text-center text-xs text-[#6B7280] space-y-2">
                      <FileCheck2 className="w-8 h-8 text-[#A0A4B0] mx-auto" />
                      <p className="font-bold text-[#14142B]">No Report Cards Generated Yet</p>
                      <p>Switch to Tab 3 (Generate Report Cards) to generate student report cards first.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F9FAFC] border-b border-[#ECEEF4] text-[11px] font-bold uppercase text-[#6B7280]">
                          <tr>
                            <th className="py-3 px-4 w-10">
                              <input
                                type="checkbox"
                                checked={selectedCardIds.length === generatedStudents.length}
                                onChange={toggleSelectAll}
                                className="accent-[#F2545B]"
                              />
                            </th>
                            <th className="py-3 px-4">Student</th>
                            <th className="py-3 px-3 text-center">Result</th>
                            <th className="py-3 px-3 text-center">Workflow Status</th>
                            <th className="py-3 px-3 text-center">Audit / Revisions</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEEF4]">
                          {generatedStudents.map((stu: any) => {
                            const rc = stu.reportCard;
                            const isPub = rc.status === 'PUBLISHED';
                            return (
                              <tr key={rc.id} className="hover:bg-[#FAFBFD]">
                                <td className="py-3 px-4">
                                  <input
                                    type="checkbox"
                                    checked={selectedStudentIds.includes(stu.studentId)}
                                    onChange={() =>
                                      setSelectedStudentIds((prev) =>
                                        prev.includes(stu.studentId)
                                          ? prev.filter((id) => id !== stu.studentId)
                                          : [...prev, stu.studentId]
                                      )
                                    }
                                    className="accent-[#F2545B]"
                                  />
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-bold text-[#14142B]">{stu.studentName}</p>
                                  <p className="text-[11px] text-[#6B7280] font-mono">
                                    v{rc.version} • {stu.admissionNumber}
                                  </p>
                                </td>
                                <td className="py-3 px-3 text-center font-bold">
                                  {stu.percentage}% ({stu.overallGrade})
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10.5px] ${
                                      STATUS_BADGE_MAP[rc.status]
                                    }`}
                                  >
                                    {isPub && <Lock className="w-3 h-3" />}
                                    {rc.status.replace(/_/g, ' ')}
                                  </span>
                                  {rc.rejectionReason && (
                                    <p className="text-[10.5px] text-[#DC2626] mt-0.5 max-w-[200px] mx-auto truncate">
                                      {rc.rejectionReason}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-center text-[#6B7280]">
                                  {rc.approvalsCount} logs • {rc.revisionsCount} rev
                                  {isPub ? ` • ${rc.downloadCount} dl` : ''}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openStudentPreview(stu)}
                                      className="px-2.5 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] font-semibold cursor-pointer"
                                    >
                                      Inspect
                                    </button>
                                    {caps.canPrincipalApprove && !isPub && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReasonModal({
                                            open: true,
                                            action: 'REJECT',
                                            reportCardIds: [rc.id],
                                            reason: '',
                                          })
                                        }
                                        className="px-2.5 py-1 rounded-full bg-[#FEE2E2] hover:bg-[#FECACA] text-[#DC2626] font-semibold cursor-pointer"
                                      >
                                        <XCircle className="w-3 h-3 inline mr-0.5" />
                                        Reject
                                      </button>
                                    )}
                                    {caps.canPublish && isPub && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReasonModal({
                                            open: true,
                                            action: 'REQUEST_REVISION',
                                            reportCardIds: [rc.id],
                                            reason: '',
                                          })
                                        }
                                        className="px-2.5 py-1 rounded-full bg-[#FFEDD5] hover:bg-[#FED7AA] text-[#C2410C] font-semibold cursor-pointer"
                                      >
                                        <RotateCcw className="w-3 h-3 inline mr-0.5" />
                                        Revision
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 5: REPORT CARD TEMPLATES (Phase 4)                       */}
      {/* ============================================================ */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white rounded-2xl p-5 border border-[#ECEEF4] space-y-2.5">
            <h3 className="text-sm font-bold text-[#14142B]">Board Templates (CBSE / ICSE / State)</h3>
            {(meta?.templates || []).map((t: any) => {
              const selected = editingTemplate?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditingTemplate({ ...t })}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#FFF0F1] border-[#F2545B]/50'
                      : 'bg-[#FAFBFD] border-[#F0F2F7] hover:border-[#D1D5DB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#14142B]">{t.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-[#F2545B]">
                      {t.board}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-1 truncate">{t.headerTitle}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-[#ECEEF4] space-y-5 text-xs">
            {editingTemplate ? (
              <>
                <div className="flex items-center justify-between border-b border-[#ECEEF4] pb-3">
                  <div>
                    <h3 className="text-base font-bold text-[#14142B]">{editingTemplate.name}</h3>
                    <p className="text-[#6B7280]">Configure printable layout toggles and co-scholastic categories.</p>
                  </div>
                  {caps.canManageTemplates && (
                    <button
                      type="button"
                      disabled={busyAction === 'template'}
                      onClick={handleSaveTemplate}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white font-semibold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Template
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-[#14142B] mb-1">Template Name</label>
                    <input
                      value={editingTemplate.name || ''}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#14142B] mb-1">Report Card Header Title</label>
                    <input
                      value={editingTemplate.headerTitle || ''}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, headerTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    ['showLogo', 'School Logo'],
                    ['showStudentPhoto', 'Student Photo'],
                    ['showClassRank', 'Class Rank'],
                    ['showAttendance', 'Attendance'],
                    ['showCoScholastic', 'Co-Scholastic'],
                    ['showComponentBreakdown', 'Component Marks'],
                    ['showTeacherRemarks', 'Teacher Remarks'],
                    ['showSchoolSeal', 'Official Seal'],
                  ].map(([key, lbl]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] font-semibold text-[#14142B] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editingTemplate[key])}
                        onChange={(e) => setEditingTemplate({ ...editingTemplate, [key]: e.target.checked })}
                        className="accent-[#F2545B]"
                      />
                      {lbl}
                    </label>
                  ))}
                </div>

                <div>
                  <label className="block font-bold text-[#14142B] mb-1">
                    Configurable Co-Scholastic Categories (comma-separated)
                  </label>
                  <input
                    value={(editingTemplate.coScholasticCategories || []).join(', ')}
                    onChange={(e) =>
                      setEditingTemplate({
                        ...editingTemplate,
                        coScholasticCategories: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Official Footer Note</label>
                  <textarea
                    rows={2}
                    value={editingTemplate.footerNote || ''}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, footerNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4]"
                  />
                </div>
              </>
            ) : (
              <p className="text-[#6B7280]">Select a board template on the left.</p>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 6: RESULT ANALYTICS (Phase 7)                            */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (
        <div className="space-y-5">
          {loadingAnalytics || !analyticsData ? (
            <div className="bg-white rounded-2xl p-12 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-4 h-4 animate-spin text-[#F2545B]" />
              Computing examination analytics...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4]">
                  <p className="text-xs font-semibold text-[#6B7280]">Class Average</p>
                  <p className="text-2xl font-extrabold text-[#F2545B] mt-1">{analyticsData.classAverage}%</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4]">
                  <p className="text-xs font-semibold text-[#6B7280]">Pass Percentage</p>
                  <p className="text-2xl font-extrabold text-[#15803D] mt-1">{analyticsData.passPercentage}%</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4]">
                  <p className="text-xs font-semibold text-[#6B7280]">Fail Percentage</p>
                  <p className="text-2xl font-extrabold text-[#DC2626] mt-1">{analyticsData.failPercentage}%</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4]">
                  <p className="text-xs font-semibold text-[#6B7280]">Highest Score</p>
                  <p className="text-xl font-extrabold text-[#14142B] mt-1">
                    {analyticsData.highestMarks ? `${analyticsData.highestMarks.percentage}%` : '-'}
                  </p>
                  <p className="text-[11px] text-[#6B7280] truncate">{analyticsData.highestMarks?.studentName || ''}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-[#ECEEF4]">
                  <p className="text-xs font-semibold text-[#6B7280]">Lowest Score</p>
                  <p className="text-xl font-extrabold text-[#14142B] mt-1">
                    {analyticsData.lowestMarks ? `${analyticsData.lowestMarks.percentage}%` : '-'}
                  </p>
                  <p className="text-[11px] text-[#6B7280] truncate">{analyticsData.lowestMarks?.studentName || ''}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] space-y-3 text-xs">
                  <h3 className="text-sm font-bold text-[#14142B]">Subject-Wise Performance</h3>
                  {!analyticsData.subjectAverages?.length ? (
                    <p className="text-[#94A3B8]">No evaluated marks yet.</p>
                  ) : (
                    analyticsData.subjectAverages.map((sub: any) => {
                      const pct = sub.maxMarks > 0 ? Math.round((sub.averageMarks / sub.maxMarks) * 100) : 0;
                      return (
                        <div key={sub.subjectId} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="font-bold text-[#14142B]">{sub.subjectName}</span>
                            <span className="text-[#6B7280]">
                              Avg {sub.averageMarks}/{sub.maxMarks} • High {sub.highestMarks} • Low {sub.lowestMarks} • Pass {sub.passPercent}%
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-[#F5F6FA] overflow-hidden">
                            <div className="h-full bg-[#F2545B] rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] space-y-3 text-xs">
                  <h3 className="text-sm font-bold text-[#14142B]">Grade Distribution &amp; Term Comparison</h3>
                  <div className="flex flex-wrap gap-2">
                    {(analyticsData.gradeDistribution || []).map((g: any) => (
                      <div key={g.grade} className="px-3 py-2 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-center min-w-[74px]">
                        <p className="text-sm font-extrabold text-[#F2545B]">{g.grade}</p>
                        <p className="text-[11px] font-semibold text-[#14142B]">{g.count} ({g.percent}%)</p>
                      </div>
                    ))}
                  </div>
                  {analyticsData.termComparison?.length > 0 && (
                    <div className="pt-3 border-t border-[#ECEEF4] space-y-2">
                      <p className="font-bold text-[#6B7280] uppercase text-[10.5px]">Across Terms Comparison</p>
                      {analyticsData.termComparison.map((t: any) => (
                        <div key={t.examId} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAFBFD]">
                          <span className="font-semibold text-[#14142B]">
                            {t.examName} ({t.term})
                          </span>
                          <span className="font-bold text-[#F2545B]">
                            {t.averagePercent}% ({t.studentsEvaluated} students)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-[#ECEEF4] space-y-3 text-xs">
                <h3 className="text-sm font-bold text-[#14142B]">
                  Students Requiring Academic Improvement ({analyticsData.studentsRequiringImprovement?.length || 0})
                </h3>
                {!analyticsData.studentsRequiringImprovement?.length ? (
                  <p className="text-[#15803D] font-semibold">All evaluated students are currently performing above 50% with passing marks.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {analyticsData.studentsRequiringImprovement.map((s: any) => (
                      <div key={s.studentId} className="p-3.5 rounded-xl bg-[#FFF0F1] border border-[#FFE0E3] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#14142B]">{s.studentName}</span>
                          <span className="font-extrabold text-[#DC2626]">{s.percentage}% ({s.overallGrade})</span>
                        </div>
                        <p className="text-[11px] text-[#6B7280]">
                          Focus Areas: {s.weakSubjects.join(', ') || 'General revision'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Printable Preview + Remarks + Audit Modal */}
      <ReportCardPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        detail={previewDetail}
        loading={previewLoading}
        canEditRemarks={caps.canVerify}
        onRemarksSaved={async () => {
          await loadResults();
          if (previewDetail?.id) {
            const res = await fetch(`/api/v1/report-cards?mode=detail&reportCardId=${previewDetail.id}`, { cache: 'no-store' });
            const d = await res.json();
            if (res.ok) setPreviewDetail(d.reportCard);
          }
        }}
      />

      {/* Reject / Revision Reason Modal (Zero native prompt/confirm) */}
      {reasonModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14142B]/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#ECEEF4]">
            <h3 className="text-base font-bold text-[#14142B]">
              {reasonModal.action === 'REJECT'
                ? 'Reject Report Card'
                : 'Request Authorized Post-Publication Revision'}
            </h3>
            <p className="text-xs text-[#6B7280]">
              {reasonModal.action === 'REJECT'
                ? 'Provide clear feedback explaining what needs to be corrected before resubmission.'
                : 'This temporarily revokes parent visibility, unlocks the report card for approved corrections, and preserves the previous snapshot in revision history.'}
            </p>
            <textarea
              rows={3}
              value={reasonModal.reason}
              onChange={(e) => setReasonModal({ ...reasonModal, reason: e.target.value })}
              placeholder="Enter mandatory audit reason..."
              className="w-full p-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs focus:outline-none focus:border-[#F2545B]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonModal({ open: false, action: 'REJECT', reportCardIds: [], reason: '' })}
                className="px-4 py-2 rounded-full bg-[#F5F6FA] text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!reasonModal.reason.trim() || busyAction !== null}
                onClick={() => handleWorkflow(reasonModal.reportCardIds, reasonModal.action, reasonModal.reason)}
                className="px-5 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
