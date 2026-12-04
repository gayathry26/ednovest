'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Wallet,
  Search,
  Receipt,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Percent,
  Phone,
  Mail,
  Building2,
  Printer,
  Plus,
  Edit3,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Drawer } from '@/components/ui/Drawer';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { formatCurrency, formatDate } from '@/lib/formatters';

interface StudentAccountRow {
  id: string;
  admissionNumber: string;
  studentName: string;
  classId: string | null;
  className: string;
  sectionId: string | null;
  sectionName: string;
  academicYearName: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string | null;
  feeStructureTitle: string;
  totalFees: number;
  paidAmount: number;
  pendingAmount: number;
  overdueAmount: number;
  nextDueDate: string | null;
  feeStatus: 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE' | 'NO_INVOICES';
  invoiceCount: number;
  paymentCount: number;
  concessionCount: number;
}

interface StudentAccountDetail {
  id: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYearName: string;
  feeCommunicationContact: {
    parentName: string;
    parentPhone: string;
    parentEmail: string | null;
  };
  feeStructure: {
    id: string;
    title: string;
    frequency: string;
    dueDateDays: number;
    lateFeePerDay: number;
    graceDays: number;
    totalStructureAmount: number;
    items: Array<{ id: string; categoryName: string; amount: number }>;
    installments: Array<{ id: string; title: string; dueDate: string; percentage: number; amount: number }>;
  } | null;
  summary: {
    totalFees: number;
    paidAmount: number;
    pendingAmount: number;
    overdueAmount: number;
    feeStatus: string;
  };
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    title: string;
    totalAmount: number;
    lateFeeAmount: number;
    paidAmount: number;
    balanceDue: number;
    dueDate: string;
    status: string;
  }>;
  paymentHistory: Array<{
    id: string;
    receiptNumber: string;
    invoiceId: string;
    invoiceNumber: string;
    invoiceTitle: string;
    amountPaid: number;
    refundedAmount: number;
    paymentMode: string;
    transactionRef: string | null;
    paidAt: string;
    status: string;
  }>;
  concessions: Array<{
    id: string;
    concessionType: string;
    discountType: string;
    discountValue: number;
    reason: string;
    approvedBy: string | null;
    isActive: boolean;
    createdAt: string;
  }>;
}

export const StudentAccountsClient: React.FC<{ userRole: string }> = ({ userRole }) => {
  const searchParams = useSearchParams();
  const canEditFinancials = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'].includes(userRole);

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<StudentAccountRow[]>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [summary, setSummary] = useState({
    totalAccounts: 0,
    totalBilled: 0,
    totalCollected: 0,
    totalPending: 0,
    overdueAccountsCount: 0,
    paidAccountsCount: 0,
  });

  // Filters
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Account Detail Drawer
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [accountDetail, setAccountDetail] = useState<StudentAccountDetail | null>(null);

  // Payment Collection Modal
  const [payInvoice, setPayInvoice] = useState<StudentAccountDetail['invoices'][number] | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMode, setPayMode] = useState<string>('UPI');
  const [txnRef, setTxnRef] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [latestReceipt, setLatestReceipt] = useState<any | null>(null);

  // Concession Modal
  const [concessionModalOpen, setConcessionModalOpen] = useState(false);
  const [concessionForm, setConcessionForm] = useState({
    concessionType: 'SCHOLARSHIP',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    reason: 'Financial assistance concession',
  });

  // Fee Contact Edit
  const [editingContact, setEditingContact] = useState(false);
  const [contactForm, setContactForm] = useState({ parentPhone: '', parentEmail: '' });

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (classFilter !== 'ALL') params.set('classId', classFilter);
      if (statusFilter !== 'ALL') params.set('feeStatus', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`/api/student-accounts?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load student accounts');
      setAccounts(data.accounts || []);
      setClasses(data.classes || []);
      if (data.summary) setSummary(data.summary);
    } catch (err: any) {
      showToast(err.message || 'Failed to load student accounts', 'error');
    } finally {
      setLoading(false);
    }
  }, [classFilter, statusFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAccounts();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadAccounts]);

  const loadAccountDetail = useCallback(async (studentId: string) => {
    setSelectedStudentId(studentId);
    setDetailLoading(true);
    setEditingContact(false);
    try {
      const res = await fetch(`/api/student-accounts/${studentId}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load student account ledger');
      setAccountDetail(data.account);
      setContactForm({
        parentPhone: data.account?.feeCommunicationContact?.parentPhone || '',
        parentEmail: data.account?.feeCommunicationContact?.parentEmail || '',
      });
    } catch (err: any) {
      showToast(err.message || 'Failed to load student account details', 'error');
      setSelectedStudentId(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Auto-open drawer if ?studentId=... is passed (e.g. from Accountant dashboard)
  useEffect(() => {
    const qId = searchParams?.get('studentId');
    if (qId && qId !== selectedStudentId) {
      loadAccountDetail(qId);
    }
  }, [searchParams, selectedStudentId, loadAccountDetail]);

  const handleOpenPayModal = (inv: StudentAccountDetail['invoices'][number]) => {
    setPayInvoice(inv);
    setPayAmount(inv.balanceDue);
    setPayMode('UPI');
    setTxnRef(`ACC-${Date.now().toString().slice(-8)}`);
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice || !selectedStudentId) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/fees/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: payInvoice.id,
          amount: Number(payAmount),
          paymentMode: payMode,
          transactionRef: txnRef,
          idempotencyKey: `SA-PAY-${payInvoice.id}-${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment collection failed');
      setPayInvoice(null);
      if (data.receipt) setLatestReceipt(data.receipt);
      showToast(`Collected ${formatCurrency(payAmount)} • Receipt generated!`, 'success');
      await Promise.all([loadAccountDetail(selectedStudentId), loadAccounts()]);
    } catch (err: any) {
      showToast(err.message || 'Payment failed', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddConcession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/student-accounts/${selectedStudentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_CONCESSION',
          concessionType: concessionForm.concessionType,
          discountType: concessionForm.discountType,
          discountValue: Number(concessionForm.discountValue),
          reason: concessionForm.reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not apply concession');
      setConcessionModalOpen(false);
      showToast('Fee concession applied to student account', 'success');
      await Promise.all([loadAccountDetail(selectedStudentId), loadAccounts()]);
    } catch (err: any) {
      showToast(err.message || 'Concession failed', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveFeeContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/student-accounts/${selectedStudentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_FEE_CONTACT',
          parentPhone: contactForm.parentPhone,
          parentEmail: contactForm.parentEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update billing contact');
      setEditingContact(false);
      showToast('Fee communication contact updated', 'success');
      await Promise.all([loadAccountDetail(selectedStudentId), loadAccounts()]);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return <Badge variant="green" size="xs">Paid</Badge>;
      case 'PARTIAL':
      case 'PARTIALLY_PAID':
        return <Badge variant="blue" size="xs">Partial</Badge>;
      case 'OVERDUE':
        return <Badge variant="rose" size="xs">Overdue</Badge>;
      case 'PENDING':
        return <Badge variant="amber" size="xs">Pending</Badge>;
      default:
        return <Badge variant="slate" size="xs">No Invoices</Badge>;
    }
  };

  return (
    <div data-testid="student-accounts-workspace" className="space-y-6">
      {/* Header Banner — Strictly Financial Student Accounts (Zero SIS / Admin Directory Cards) */}
      <div className="bg-white border border-[#ECEEF4] rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-[#14142B] tracking-tight">
                  Student Accounts &amp; Fee Ledger
                </h1>
                <Badge variant="rose" size="xs">Finance Scope</Badge>
              </div>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Financial view of enrolled student accounts: fee structures, paid totals, pending dues, concessions, payment history &amp; receipts.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={loadAccounts} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
          <Link href="/dashboard/fees">
            <Button variant="outline" size="sm" leftIcon={<Receipt className="w-3.5 h-3.5 text-[#F2545B]" />}>
              Finance &amp; Fees
            </Button>
          </Link>
          <Link href="/dashboard/fees-v2">
            <Button variant="primary" size="sm" leftIcon={<CreditCard className="w-3.5 h-3.5" />}>
              Fees 2.0 Counter
            </Button>
          </Link>
        </div>
      </div>

      {/* Financial KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          compact
          title="Active Fee Accounts"
          value={summary.totalAccounts}
          subtitle={`${summary.paidAccountsCount} fully settled`}
          icon={<Building2 className="w-5 h-5" />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Total Fees Billed"
          value={formatCurrency(summary.totalBilled)}
          subtitle="Across active invoices"
          icon={<Receipt className="w-5 h-5" />}
          variant="lavender"
        />
        <StatCard
          compact
          title="Total Collected"
          value={formatCurrency(summary.totalCollected)}
          subtitle={
            summary.totalBilled > 0
              ? `${Math.round((summary.totalCollected / summary.totalBilled) * 100)}% collected`
              : '0% collected'
          }
          icon={<CheckCircle2 className="w-5 h-5" />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Pending Dues"
          value={formatCurrency(summary.totalPending)}
          subtitle={`${summary.overdueAccountsCount} overdue account(s)`}
          icon={<AlertTriangle className="w-5 h-5" />}
          variant="coral"
        />
      </div>

      {/* Filter Bar + Accounts Table */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 border-b border-[#ECEEF4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name, admission #, or billing contact..."
              className="w-full pl-10 pr-3.5 py-2 text-xs bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl focus:bg-white focus:outline-none focus:border-[#F2545B]"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filter by Class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              <option value="ALL">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Fee Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              <option value="ALL">All Fee Statuses</option>
              <option value="OVERDUE">Overdue</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIAL">Partially Paid</option>
              <option value="PAID">Paid</option>
              <option value="NO_INVOICES">No Invoices</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={6} columns={7} />
          </div>
        ) : accounts.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6B7280]">
            No student fee accounts match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F6FA] text-[#6B7280] uppercase tracking-wider text-[11px] font-bold border-b border-[#ECEEF4]">
                <tr>
                  <th className="py-3 px-4">Adm #</th>
                  <th className="py-3 px-4">Student &amp; Class</th>
                  <th className="py-3 px-4">Fee Contact</th>
                  <th className="py-3 px-4">Fee Structure</th>
                  <th className="py-3 px-4 text-right">Total Fees</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Pending</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Account Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-[#FAFBFD] transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#F2545B]">
                      {acc.admissionNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => loadAccountDetail(acc.id)}
                        className="font-bold text-[#14142B] hover:text-[#F2545B] text-left cursor-pointer block"
                      >
                        {acc.studentName}
                      </button>
                      <span className="text-[11px] text-[#6B7280]">
                        {acc.className} · Section {acc.sectionName}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-[#14142B] block">{acc.parentName}</span>
                      <span className="text-[11px] text-[#6B7280] font-mono">{acc.parentPhone}</span>
                    </td>
                    <td className="py-3.5 px-4 text-[#14142B] font-medium">
                      {acc.feeStructureTitle}
                      {acc.nextDueDate && (
                        <span className="block text-[11px] text-[#6B7280]">
                          Next due: {formatDate(acc.nextDueDate, 'dd MMM yyyy')}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#14142B]">
                      {formatCurrency(acc.totalFees)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#16A34A]">
                      {formatCurrency(acc.paidAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-[#F2545B]">
                      {formatCurrency(acc.pendingAmount)}
                    </td>
                    <td className="py-3.5 px-4">{renderStatusBadge(acc.feeStatus)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <Button
                        size="xs"
                        variant={acc.pendingAmount > 0 ? 'primary' : 'outline'}
                        onClick={() => loadAccountDetail(acc.id)}
                        leftIcon={<Wallet className="w-3 h-3" />}
                      >
                        {acc.pendingAmount > 0 ? 'Manage / Pay' : 'View Account'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* STRICT FEE-ONLY STUDENT ACCOUNT DETAIL DRAWER */}
      <Drawer
        isOpen={Boolean(selectedStudentId)}
        onClose={() => {
          setSelectedStudentId(null);
          setAccountDetail(null);
          setEditingContact(false);
        }}
        title={accountDetail ? `Student Fee Account · ${accountDetail.studentName}` : 'Student Fee Account'}
      >
        {detailLoading || !accountDetail ? (
          <TableSkeleton rows={5} columns={4} />
        ) : (
          <div className="space-y-5 text-xs">
            {/* Student Account Header (Strictly Allowed Identification + Billing Contact Only) */}
            <div className="p-4 rounded-2xl bg-[#F5F6FA] border border-[#ECEEF4] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#14142B]">{accountDetail.studentName}</h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Adm #: <strong className="font-mono text-[#F2545B]">{accountDetail.admissionNumber}</strong> ·{' '}
                    {accountDetail.className} – Section {accountDetail.sectionName} · {accountDetail.academicYearName}
                  </p>
                </div>
                {renderStatusBadge(accountDetail.summary.feeStatus)}
              </div>

              {/* Fee Communication Contact */}
              <div className="pt-2.5 border-t border-[#E5E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280]">
                    Fee Communication Contact
                  </span>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#14142B] font-semibold">
                    <span>{accountDetail.feeCommunicationContact.parentName}</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[#6B7280]">
                      <Phone className="w-3 h-3 text-[#F2545B]" />
                      {accountDetail.feeCommunicationContact.parentPhone}
                    </span>
                    {accountDetail.feeCommunicationContact.parentEmail && (
                      <span className="inline-flex items-center gap-1 text-[#6B7280]">
                        <Mail className="w-3 h-3 text-[#F2545B]" />
                        {accountDetail.feeCommunicationContact.parentEmail}
                      </span>
                    )}
                  </div>
                </div>
                {canEditFinancials && !editingContact && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setEditingContact(true)}
                    leftIcon={<Edit3 className="w-3 h-3" />}
                  >
                    Update Billing Contact
                  </Button>
                )}
              </div>

              {editingContact && canEditFinancials && (
                <form onSubmit={handleSaveFeeContact} className="pt-2 border-t border-[#E5E8F0] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Billing phone number"
                    value={contactForm.parentPhone}
                    onChange={(e) => setContactForm((f) => ({ ...f, parentPhone: e.target.value }))}
                    className="px-3 py-1.5 bg-white border border-[#ECEEF4] rounded-lg text-xs"
                  />
                  <input
                    type="email"
                    placeholder="Billing email address"
                    value={contactForm.parentEmail}
                    onChange={(e) => setContactForm((f) => ({ ...f, parentEmail: e.target.value }))}
                    className="px-3 py-1.5 bg-white border border-[#ECEEF4] rounded-lg text-xs"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <Button size="xs" variant="ghost" type="button" onClick={() => setEditingContact(false)}>
                      Cancel
                    </Button>
                    <Button size="xs" variant="primary" type="submit" isLoading={isSubmitting}>
                      Save Contact
                    </Button>
                  </div>
                </form>
              )}
            </div>

            {/* Financial Totals */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-white border border-[#ECEEF4]">
                <span className="text-[11px] text-[#6B7280] font-semibold block">Total Fees</span>
                <span className="text-lg font-black text-[#14142B] font-mono">
                  {formatCurrency(accountDetail.summary.totalFees)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-[#ECEEF4]">
                <span className="text-[11px] text-[#6B7280] font-semibold block">Paid Amount</span>
                <span className="text-lg font-black text-[#16A34A] font-mono">
                  {formatCurrency(accountDetail.summary.paidAmount)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-[#ECEEF4]">
                <span className="text-[11px] text-[#6B7280] font-semibold block">Pending Balance</span>
                <span className="text-lg font-black text-[#F2545B] font-mono">
                  {formatCurrency(accountDetail.summary.pendingAmount)}
                </span>
              </div>
            </div>

            {/* Applicable Fee Structure */}
            {accountDetail.feeStructure && (
              <div className="p-4 rounded-2xl bg-white border border-[#ECEEF4] space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#14142B] text-xs uppercase tracking-wider">
                    Applicable Fee Structure · {accountDetail.feeStructure.title}
                  </h4>
                  <Badge variant="slate" size="xs">{accountDetail.feeStructure.frequency}</Badge>
                </div>
                <div className="divide-y divide-[#F0F2F7]">
                  {accountDetail.feeStructure.items.map((item) => (
                    <div key={item.id} className="py-1.5 flex items-center justify-between">
                      <span className="text-[#6B7280]">{item.categoryName}</span>
                      <span className="font-mono font-semibold text-[#14142B]">
                        {formatCurrency(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invoices & Due Dates */}
            <div className="p-4 rounded-2xl bg-white border border-[#ECEEF4] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#14142B] text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#F2545B]" />
                  <span>Invoices &amp; Due Dates ({accountDetail.invoices.length})</span>
                </h4>
              </div>

              {accountDetail.invoices.length === 0 ? (
                <p className="text-[#6B7280] py-2">No invoices generated for this student yet.</p>
              ) : (
                <div className="space-y-2">
                  {accountDetail.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#14142B]">{inv.invoiceNumber}</span>
                          {renderStatusBadge(inv.status)}
                        </div>
                        <p className="text-[#6B7280] mt-0.5">
                          {inv.title} · Due {formatDate(inv.dueDate, 'dd MMM yyyy')}
                        </p>
                        <p className="text-[11px] text-[#6B7280] font-mono mt-0.5">
                          Total: {formatCurrency(inv.totalAmount + inv.lateFeeAmount)} · Paid:{' '}
                          {formatCurrency(inv.paidAmount)} · Due:{' '}
                          <strong className="text-[#F2545B]">{formatCurrency(inv.balanceDue)}</strong>
                        </p>
                      </div>
                      {canEditFinancials && inv.balanceDue > 0 && (
                        <Button
                          size="xs"
                          variant="primary"
                          onClick={() => handleOpenPayModal(inv)}
                          leftIcon={<CreditCard className="w-3 h-3" />}
                        >
                          Collect Fee
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Concessions */}
            <div className="p-4 rounded-2xl bg-white border border-[#ECEEF4] space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#14142B] text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-[#F2545B]" />
                  <span>Concessions &amp; Scholarships ({accountDetail.concessions.length})</span>
                </h4>
                {canEditFinancials && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setConcessionModalOpen(true)}
                    leftIcon={<Plus className="w-3 h-3" />}
                  >
                    Add Concession
                  </Button>
                )}
              </div>

              {accountDetail.concessions.length === 0 ? (
                <p className="text-[#6B7280]">No concessions applied.</p>
              ) : (
                <div className="space-y-2">
                  {accountDetail.concessions.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#14142B]">{c.concessionType}</span>
                        <p className="text-[#6B7280]">{c.reason}</p>
                      </div>
                      <Badge variant="green" size="xs">
                        {c.discountType === 'PERCENTAGE'
                          ? `${c.discountValue}% Off`
                          : formatCurrency(c.discountValue)}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment History & Receipts */}
            <div className="p-4 rounded-2xl bg-white border border-[#ECEEF4] space-y-2.5">
              <h4 className="font-bold text-[#14142B] text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>Payment History &amp; Receipts ({accountDetail.paymentHistory.length})</span>
              </h4>

              {accountDetail.paymentHistory.length === 0 ? (
                <p className="text-[#6B7280]">No payments recorded for this student account yet.</p>
              ) : (
                <div className="space-y-2">
                  {accountDetail.paymentHistory.map((p) => (
                    <div key={p.id} className="p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#14142B]">{p.receiptNumber}</span>
                        <span className="ml-2 text-[#6B7280]">{p.paymentMode}</span>
                        <p className="text-[11px] text-[#6B7280]">
                          {p.invoiceTitle} · {formatDate(p.paidAt, 'dd MMM yyyy')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#16A34A]">
                          {formatCurrency(p.amountPaid)}
                        </span>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setLatestReceipt(p)}
                          leftIcon={<Printer className="w-3 h-3" />}
                        >
                          Receipt
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Collect Payment Modal */}
      <Modal
        isOpen={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title={`Collect Fee · ${payInvoice?.invoiceNumber || ''}`}
      >
        {payInvoice && (
          <form onSubmit={handleCollectPayment} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] flex items-center justify-between">
              <span className="font-semibold text-[#14142B]">{payInvoice.title}</span>
              <span className="font-mono font-bold text-[#F2545B]">
                Due: {formatCurrency(payInvoice.balanceDue)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#14142B] mb-1">Amount (INR) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={payInvoice.balanceDue}
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#14142B] mb-1">Payment Mode *</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl bg-white"
                >
                  <option value="UPI">UPI / QR</option>
                  <option value="CASH">Cash (Counter)</option>
                  <option value="CARD">Card</option>
                  <option value="NET_BANKING">Net Banking</option>
                  <option value="CHEQUE">Cheque / DD</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Transaction / Reference #</label>
              <input
                type="text"
                value={txnRef}
                onChange={(e) => setTxnRef(e.target.value)}
                className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEEF4]">
              <Button variant="ghost" size="sm" type="button" onClick={() => setPayInvoice(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" isLoading={isSubmitting}>
                Record Payment &amp; Generate Receipt
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Concession Modal */}
      <Modal
        isOpen={concessionModalOpen}
        onClose={() => setConcessionModalOpen(false)}
        title="Apply Fee Concession"
      >
        <form onSubmit={handleAddConcession} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Concession Type</label>
              <select
                value={concessionForm.concessionType}
                onChange={(e) => setConcessionForm((f) => ({ ...f, concessionType: e.target.value }))}
                className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl bg-white"
              >
                <option value="SCHOLARSHIP">Merit Scholarship</option>
                <option value="SIBLING">Sibling Concession</option>
                <option value="FINANCIAL_AID">Financial Aid</option>
                <option value="STAFF_WARD">Staff Ward</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Discount Type</label>
              <select
                value={concessionForm.discountType}
                onChange={(e) => setConcessionForm((f) => ({ ...f, discountType: e.target.value }))}
                className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl bg-white"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FIXED">Fixed Amount (INR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#14142B] mb-1">Discount Value *</label>
            <input
              type="number"
              required
              min={1}
              value={concessionForm.discountValue}
              onChange={(e) => setConcessionForm((f) => ({ ...f, discountValue: e.target.value }))}
              className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl font-mono font-bold"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#14142B] mb-1">Reason / Approval Note *</label>
            <input
              type="text"
              required
              value={concessionForm.reason}
              onChange={(e) => setConcessionForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full px-3 py-2 border border-[#ECEEF4] rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEEF4]">
            <Button variant="ghost" size="sm" type="button" onClick={() => setConcessionModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isSubmitting}>
              Apply Concession
            </Button>
          </div>
        </form>
      </Modal>

      {/* Printable Official Fee Receipt Modal */}
      <Modal
        isOpen={Boolean(latestReceipt)}
        onClose={() => setLatestReceipt(null)}
        title={`Official Fee Receipt · ${latestReceipt?.receiptNumber || ''}`}
      >
        {latestReceipt && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-2">
              <div className="flex items-center justify-between border-b border-[#ECEEF4] pb-2">
                <span className="font-bold text-[#14142B]">Receipt Number</span>
                <span className="font-mono font-bold text-[#F2545B]">{latestReceipt.receiptNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Amount Paid</span>
                <span className="font-mono font-bold text-[#16A34A] text-sm">
                  {formatCurrency(latestReceipt.amountPaid)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Payment Mode</span>
                <span className="font-semibold text-[#14142B]">{latestReceipt.paymentMode}</span>
              </div>
              {latestReceipt.transactionRef && (
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">Reference</span>
                  <span className="font-mono text-[#14142B]">{latestReceipt.transactionRef}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Date</span>
                <span className="text-[#14142B]">{formatDate(latestReceipt.paidAt || new Date().toISOString())}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()} leftIcon={<Printer className="w-3.5 h-3.5" />}>
                Print Receipt
              </Button>
              <Button variant="primary" size="sm" onClick={() => setLatestReceipt(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
