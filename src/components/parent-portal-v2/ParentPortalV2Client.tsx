'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Wallet,
  FileText,
  CalendarDays,
  BarChart2,
  Bell,
  BookOpen,
  CheckCircle2,
  CreditCard,
  QrCode,
  Plus,
  Printer,
  Clock,
  Image as ImageIcon,
  Award,
  Download,
  Eye,
} from 'lucide-react';
import { ReportCardPreviewModal } from '@/components/report-cards/ReportCardPreviewModal';
import {
  PrintableReportCardData,
  downloadIndividualReportCardPdf,
} from '@/lib/report-cards/exportReportCardPdf';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { showToast } from '@/components/ui/Toast';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { FORM_STYLES } from '@/lib/designSystem';

interface ParentPortalV2ClientProps {
  userRole: string;
}

export const ParentPortalV2Client: React.FC<ParentPortalV2ClientProps> = ({ userRole }) => {
  const [activeTab, setActiveTab] = useState('fees');
  const [loading, setLoading] = useState(true);
  const [selectedWardIdx, setSelectedWardIdx] = useState(0);
  const [data, setData] = useState<any>({
    wards: [],
    docRequests: [],
    polls: [],
    circulars: [],
    ptmSlots: [],
    gallery: [],
    diaryEntries: [],
  });

  // Modals & forms
  const [payModal, setPayModal] = useState<any | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI' | 'CARD' | 'NETBANKING' | 'QR'>('UPI');
  const [payAmount, setPayAmount] = useState('');
  const [receiptPreview, setReceiptPreview] = useState<any | null>(null);

  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    docType: 'BONAFIDE',
    purpose: '',
  });

  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    fromDate: '',
    toDate: '',
    reason: '',
  });

  const [saving, setSaving] = useState(false);
  const [publishedReportCards, setPublishedReportCards] = useState<any[]>([]);
  const [rcPreviewOpen, setRcPreviewOpen] = useState(false);
  const [rcPreviewDetail, setRcPreviewDetail] = useState<any>(null);
  const [rcPreviewLoading, setRcPreviewLoading] = useState(false);

  const isStaff = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(userRole);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, rcRes] = await Promise.all([
        fetch('/api/parent-portal-v2'),
        fetch('/api/v1/report-cards?mode=parent', { cache: 'no-store' }),
      ]);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        showToast('Could not load parent portal data', 'error');
      }
      if (rcRes.ok) {
        const rcJson = await rcRes.json();
        setPublishedReportCards(rcJson.publishedReportCards || []);
      }
    } catch {
      showToast('Network error loading Parent Portal 2.0', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleOpenParentReportCard = async (reportCardId: string, downloadOnly = false) => {
    if (!downloadOnly) {
      setRcPreviewOpen(true);
      setRcPreviewLoading(true);
      setRcPreviewDetail(null);
    }
    try {
      const res = await fetch(`/api/v1/report-cards?mode=detail&reportCardId=${reportCardId}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load published report card');
      if (downloadOnly) {
        await downloadIndividualReportCardPdf(json.reportCard as PrintableReportCardData);
        fetch('/api/v1/report-cards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'RECORD_DOWNLOAD', reportCardId }),
        }).catch(() => {});
        showToast('Official report card PDF downloaded.', 'success');
      } else {
        setRcPreviewDetail(json.reportCard);
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to open report card', 'error');
      setRcPreviewOpen(false);
    } finally {
      setRcPreviewLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeWard = data.wards[selectedWardIdx] || data.wards[0] || null;
  const wardInvoices = activeWard?.invoices || [];
  const totalDue = wardInvoices.reduce(
    (sum: number, inv: any) => sum + Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0)),
    0
  );
  const pendingDocs = (data.docRequests || []).filter((d: any) => d.status === 'PENDING').length;
  const unackedCirculars = (data.circulars || []).filter((c: any) => !c.acknowledged).length;

  const handlePayOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setSaving(true);
    try {
      const res = await fetch('/api/parent-portal-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PAY_FEE_ONLINE',
          invoiceId: payModal.id,
          amount: Number(payAmount),
          method: payMethod,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Payment failed');
      showToast(`Fee paid! Receipt ${json.receipt.receiptNumber}`, 'success');
      setPayModal(null);
      setReceiptPreview({
        receipt: json.receipt,
        gateway: json.gateway,
        wardName: activeWard?.name || 'Student',
        invoiceNumber: payModal.invoiceNumber,
      });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/parent-portal-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REQUEST_DOCUMENT',
          studentName: activeWard?.name || 'Aarav Sharma',
          admissionNo: activeWard?.admissionNo || 'EDV-0101',
          docType: docForm.docType,
          purpose: docForm.purpose,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not submit request');
      showToast(`Document request ${json.request.requestNo} submitted & routed for approval`, 'success');
      setDocModal(false);
      setDocForm({ docType: 'BONAFIDE', purpose: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateDocStatus = async (id: string, status: string) => {
    try {
      const res = await fetch('/api/parent-portal-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UPDATE_DOC_STATUS', id, status }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`Request marked ${status}`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/parent-portal-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'APPLY_LEAVE',
          studentName: activeWard?.name || 'Aarav Sharma',
          ...leaveForm,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to apply leave');
      showToast('Leave request submitted to Class Teacher approval queue', 'success');
      setLeaveModal(false);
      setLeaveForm({ fromDate: '', toDate: '', reason: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleVotePoll = async (pollId: string, optionIndex: number) => {
    try {
      const res = await fetch('/api/parent-portal-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'VOTE_POLL', pollId, optionIndex }),
      });
      if (!res.ok) throw new Error('Could not record vote');
      showToast('Your vote has been recorded', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleAcknowledgeCircular = async (announcementId: string) => {
    try {
      const res = await fetch('/api/parent-portal-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ACKNOWLEDGE_CIRCULAR', announcementId }),
      });
      if (!res.ok) throw new Error('Acknowledgement failed');
      showToast('Circular acknowledged', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const docColumns: Column<any>[] = [
    {
      key: 'requestNo',
      header: 'Request #',
      render: (r) => <span className="font-semibold text-[#14142B]">{r.requestNo}</span>,
    },
    { key: 'studentName', header: 'Student' },
    {
      key: 'docType',
      header: 'Document',
      render: (r) => <Badge variant="info">{r.docType}</Badge>,
    },
    { key: 'purpose', header: 'Purpose' },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={
            r.status === 'READY' || r.status === 'ISSUED'
              ? 'success'
              : r.status === 'REJECTED'
              ? 'danger'
              : 'amber'
          }
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'requestedAt',
      header: 'Requested',
      render: (r) => <span className="text-xs text-[#6B7280]">{formatDate(r.requestedAt)}</span>,
    },
    ...(isStaff
      ? [
          {
            key: 'actions',
            header: 'Office Action',
            render: (r: any) => (
              <div className="flex items-center gap-1.5">
                {r.status !== 'READY' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleUpdateDocStatus(r.id, 'READY')}
                  >
                    Mark Ready
                  </Button>
                )}
                {r.status !== 'ISSUED' && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleUpdateDocStatus(r.id, 'ISSUED')}
                  >
                    Issue
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#14142B]">Parent &amp; Student Portal 2.0</h1>
          <p className="text-sm text-[#6B7280] mt-0.5">
            Multi-child switcher, online fee payments, document requests, polls, circular sign-offs &amp; class diary.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={() => setLeaveModal(true)}>
            <CalendarDays className="w-4 h-4 mr-1.5" />
            Apply Leave
          </Button>
          <Button variant="primary" onClick={() => setDocModal(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Request Document
          </Button>
        </div>
      </div>

      {/* Multi-Child Ward Switcher */}
      {data.wards.length > 0 && (
        <Card className="p-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A0A4B0]">
              <Users className="w-4 h-4 text-[#F2545B]" />
              <span>Select Child / Ward</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.wards.map((ward: any, idx: number) => {
                const active = idx === selectedWardIdx;
                return (
                  <button
                    key={ward.id}
                    onClick={() => setSelectedWardIdx(idx)}
                    className={`px-4 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                      active
                        ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                        : 'bg-[#F5F6FA] text-[#14142B] hover:bg-[#FFF0F1]'
                    }`}
                  >
                    <span>{ward.name}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-[#6B7280]'
                      }`}
                    >
                      {ward.className}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Ward Attendance"
          value={`${activeWard?.attendancePct ?? 94}%`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          variant="mint"
          subtitle={activeWard ? `${activeWard.className} · ${activeWard.house} House` : 'Active Term'}
        />
        <StatCard
          title="Pending Fee Balance"
          value={formatCurrency(totalDue)}
          icon={<Wallet className="w-5 h-5" />}
          variant="coral"
          subtitle={`${wardInvoices.length} term invoice(s)`}
        />
        <StatCard
          title="Document Requests"
          value={String(data.docRequests.length)}
          icon={<FileText className="w-5 h-5" />}
          variant="sky"
          subtitle={`${pendingDocs} awaiting office`}
        />
        <StatCard
          title="Circulars to Sign"
          value={String(unackedCirculars)}
          icon={<Bell className="w-5 h-5" />}
          variant="amber"
          subtitle={`${data.polls.length} active school poll(s)`}
        />
      </div>

      {/* Tabs */}
      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'fees', label: 'Online Fees & Receipts', count: wardInvoices.length },
          { id: 'report-cards', label: 'Published Report Cards', count: publishedReportCards.length },
          { id: 'documents', label: 'Document Requests', count: data.docRequests.length },
          { id: 'polls', label: 'Polls & Circulars', count: data.polls.length + data.circulars.length },
          { id: 'diary', label: 'Class Diary, PTM & Gallery', count: data.diaryEntries.length },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : (
        <>
          {/* PUBLISHED REPORT CARDS TAB */}
          {activeTab === 'report-cards' && (
            <Card className="p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#14142B] flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#F2545B]" />
                  Published Report Cards
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Official principal-approved and published academic progress reports available to view and download.
                </p>
              </div>

              {publishedReportCards.length === 0 ? (
                <EmptyState
                  icon={<Award className="w-8 h-8" />}
                  title="No published report cards yet"
                  description="Once the Principal approves and publishes your child's examination results, their official report card will appear here."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {publishedReportCards.map((rc: any) => (
                    <div
                      key={rc.reportCardId}
                      className="p-5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#14142B] text-sm">{rc.examName}</span>
                            <Badge variant="success" size="xs">
                              {rc.resultStatus}
                            </Badge>
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            {rc.studentName} • {rc.className} – Section {rc.sectionName} ({rc.academicYear})
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-extrabold text-[#F2545B]">{rc.percentage}%</p>
                          <p className="text-[11px] font-bold text-[#14142B]">Grade {rc.overallGrade}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between text-xs text-[#6B7280] border-t border-[#ECEEF4] pt-3">
                        <span>
                          Marks: <strong className="text-[#14142B]">{rc.totalObtainedMarks}/{rc.totalMaxMarks}</strong>
                        </span>
                        <span>Attendance: {rc.attendancePercent}%</span>
                        <span>Published: {new Date(rc.publishedAt).toLocaleDateString()}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenParentReportCard(rc.reportCardId, false)}
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                        >
                          View Report Card
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleOpenParentReportCard(rc.reportCardId, true)}
                          leftIcon={<Download className="w-3.5 h-3.5" />}
                        >
                          Download PDF
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <ReportCardPreviewModal
                isOpen={rcPreviewOpen}
                onClose={() => setRcPreviewOpen(false)}
                detail={rcPreviewDetail}
                loading={rcPreviewLoading}
                canEditRemarks={false}
              />
            </Card>
          )}

          {/* TAB 1: ONLINE FEES */}
          {activeTab === 'fees' && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#14142B]">
                    Fee Invoices — {activeWard?.name || 'All Wards'}
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Pay instantly via UPI, Dynamic QR, Card, or NetBanking and download printable receipts.
                  </p>
                </div>
              </div>

              {wardInvoices.length === 0 ? (
                <EmptyState
                  icon={<Wallet className="w-8 h-8" />}
                  title="No fee invoices found"
                  description="All dues for this ward are settled or no term invoice has been issued yet."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {wardInvoices.map((inv: any) => {
                    const balance = Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0));
                    const paid = balance <= 0 || inv.status === 'PAID';
                    return (
                      <div
                        key={inv.id}
                        className="p-5 rounded-2xl bg-[#F5F6FA] flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#14142B]">{inv.invoiceNumber}</span>
                              <Badge variant={paid ? 'success' : 'amber'}>{inv.status}</Badge>
                            </div>
                            <p className="text-xs text-[#6B7280] mt-1">
                              Due Date: {formatDate(inv.dueDate)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-[#6B7280]">Balance</p>
                            <p className="text-lg font-bold text-[#F2545B]">{formatCurrency(balance)}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-[#6B7280] border-t border-[#E5E7EB] pt-3">
                          <span>Total: {formatCurrency(inv.totalAmount)}</span>
                          <span>Paid: {formatCurrency(inv.paidAmount)}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          {!paid ? (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setPayModal(inv);
                                setPayAmount(String(balance));
                                setPayMethod('UPI');
                              }}
                            >
                              <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                              Pay {formatCurrency(balance)}
                            </Button>
                          ) : (
                            <Badge variant="success">Settled in Full</Badge>
                          )}
                          {inv.payments && inv.payments.length > 0 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setReceiptPreview({
                                  receipt: inv.payments[inv.payments.length - 1],
                                  wardName: activeWard?.name || 'Student',
                                  invoiceNumber: inv.invoiceNumber,
                                })
                              }
                            >
                              <Printer className="w-3.5 h-3.5 mr-1.5" />
                              Receipt
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* TAB 2: DOCUMENT REQUESTS */}
          {activeTab === 'documents' && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#14142B]">
                    Bonafide, TC &amp; Marksheet Requests
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Every request automatically enters the school Approval Workflow queue with live status tracking.
                  </p>
                </div>
                <Button size="sm" variant="primary" onClick={() => setDocModal(true)}>
                  <Plus className="w-4 h-4 mr-1" /> New Request
                </Button>
              </div>
              <DataTable
                data={data.docRequests}
                columns={docColumns}
                searchKey={(r) => `${r.requestNo} ${r.studentName} ${r.docType} ${r.purpose}`}
                searchPlaceholder="Search document requests..."
                emptyMessage="No document requests yet. Request Bonafide, TC, Study Certificate, or Marksheets."
              />
            </Card>
          )}

          {/* TAB 3: POLLS & CIRCULARS */}
          {activeTab === 'polls' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Polls */}
              <Card className="p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-[#F2545B]" />
                  <h2 className="text-base font-bold text-[#14142B]">Active School Polls</h2>
                </div>
                {data.polls.length === 0 ? (
                  <EmptyState
                    icon={<BarChart2 className="w-8 h-8" />}
                    title="No active polls"
                    description="Parent polls created by the Principal will appear here."
                  />
                ) : (
                  <div className="space-y-4">
                    {data.polls.map((poll: any) => (
                      <div key={poll.id} className="p-4 rounded-2xl bg-[#F5F6FA] space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold text-[#14142B]">{poll.question}</p>
                          <Badge variant="info">{poll.totalVotes} votes</Badge>
                        </div>
                        <div className="space-y-2">
                          {poll.options.map((opt: string, idx: number) => {
                            const count = poll.counts[idx] || 0;
                            const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                            const isMine = poll.myVoteIndex === idx;
                            return (
                              <button
                                key={idx}
                                onClick={() => handleVotePoll(poll.id, idx)}
                                className={`w-full text-left p-3 rounded-xl transition-all cursor-pointer border ${
                                  isMine
                                    ? 'bg-[#FFF0F1] border-[#F2545B]'
                                    : 'bg-white border-transparent hover:border-[#F2545B]/40'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs font-semibold text-[#14142B] mb-1.5">
                                  <span>
                                    {opt} {isMine && <span className="text-[#F2545B]">(Your vote)</span>}
                                  </span>
                                  <span>{pct}%</span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-[#F5F6FA] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#F2545B] transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Circular Acknowledgements */}
              <Card className="p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-[#F2545B]" />
                  <h2 className="text-base font-bold text-[#14142B]">Circular Acknowledgements</h2>
                </div>
                {data.circulars.length === 0 ? (
                  <EmptyState
                    icon={<Bell className="w-8 h-8" />}
                    title="No circulars published"
                    description="Official school circulars requiring parent acknowledgement will appear here."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.circulars.map((c: any) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-2xl bg-[#F5F6FA] flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#14142B]">{c.title}</span>
                          </div>
                          <p className="text-xs text-[#6B7280] line-clamp-2">{c.content}</p>
                          <p className="text-[11px] text-[#A0A4B0]">
                            Published {formatDate(c.publishedAt)}
                          </p>
                        </div>
                        {c.acknowledged ? (
                          <Badge variant="success">Acknowledged</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleAcknowledgeCircular(c.id)}
                          >
                            Acknowledge
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 4: DIARY, PTM & GALLERY */}
          {activeTab === 'diary' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Class Diary / Homework */}
              <Card className="p-6 space-y-4 lg:col-span-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#F2545B]" />
                  <h2 className="text-base font-bold text-[#14142B]">Class Diary &amp; Homework</h2>
                </div>
                {data.diaryEntries.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen className="w-8 h-8" />}
                    title="Diary is clear"
                    description="Daily subject homework and diary notes appear here."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.diaryEntries.map((item: any) => (
                      <div key={item.id} className="p-4 rounded-2xl bg-[#F5F6FA] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#14142B]">{item.title}</span>
                          <Badge variant="purple">{item.subject}</Badge>
                        </div>
                        <p className="text-xs text-[#6B7280]">{item.description}</p>
                        <p className="text-[11px] text-[#A0A4B0] flex items-center gap-1 pt-1">
                          <Clock className="w-3 h-3" /> Due {formatDate(item.dueDate)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* PTM Slots + Gallery */}
              <div className="space-y-6">
                <Card className="p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-5 h-5 text-[#F2545B]" />
                    <h2 className="text-base font-bold text-[#14142B]">Upcoming PTM Slots</h2>
                  </div>
                  {data.ptmSlots.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No PTM slots currently open.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.ptmSlots.slice(0, 4).map((slot: any) => (
                        <div key={slot.id} className="p-3 rounded-xl bg-[#F5F6FA] text-xs space-y-1">
                          <p className="font-bold text-[#14142B]">
                            {slot.teacher?.user
                              ? `${slot.teacher.user.firstName} ${slot.teacher.user.lastName}`
                              : 'Faculty Slot'}
                          </p>
                          <p className="text-[#6B7280]">
                            {slot.startTime} – {slot.endTime} · {slot.roomNumber || 'Campus Hall'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-[#F2545B]" />
                    <h2 className="text-base font-bold text-[#14142B]">Campus Gallery</h2>
                  </div>
                  {data.gallery.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">Event photos will appear after school celebrations.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {data.gallery.slice(0, 4).map((g: any) => (
                        <div key={g.id} className="p-3 rounded-xl bg-[#F5F6FA] text-xs">
                          <p className="font-semibold text-[#14142B] truncate">{g.caption || 'School Event'}</p>
                          <p className="text-[11px] text-[#A0A4B0] mt-0.5">{formatDate(g.createdAt)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}
        </>
      )}

      {/* PAY ONLINE MODAL */}
      <Modal
        isOpen={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={`Pay Invoice ${payModal?.invoiceNumber || ''}`}
      >
        <form onSubmit={handlePayOnline} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['UPI', 'QR', 'CARD', 'NETBANKING'] as const).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setPayMethod(m)}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  payMethod === m
                    ? 'bg-[#FFF0F1] border-[#F2545B] text-[#F2545B]'
                    : 'bg-[#F5F6FA] border-transparent text-[#6B7280]'
                }`}
              >
                {m === 'QR' ? <QrCode className="w-3.5 h-3.5" /> : <CreditCard className="w-3.5 h-3.5" />}
                {m}
              </button>
            ))}
          </div>

          <div>
            <label className={FORM_STYLES.label}>Amount (INR)</label>
            <input
              type="number"
              required
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={FORM_STYLES.input}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Processing...' : `Pay ${formatCurrency(Number(payAmount) || 0)}`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* RECEIPT PREVIEW MODAL */}
      <Modal
        isOpen={Boolean(receiptPreview)}
        onClose={() => setReceiptPreview(null)}
        title="Official Fee Payment Receipt"
      >
        {receiptPreview && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F5F6FA] space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Receipt No.</span>
                <span className="font-bold text-[#14142B]">{receiptPreview.receipt.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Student</span>
                <span className="font-semibold text-[#14142B]">{receiptPreview.wardName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Invoice</span>
                <span className="font-semibold text-[#14142B]">{receiptPreview.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Payment Mode</span>
                <Badge variant="info">{receiptPreview.receipt.paymentMode}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Transaction Ref</span>
                <span className="font-mono text-xs text-[#14142B]">
                  {receiptPreview.receipt.transactionRef || receiptPreview.receipt.transactionId || 'SANDBOX-OK'}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5E7EB]">
                <span className="font-bold text-[#14142B]">Amount Paid</span>
                <span className="font-bold text-[#16A34A]">
                  {formatCurrency(receiptPreview.receipt.amountPaid)}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="w-4 h-4 mr-1.5" /> Print Receipt
              </Button>
              <Button variant="primary" onClick={() => setReceiptPreview(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* REQUEST DOCUMENT MODAL */}
      <Modal
        isOpen={docModal}
        onClose={() => setDocModal(false)}
        title="Request Official School Document"
      >
        <form onSubmit={handleRequestDocument} className="space-y-4">
          <div>
            <label className={FORM_STYLES.label}>Document Type</label>
            <select
              value={docForm.docType}
              onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}
              className={FORM_STYLES.input}
            >
              <option value="BONAFIDE">Bonafide Certificate</option>
              <option value="TC">Transfer Certificate (TC)</option>
              <option value="STUDY_CERT">Study / Conduct Certificate</option>
              <option value="MARKSHEET">Duplicate Marksheet / Report Card</option>
              <option value="FEE_CERT">Fee Paid Tax Certificate (Sec 80C)</option>
            </select>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Purpose / Remarks</label>
            <textarea
              required
              rows={3}
              placeholder="e.g., Required for passport renewal or scholarship verification"
              value={docForm.purpose}
              onChange={(e) => setDocForm({ ...docForm, purpose: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDocModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* APPLY LEAVE MODAL */}
      <Modal isOpen={leaveModal} onClose={() => setLeaveModal(false)} title="Apply Student Leave">
        <form onSubmit={handleApplyLeave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>From Date</label>
              <input
                type="date"
                required
                value={leaveForm.fromDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>To Date</label>
              <input
                type="date"
                required
                value={leaveForm.toDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Reason</label>
            <textarea
              required
              rows={3}
              placeholder="Medical rest, family function, outstation travel..."
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLeaveModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Submitting...' : 'Submit Leave'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
