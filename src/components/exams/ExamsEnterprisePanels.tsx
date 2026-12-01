'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Lock,
  Unlock,
  Printer,
  Award,
  ShieldCheck,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { FORM_STYLES } from '@/lib/designSystem';

export const ExamsEnterprisePanels: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [reopenModalExam, setReopenModalExam] = useState<any | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadWorkflow = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/exams/workflow', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) {
        setData(json);
        if (!selectedExamId && json.exams?.[0]?.id) {
          setSelectedExamId(json.exams[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    loadWorkflow();
  }, [loadWorkflow]);

  const runAction = async (action: string, payload: Record<string, any>) => {
    setBusy(true);
    try {
      const res = await fetch('/api/v1/exams/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Action failed');
      showToast(`Examination updated: ${action.replace(/_/g, ' ')}`, 'success');
      setReopenModalExam(null);
      setReopenReason('');
      await loadWorkflow();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openPrintableReportCard = async (examId: string, studentId: string) => {
    try {
      const res = await fetch(
        `/api/v1/exams/report-card?examId=${encodeURIComponent(examId)}&studentId=${encodeURIComponent(studentId)}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load report card');
      const rc = json.reportCard;

      const win = window.open('', '_blank', 'width=900,height=780');
      if (!win) return;

      const subjectRows = (rc.subjects || [])
        .map(
          (s: any) => `
          <tr>
            <td style="padding:8px;border:1px solid #E2E8F0;font-weight:600;">${s.subjectName}</td>
            <td style="padding:8px;border:1px solid #E2E8F0;text-align:center;">${s.maxMarks}</td>
            <td style="padding:8px;border:1px solid #E2E8F0;text-align:center;">${s.passMarks}</td>
            <td style="padding:8px;border:1px solid #E2E8F0;text-align:center;">${s.isAbsent ? 'AB' : s.theoryMarks}</td>
            <td style="padding:8px;border:1px solid #E2E8F0;text-align:center;">${s.isAbsent ? '—' : s.practicalMarks}</td>
            <td style="padding:8px;border:1px solid #E2E8F0;text-align:center;font-weight:700;">${s.isAbsent ? 'AB' : s.totalObtained}</td>
            <td style="padding:8px;border:1px solid #E2E8F0;text-align:center;font-weight:700;color:${s.passed ? '#15803D' : '#DC2626'};">${s.grade}</td>
          </tr>`
        )
        .join('');

      const cceRows = (rc.coScholastic || [])
        .map(
          (c: any) => `
          <tr>
            <td style="padding:6px 8px;border:1px solid #E2E8F0;">${c.areaName}</td>
            <td style="padding:6px 8px;border:1px solid #E2E8F0;text-align:center;font-weight:700;">${c.grade}</td>
            <td style="padding:6px 8px;border:1px solid #E2E8F0;">${c.teacherRemarks || 'Good participation'}</td>
          </tr>`
        )
        .join('');

      win.document.write(`
        <html><head><title>Report Card — ${rc.student.name}</title></head>
        <body style="font-family:'Segoe UI',sans-serif;padding:32px;color:#14142B;max-width:820px;margin:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #F2545B;padding-bottom:16px;">
            <div>
              <h1 style="margin:0;color:#F2545B;font-size:22px;">${rc.school?.name || 'EdvoNest Public Academy'}</h1>
              <p style="margin:4px 0 0;font-size:12px;color:#475569;">${rc.school?.board || 'CBSE'} Affiliated • Affiliation No: ${rc.school?.affiliationNo || '-'}</p>
              <p style="margin:2px 0 0;font-size:11px;color:#64748B;">${rc.school?.address || ''}, ${rc.school?.city || ''}</p>
            </div>
            <img src="${rc.qrDataUrl}" style="width:92px;height:92px;border:1px solid #E2E8F0;padding:4px;border-radius:8px;" />
          </div>
          <h2 style="text-align:center;margin:18px 0 4px;font-size:16px;letter-spacing:0.5px;">OFFICIAL PROGRESS REPORT CARD &amp; MARKSHEET</h2>
          <p style="text-align:center;margin:0 0 18px;font-size:12px;color:#64748B;">${rc.exam.name} (${rc.exam.term}) • Academic Session ${rc.exam.academicYear} • ${rc.exam.gradingSchemeName}</p>
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;background:#FAFBFD;">
            <tr>
              <td style="padding:8px;border:1px solid #E2E8F0;"><strong>Student Name:</strong> ${rc.student.name}</td>
              <td style="padding:8px;border:1px solid #E2E8F0;"><strong>Admission No:</strong> ${rc.student.admissionNumber}</td>
            </tr>
            <tr>
              <td style="padding:8px;border:1px solid #E2E8F0;"><strong>Class / Section:</strong> ${rc.student.className} - ${rc.student.sectionName} (Roll ${rc.student.rollNumber})</td>
              <td style="padding:8px;border:1px solid #E2E8F0;"><strong>Father / Guardian:</strong> ${rc.student.fatherName}</td>
            </tr>
          </table>
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;">
            <thead>
              <tr style="background:#FFF0F1;color:#14142B;">
                <th style="padding:8px;border:1px solid #E2E8F0;text-align:left;">Subject</th>
                <th style="padding:8px;border:1px solid #E2E8F0;">Max</th>
                <th style="padding:8px;border:1px solid #E2E8F0;">Pass</th>
                <th style="padding:8px;border:1px solid #E2E8F0;">Theory</th>
                <th style="padding:8px;border:1px solid #E2E8F0;">Practical</th>
                <th style="padding:8px;border:1px solid #E2E8F0;">Total</th>
                <th style="padding:8px;border:1px solid #E2E8F0;">Grade</th>
              </tr>
            </thead>
            <tbody>${subjectRows}</tbody>
          </table>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;text-align:center;font-size:12px;">
            <div style="padding:10px;border:1px solid #E2E8F0;border-radius:10px;"><strong>Grand Total</strong><br/>${rc.summary?.totalObtained ?? 0} / ${rc.summary?.totalMax ?? 0}</div>
            <div style="padding:10px;border:1px solid #E2E8F0;border-radius:10px;"><strong>Percentage / GPA</strong><br/>${rc.summary?.percentage ?? 0}% (${rc.summary?.overallGrade ?? '-'})</div>
            <div style="padding:10px;border:1px solid #E2E8F0;border-radius:10px;"><strong>Class / Sec Rank</strong><br/>#${rc.summary?.classRank ?? '-'} / #${rc.summary?.sectionRank ?? '-'}</div>
            <div style="padding:10px;border:1px solid #E2E8F0;border-radius:10px;"><strong>Result &amp; Attendance</strong><br/>${rc.summary?.resultStatus ?? 'PASS'} (${rc.summary?.attendancePercent ?? 100}%)</div>
          </div>
          ${cceRows ? `<h3 style="font-size:13px;margin:12px 0 6px;">Co-Scholastic (CCE) Assessment</h3><table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:24px;"><thead><tr style="background:#F8FAFC;"><th style="padding:6px 8px;border:1px solid #E2E8F0;text-align:left;">Area</th><th style="padding:6px 8px;border:1px solid #E2E8F0;">Grade</th><th style="padding:6px 8px;border:1px solid #E2E8F0;text-align:left;">Remarks</th></tr></thead><tbody>${cceRows}</tbody></table>` : ''}
          <div style="display:flex;justify-content:space-between;margin-top:44px;font-size:12px;color:#475569;">
            <div>_________________________<br/>Class Teacher</div>
            <div>_________________________<br/>Controller of Examinations</div>
            <div>_________________________<br/>Principal Signature &amp; Seal</div>
          </div>
          <script>window.onload=function(){window.print();}</script>
        </body></html>
      `);
      win.document.close();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <TableSkeleton columns={5} rows={4} />;

  const selectedExam = (data?.exams || []).find((e: any) => e.id === selectedExamId) || data?.exams?.[0];

  return (
    <div className="space-y-5">
      {/* Exam Publishing, Approval, Lock & Reopen Control Card */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#F2545B]" />
              Result Verification, Principal Approval, Publishing &amp; Report Cards
            </CardTitle>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Published exams are strictly locked against marks tampering until Principal or Admin authorizes reopening
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedExam?.id || ''}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] text-xs font-bold text-[#14142B]"
            >
              {(data?.exams || []).map((ex: any) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.status})
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={loadWorkflow} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </Button>
          </div>
        </div>

        {selectedExam && (
          <div className="p-4 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-[#14142B]">{selectedExam.name}</span>
                <Badge variant={selectedExam.isPublished ? 'success' : 'amber'} size="xs">
                  {selectedExam.status}
                </Badge>
                {selectedExam.isLocked && (
                  <Badge variant="danger" size="xs">LOCKED (Immutable)</Badge>
                )}
              </div>
              <p className="text-xs text-[#6B7280]">
                {selectedExam.schedules?.length || 0} subjects scheduled • {selectedExam.results?.length || 0} ranked report cards • Board Scale: {selectedExam.gradingScheme?.name || 'CBSE 9-Point'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!selectedExam.isPublished && data?.canVerify && (
                <Button size="sm" variant="outline" isLoading={busy} onClick={() => runAction('VERIFY_MARKS', { examId: selectedExam.id })}>
                  1. Verify Marks
                </Button>
              )}
              {!selectedExam.isPublished && data?.canApprove && (
                <Button size="sm" variant="outline" isLoading={busy} onClick={() => runAction('APPROVE_EXAM', { examId: selectedExam.id })}>
                  2. Principal Approve
                </Button>
              )}
              {!selectedExam.isPublished && data?.canPublish && (
                <Button size="sm" variant="primary" isLoading={busy} leftIcon={<Lock className="w-3.5 h-3.5" />} onClick={() => runAction('PUBLISH_RESULTS', { examId: selectedExam.id })}>
                  3. Publish, Rank &amp; Lock
                </Button>
              )}
              {selectedExam.isPublished && data?.canPublish && (
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Unlock className="w-3.5 h-3.5" />}
                  onClick={() => setReopenModalExam(selectedExam)}
                >
                  Authorize Reopen
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Ranked Merit List & Report Card Launcher */}
        {selectedExam?.results?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                  <th className="p-2.5 font-semibold">Class Rank</th>
                  <th className="p-2.5 font-semibold">Student</th>
                  <th className="p-2.5 font-semibold text-center">Marks</th>
                  <th className="p-2.5 font-semibold text-center">% / Grade</th>
                  <th className="p-2.5 font-semibold text-center">Result</th>
                  <th className="p-2.5 font-semibold text-right">Official Marksheet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F6FA]">
                {selectedExam.results.map((r: any) => (
                  <tr key={r.id} className="hover:bg-[#FAFBFD]">
                    <td className="p-2.5 font-black text-[#F2545B]">#{r.classRank}</td>
                    <td className="p-2.5 font-bold text-[#14142B]">
                      {r.student?.user?.firstName} {r.student?.user?.lastName}
                    </td>
                    <td className="p-2.5 text-center font-semibold">
                      {r.totalObtained} / {r.totalMax}
                    </td>
                    <td className="p-2.5 text-center">
                      <span className="font-bold text-[#14142B]">{r.percentage}%</span>{' '}
                      <Badge variant="info" size="xs">{r.overallGrade}</Badge>
                    </td>
                    <td className="p-2.5 text-center">
                      <Badge variant={r.resultStatus === 'PASS' ? 'success' : 'danger'} size="xs">
                        {r.resultStatus}
                      </Badge>
                    </td>
                    <td className="p-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Printer className="w-3.5 h-3.5" />}
                        onClick={() => openPrintableReportCard(selectedExam.id, r.studentId)}
                      >
                        Print Report Card
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Board Grading Schemes Showcase */}
      {data?.gradingSchemes?.length > 0 && (
        <Card className="p-5 space-y-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Award className="w-4 h-4 text-[#F2545B]" />
            Configured Board Grading Schemes (CBSE / ICSE / Tamil Nadu State)
          </CardTitle>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {data.gradingSchemes.map((gs: any) => (
              <div key={gs.id} className="p-3.5 rounded-2xl border border-[#ECEEF4] bg-[#FAFBFD] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#14142B]">{gs.name}</span>
                  {gs.isDefault && <Badge variant="success" size="xs">Default</Badge>}
                </div>
                <p className="text-[11px] text-[#6B7280]">Pass Threshold: {gs.passPercent}% • {gs.bands?.length || 0} grade bands</p>
                <div className="flex flex-wrap gap-1">
                  {(gs.bands || []).slice(0, 6).map((b: any) => (
                    <span key={b.id} className="px-2 py-0.5 rounded bg-white border border-[#ECEEF4] text-[10.5px] font-mono">
                      {b.gradeLabel}: {b.minPercent}%+
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Authorized Reopen Modal */}
      <Modal
        isOpen={Boolean(reopenModalExam)}
        onClose={() => setReopenModalExam(null)}
        title={`Authorize Reopening — ${reopenModalExam?.name || ''}`}
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#6B7280]">
            Reopening unlocks marks entry and temporarily unpublishes results until re-verified and republished. This action is permanently recorded in the institutional Audit Log.
          </p>
          <div>
            <label className={FORM_STYLES.label}>Mandatory Authorization Reason *</label>
            <textarea
              rows={3}
              required
              placeholder="e.g., Re-evaluation correction approved by Principal for Science practical marks"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              className={FORM_STYLES.input}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setReopenModalExam(null)}>Cancel</Button>
            <Button
              size="sm"
              variant="danger"
              isLoading={busy}
              disabled={reopenReason.trim().length < 5}
              onClick={() => runAction('REOPEN_EXAM', { examId: reopenModalExam.id, reason: reopenReason })}
            >
              Confirm Reopen
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
