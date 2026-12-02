'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Printer,
  Save,
  Lock,
  History,
  CheckCircle2,
  Award,
  FileText,
  Edit3,
  Loader2,
} from 'lucide-react';
import { showToast } from '@/components/ui/Toast';
import {
  PrintableReportCardData,
  downloadIndividualReportCardPdf,
  printCombinedReportCardsPdf,
} from '@/lib/report-cards/exportReportCardPdf';

interface ReportCardPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  detail: any | null;
  loading?: boolean;
  canEditRemarks?: boolean;
  onRemarksSaved?: () => void;
}

export const ReportCardPreviewModal: React.FC<ReportCardPreviewModalProps> = ({
  isOpen,
  onClose,
  detail,
  loading = false,
  canEditRemarks = false,
  onRemarksSaved,
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'remarks' | 'history'>('preview');
  const [savingRemarks, setSavingRemarks] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [classTeacherRemark, setClassTeacherRemark] = useState('');
  const [strengthsAchievements, setStrengthsAchievements] = useState('');
  const [improvementSuggestions, setImprovementSuggestions] = useState('');
  const [principalRemark, setPrincipalRemark] = useState('');
  const [coScholastic, setCoScholastic] = useState<Array<{ category: string; grade: string; remarks?: string }>>([]);

  useEffect(() => {
    if (detail) {
      setClassTeacherRemark(detail.remarks?.classTeacherRemark || '');
      setStrengthsAchievements(detail.remarks?.strengthsAchievements || '');
      setImprovementSuggestions(detail.remarks?.improvementSuggestions || '');
      setPrincipalRemark(detail.remarks?.principalRemark || '');
      setCoScholastic(Array.isArray(detail.coScholastic) ? detail.coScholastic : []);
      setViewMode('preview');
    }
  }, [detail]);

  if (!isOpen) return null;

  const isLocked = Boolean(detail?.isLocked && detail?.status === 'PUBLISHED');

  const handleDownloadPdf = async () => {
    if (!detail) return;
    setDownloading(true);
    try {
      await downloadIndividualReportCardPdf(detail as PrintableReportCardData);
      if (detail.id && detail.status === 'PUBLISHED') {
        fetch('/api/v1/report-cards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'RECORD_DOWNLOAD', reportCardId: detail.id }),
        }).catch(() => {});
      }
      showToast('Report card PDF downloaded.', 'success');
    } catch {
      showToast('Failed to generate PDF.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = async () => {
    if (!detail) return;
    await printCombinedReportCardsPdf([detail as PrintableReportCardData]);
  };

  const handleSaveRemarks = async () => {
    if (!detail?.id) {
      showToast('Generate the report card first to save persistent remarks.', 'warning');
      return;
    }
    setSavingRemarks(true);
    try {
      const res = await fetch('/api/v1/report-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_REMARKS',
          reportCardId: detail.id,
          classTeacherRemark,
          strengthsAchievements,
          improvementSuggestions,
          principalRemark,
          coScholastic,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save remarks');
      showToast('Remarks & Co-Scholastic assessment saved.', 'success');
      if (onRemarksSaved) onRemarksSaved();
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    } finally {
      setSavingRemarks(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#14142B]/55 backdrop-blur-xs">
      <div className="bg-white rounded-[24px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-[#ECEEF4]">
        {/* Modal Toolbar */}
        <div className="px-5 py-3.5 border-b border-[#ECEEF4] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD]">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#F2545B]" />
            <div>
              <h3 className="text-sm font-bold text-[#14142B]">
                {detail ? `${detail.student?.name} — ${detail.exam?.name}` : 'Report Card Preview'}
              </h3>
              {detail && (
                <div className="flex items-center gap-2 text-[11px] text-[#6B7280]">
                  <span>{detail.board}</span>
                  <span>•</span>
                  <span>v{detail.version || 1}</span>
                  <span>•</span>
                  <span className="font-bold text-[#F2545B]">{detail.status}</span>
                  {isLocked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] font-bold">
                      <Lock className="w-3 h-3" /> Read-Only
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {detail && (
              <>
                <div className="inline-flex rounded-full bg-white border border-[#ECEEF4] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${
                      viewMode === 'preview' ? 'bg-[#F2545B] text-white' : 'text-[#6B7280]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 inline mr-1" />
                    Report Card
                  </button>
                  {canEditRemarks && detail.id && (
                    <button
                      type="button"
                      onClick={() => setViewMode('remarks')}
                      className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${
                        viewMode === 'remarks' ? 'bg-[#F2545B] text-white' : 'text-[#6B7280]'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5 inline mr-1" />
                      Remarks &amp; Co-Scholastic
                    </button>
                  )}
                  {detail.id && (
                    <button
                      type="button"
                      onClick={() => setViewMode('history')}
                      className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${
                        viewMode === 'history' ? 'bg-[#F2545B] text-white' : 'text-[#6B7280]'
                      }`}
                    >
                      <History className="w-3.5 h-3.5 inline mr-1" />
                      Audit &amp; Revisions
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-xs font-semibold text-[#14142B] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download PDF
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-[#ECEEF4] text-[#6B7280] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 bg-[#F5F6FA]">
          {loading || !detail ? (
            <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#6B7280]">
              <Loader2 className="w-5 h-5 animate-spin text-[#F2545B]" />
              Loading official report card...
            </div>
          ) : viewMode === 'preview' ? (
            <div
              data-testid="printable-report-card-preview"
              className="max-w-4xl mx-auto bg-white rounded-2xl border border-[#ECEEF4] shadow-sm p-6 sm:p-8 space-y-6"
            >
              {/* 1. School Header */}
              <div
                className={`rounded-2xl p-5 text-white text-center space-y-1 ${
                  detail.board === 'ICSE'
                    ? 'bg-[#1E3A8A]'
                    : detail.board === 'STATE_BOARD'
                    ? 'bg-[#14142B]'
                    : 'bg-[#F2545B]'
                }`}
              >
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight uppercase">
                  {detail.school.name}
                </h2>
                <p className="text-xs text-white/90">
                  {[detail.school.address, detail.school.phone, detail.school.email].filter(Boolean).join(' • ')}
                </p>
                <p className="text-sm font-bold pt-1 tracking-wide">
                  {detail.template?.headerTitle || `ACADEMIC PROGRESS REPORT CARD (${detail.board})`}
                </p>
                <p className="text-[11px] text-white/90">
                  Academic Year: {detail.academicYear} | Affiliation: {detail.school.affiliationNo} |{' '}
                  {detail.exam.name} ({detail.exam.term})
                </p>
              </div>

              {/* 2. Student Information */}
              <div className="bg-[#FAFBFD] border border-[#ECEEF4] rounded-2xl p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                <div className="w-16 h-16 rounded-2xl bg-[#FFF0F1] border border-[#F2545B]/30 text-[#F2545B] flex items-center justify-center font-extrabold text-xl shrink-0">
                  {detail.student.name
                    .split(' ')
                    .map((p: string) => p[0] || '')
                    .join('')
                    .toUpperCase()
                    .slice(0, 2)}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 flex-1 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#94A3B8] block">Student Name</span>
                    <span className="font-bold text-[#14142B] text-sm">{detail.student.name}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#94A3B8] block">Class &amp; Section</span>
                    <span className="font-bold text-[#14142B]">
                      {detail.student.className} – Section {detail.student.sectionName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#94A3B8] block">Admission No.</span>
                    <span className="font-mono font-bold text-[#14142B]">{detail.student.admissionNumber}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#94A3B8] block">Parent / Guardian</span>
                    <span className="font-semibold text-[#14142B]">{detail.student.parentName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#94A3B8] block">Date of Birth</span>
                    <span className="font-semibold text-[#14142B]">{detail.student.dob}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#94A3B8] block">Roll Number</span>
                    <span className="font-mono font-bold text-[#14142B]">{detail.student.rollNumber}</span>
                  </div>
                </div>
              </div>

              {/* 3. Academic Performance */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#14142B]">
                  Academic Performance
                </h4>
                <div className="overflow-x-auto border border-[#ECEEF4] rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#14142B] text-white uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Subject</th>
                        <th className="py-3 px-4">Assessment Breakdown</th>
                        <th className="py-3 px-3 text-center">Max Marks</th>
                        <th className="py-3 px-3 text-center">Obtained</th>
                        <th className="py-3 px-3 text-center">Grade</th>
                        <th className="py-3 px-3 text-center">Status</th>
                        <th className="py-3 px-4">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF4]">
                      {detail.subjects.map((sub: any) => (
                        <tr key={sub.subjectId} className="hover:bg-[#FAFBFD]">
                          <td className="py-2.5 px-4 font-bold text-[#14142B]">
                            {sub.subjectName}
                            <span className="block text-[10px] font-mono text-[#94A3B8]">{sub.subjectCode}</span>
                          </td>
                          <td className="py-2.5 px-4 text-[11px] text-[#6B7280]">
                            {sub.components?.length > 0
                              ? sub.components
                                  .map((c: any) => `${c.componentName}: ${c.obtainedMarks ?? '-'}/${c.maxMarks}`)
                                  .join(' • ')
                              : 'Standard Evaluation'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">{sub.maxMarks}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-[#14142B]">
                            {sub.obtainedMarks !== null ? sub.obtainedMarks : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B] font-bold">
                              {sub.grade}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10.5px] ${
                                sub.obtainedMarks === null
                                  ? 'bg-[#F5F6FA] text-[#94A3B8]'
                                  : sub.isPassed
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : 'bg-[#FEE2E2] text-[#DC2626]'
                              }`}
                            >
                              {sub.obtainedMarks === null ? 'Pending' : sub.isPassed ? 'Pass' : 'Fail'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-[#6B7280]">{sub.remarks || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. Overall Performance */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] text-center">
                  <p className="text-[10px] font-bold uppercase text-[#6B7280]">Total Marks</p>
                  <p className="text-base font-extrabold text-[#14142B] mt-1">
                    {detail.overall.totalObtainedMarks} / {detail.overall.totalMaxMarks}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] text-center">
                  <p className="text-[10px] font-bold uppercase text-[#6B7280]">Percentage</p>
                  <p className="text-base font-extrabold text-[#F2545B] mt-1">{detail.overall.percentage}%</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] text-center">
                  <p className="text-[10px] font-bold uppercase text-[#6B7280]">Overall Grade</p>
                  <p className="text-base font-extrabold text-[#14142B] mt-1">{detail.overall.overallGrade}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FFF0F1] border border-[#F2545B]/30 text-center">
                  <p className="text-[10px] font-bold uppercase text-[#F2545B]">Result Status</p>
                  <p className="text-base font-extrabold text-[#F2545B] mt-1">{detail.overall.resultStatus}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] text-center">
                  <p className="text-[10px] font-bold uppercase text-[#6B7280]">Class Rank</p>
                  <p className="text-base font-extrabold text-[#14142B] mt-1">
                    {detail.overall.classRank ? `#${detail.overall.classRank}` : 'N/A'}
                  </p>
                </div>
              </div>

              {/* 5 & 6. Attendance + Co-Scholastic */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#ECEEF4] p-4 space-y-2.5 text-xs">
                  <h4 className="font-extrabold uppercase tracking-wider text-[#14142B]">Attendance Summary</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-[#FAFBFD]">
                      <span className="text-[#6B7280] block text-[11px]">Working Days</span>
                      <span className="font-bold text-sm text-[#14142B]">{detail.attendance.workingDays}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAFBFD]">
                      <span className="text-[#6B7280] block text-[11px]">Days Present</span>
                      <span className="font-bold text-sm text-[#15803D]">{detail.attendance.daysPresent}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAFBFD]">
                      <span className="text-[#6B7280] block text-[11px]">Days Absent</span>
                      <span className="font-bold text-sm text-[#DC2626]">{detail.attendance.daysAbsent}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FFF0F1]">
                      <span className="text-[#F2545B] block text-[11px]">Attendance %</span>
                      <span className="font-bold text-sm text-[#F2545B]">{detail.attendance.attendancePercent}%</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#ECEEF4] p-4 space-y-2.5 text-xs">
                  <h4 className="font-extrabold uppercase tracking-wider text-[#14142B]">Co-Scholastic Assessment</h4>
                  <div className="grid grid-cols-2 gap-2">
                    {(detail.coScholastic || []).map((c: any) => (
                      <div
                        key={c.category}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAFBFD] border border-[#F0F2F7]"
                      >
                        <span className="text-[#4B5563] font-medium truncate">{c.category}</span>
                        <span className="font-extrabold text-[#F2545B] ml-2">{c.grade}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7. Teacher Remarks */}
              <div className="rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] p-4 space-y-2 text-xs">
                <h4 className="font-extrabold uppercase tracking-wider text-[#14142B]">Teacher Remarks &amp; Observations</h4>
                <p className="text-[#374151]">
                  <strong>Class Teacher Remarks:</strong>{' '}
                  {detail.remarks?.classTeacherRemark || 'Good progress demonstrated during the assessment period.'}
                </p>
                {detail.remarks?.strengthsAchievements && (
                  <p className="text-[#374151]">
                    <strong>Strengths &amp; Achievements:</strong> {detail.remarks.strengthsAchievements}
                  </p>
                )}
                {detail.remarks?.improvementSuggestions && (
                  <p className="text-[#374151]">
                    <strong>Academic Improvement Suggestions:</strong> {detail.remarks.improvementSuggestions}
                  </p>
                )}
              </div>

              {/* 8. Approval Signatures & Seal */}
              <div className="pt-6 border-t border-[#ECEEF4] grid grid-cols-3 gap-4 items-end text-center text-xs">
                <div className="space-y-1">
                  <div className="border-b border-[#9CA3AF] w-40 mx-auto h-8" />
                  <p className="font-bold text-[#14142B]">Class Teacher Signature</p>
                  <p className="text-[11px] text-[#6B7280]">{detail.signatures?.classTeacherName}</p>
                </div>
                <div className="space-y-1.5">
                  <div className="w-16 h-16 rounded-full border-2 border-dashed border-[#F2545B] mx-auto flex flex-col items-center justify-center text-[9px] font-extrabold text-[#F2545B]">
                    <span>OFFICIAL</span>
                    <span>SEAL</span>
                  </div>
                  <p className="text-[11px] text-[#6B7280]">Date of Issue: {detail.issueDate}</p>
                </div>
                <div className="space-y-1">
                  <div className="border-b border-[#9CA3AF] w-40 mx-auto h-8" />
                  <p className="font-bold text-[#14142B]">Principal Signature</p>
                  <p className="text-[11px] text-[#6B7280]">
                    {detail.status === 'PUBLISHED' ? 'Approved & Published' : `Status: ${detail.status}`}
                  </p>
                </div>
              </div>
            </div>
          ) : viewMode === 'remarks' ? (
            <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#ECEEF4] p-6 space-y-5 text-xs">
              {isLocked && (
                <div className="p-3.5 rounded-xl bg-[#FFF0F1] border border-[#FFE0E3] text-[#E0434A] font-semibold flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  This report card is Published &amp; Locked. Request an authorized revision under the Approval &amp; Publishing tab to modify remarks.
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#14142B]">Co-Scholastic Ratings</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {coScholastic.map((item, idx) => (
                    <div key={item.category} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                      <span className="font-semibold text-[#14142B]">{item.category}</span>
                      <select
                        disabled={isLocked}
                        value={item.grade}
                        onChange={(e) => {
                          const next = [...coScholastic];
                          next[idx] = { ...next[idx], grade: e.target.value };
                          setCoScholastic(next);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#ECEEF4] font-bold text-[#F2545B]"
                      >
                        {['A+', 'A', 'B+', 'B', 'C', 'D'].map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Class Teacher Remarks</label>
                  <textarea
                    disabled={isLocked}
                    rows={2}
                    value={classTeacherRemark}
                    onChange={(e) => setClassTeacherRemark(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] focus:outline-none focus:border-[#F2545B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Strengths &amp; Achievements</label>
                  <textarea
                    disabled={isLocked}
                    rows={2}
                    value={strengthsAchievements}
                    onChange={(e) => setStrengthsAchievements(e.target.value)}
                    placeholder="Academic strengths, leadership, competitions..."
                    className="w-full p-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] focus:outline-none focus:border-[#F2545B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Academic Improvement Suggestions</label>
                  <textarea
                    disabled={isLocked}
                    rows={2}
                    value={improvementSuggestions}
                    onChange={(e) => setImprovementSuggestions(e.target.value)}
                    placeholder="Recommended study plan or focus subjects..."
                    className="w-full p-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] focus:outline-none focus:border-[#F2545B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#14142B] mb-1">Principal Remark (Optional)</label>
                  <input
                    disabled={isLocked}
                    type="text"
                    value={principalRemark}
                    onChange={(e) => setPrincipalRemark(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] focus:outline-none focus:border-[#F2545B]"
                  />
                </div>
              </div>

              {!isLocked && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingRemarks}
                    onClick={handleSaveRemarks}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingRemarks ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save Remarks &amp; Co-Scholastic
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-4 text-xs">
              <div className="bg-white rounded-2xl border border-[#ECEEF4] p-5 space-y-3">
                <h4 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#F2545B]" />
                  Approval History ({detail.approvals?.length || 0})
                </h4>
                {!detail.approvals?.length ? (
                  <p className="text-[#94A3B8]">No approval transitions recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.approvals.map((a: any) => (
                      <div key={a.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#F0F2F7] flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="font-bold text-[#F2545B]">{a.action}</span>
                          <span className="text-[#6B7280]"> ({a.fromStatus} → {a.toStatus})</span>
                          <p className="text-[#14142B] font-semibold mt-0.5">
                            {a.actedByName} <span className="text-[#94A3B8] font-normal">({a.actedByRole})</span>
                          </p>
                          {a.comments && <p className="text-[#6B7280] mt-0.5">{a.comments}</p>}
                        </div>
                        <span className="text-[11px] text-[#94A3B8]">{new Date(a.actedAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#ECEEF4] p-5 space-y-3">
                <h4 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#F2545B]" />
                  Revision History ({detail.revisionHistory?.length || 0})
                </h4>
                {!detail.revisionHistory?.length ? (
                  <p className="text-[#94A3B8]">No revisions recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.revisionHistory.map((rev: any) => (
                      <div key={rev.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#F0F2F7] flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B] font-bold text-[10px]">
                            v{rev.version} • {rev.changeType}
                          </span>
                          <p className="text-[#14142B] font-semibold mt-1">{rev.reason || 'Snapshot saved'}</p>
                          <p className="text-[11px] text-[#6B7280]">By {rev.changedByName}</p>
                        </div>
                        <span className="text-[11px] text-[#94A3B8]">{new Date(rev.changedAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
