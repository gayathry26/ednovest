'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  QrCode,
  Repeat,
  Landmark,
  Download,
  Plus,
  Sparkles,
  BookOpen,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { exportToCSV } from '@/lib/export';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { FORM_STYLES } from '@/lib/designSystem';

export const FeesV2Client: React.FC<{ userRole?: string }> = ({ userRole = 'SCHOOL_ADMIN' }) => {
  const canMutateFees = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'].includes(userRole);
  const [activeTab, setActiveTab] = useState('gateway');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({
    mandates: [],
    lateRules: [],
    instantCharges: [],
    cheques: [],
    receiptSeries: [],
    advances: [],
    invoices: [],
    dayBook: [],
    cashBook: [],
    tallyRows: [],
  });

  // Modals
  const [payModal, setPayModal] = useState<any | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI' | 'CARD' | 'NETBANKING' | 'QR'>('UPI');
  const [payAmount, setPayAmount] = useState('');
  const [qrResult, setQrResult] = useState<string | null>(null);

  const [mandateModal, setMandateModal] = useState(false);
  const [chequeModal, setChequeModal] = useState(false);
  const [instantModal, setInstantModal] = useState(false);
  const [advanceModal, setAdvanceModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [mandateForm, setMandateForm] = useState({
    studentName: '',
    parentName: '',
    mandateType: 'UPI_AUTOPAY',
    handleOrBank: '',
    maxAmount: '25000',
    frequency: 'QUARTERLY',
  });

  const [chequeForm, setChequeForm] = useState({
    instrumentNo: '',
    instrumentType: 'CHEQUE',
    bankName: 'HDFC Bank',
    studentName: '',
    invoiceNumber: '',
    amount: '',
  });

  const [instantForm, setInstantForm] = useState({
    title: '',
    category: 'EVENT',
    classScope: 'ALL',
    amount: '500',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });

  const [advanceForm, setAdvanceForm] = useState({
    studentName: '',
    admissionNo: '',
    amount: '10000',
    mode: 'UPI',
    notes: 'Term 3 Advance Credit',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/fees-v2');
      const json = await res.json();
      if (res.ok) setData(json);
    } catch {
      showToast('Failed to load Fees 2.0 ledger', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGatewayPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setSaving(true);
    try {
      const res = await fetch('/api/fees-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'INITIATE_GATEWAY_PAYMENT',
          invoiceId: payModal.id,
          amount: Number(payAmount || payModal.totalAmount - payModal.paidAmount),
          method: payMethod,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Payment failed');
      setQrResult(json.gateway?.qrPayload || null);
      showToast(`Captured via ${payMethod} • Receipt ${json.receipt.receiptNumber}`, 'success');
      setPayModal(null);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateMandate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/fees-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_MANDATE', ...mandateForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast('AutoPay / eNACH mandate registered', 'success');
      setMandateModal(false);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCheque = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/fees-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RECORD_CHEQUE_DD', ...chequeForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast('Cheque/DD recorded in clearing register', 'success');
      setChequeModal(false);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChequeStatus = async (id: string, status: string) => {
    try {
      const res = await fetch('/api/fees-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_CHEQUE_STATUS',
          id,
          status,
          bounceCharge: status === 'BOUNCED' ? 500 : 0,
        }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`Instrument marked ${status}`, status === 'BOUNCED' ? 'warning' : 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateInstant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/fees-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_INSTANT_FEE', ...instantForm }),
      });
      if (!res.ok) throw new Error('Could not create fee charge');
      showToast('Instant/One-time fee charge published', 'success');
      setInstantModal(false);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/fees-v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RECORD_ADVANCE', ...advanceForm }),
      });
      if (!res.ok) throw new Error('Could not record advance');
      showToast('Advance fee credit recorded', 'success');
      setAdvanceModal(false);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportTallyCsv = () => {
    exportToCSV(data.tallyRows || [], 'EDVONEST_Tally_Accounting_Vouchers');
    showToast(`Exported ${data.tallyRows?.length || 0} Tally vouchers to CSV`, 'success');
  };

  const invoiceCols: Column<any>[] = [
    { key: 'invoiceNumber', header: 'Invoice #' },
    {
      key: 'student',
      header: 'Student',
      render: (r) => `${r.student?.user?.firstName || ''} ${r.student?.user?.lastName || ''}`,
    },
    { key: 'title', header: 'Fee Head' },
    { key: 'totalAmount', header: 'Total', render: (r) => formatCurrency(r.totalAmount) },
    { key: 'paidAmount', header: 'Paid', render: (r) => formatCurrency(r.paidAmount) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.status === 'PAID' ? 'success' : r.status === 'OVERDUE' ? 'danger' : 'pending'} size="xs">
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'pay',
      header: 'Gateway Pay',
      sortable: false,
      render: (r) =>
        r.status !== 'PAID' && canMutateFees ? (
          <Button
            size="xs"
            variant="primary"
            leftIcon={<QrCode className="w-3 h-3" />}
            onClick={() => {
              setPayModal(r);
              setPayAmount(String(Math.max(0, r.totalAmount - r.paidAmount)));
            }}
          >
            UPI / QR / Card
          </Button>
        ) : (
          <Badge variant={r.status === 'PAID' ? 'success' : 'slate'} size="xs">
            {r.status === 'PAID' ? 'Settled' : 'View Only'}
          </Badge>
        ),
    },
  ];

  const mandateCols: Column<any>[] = [
    { key: 'mandateRef', header: 'Mandate Ref' },
    { key: 'studentName', header: 'Student' },
    { key: 'parentName', header: 'Parent' },
    { key: 'mandateType', header: 'Type', render: (r) => <Badge variant="cyan" size="xs">{r.mandateType}</Badge> },
    { key: 'handleOrBank', header: 'UPI / Bank Account' },
    { key: 'maxAmount', header: 'Max Limit', render: (r) => formatCurrency(r.maxAmount) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge variant={r.status === 'ACTIVE' ? 'success' : 'pending'} size="xs">{r.status}</Badge>,
    },
  ];

  const chequeCols: Column<any>[] = [
    { key: 'instrumentNo', header: 'Cheque / DD #' },
    { key: 'instrumentType', header: 'Type', render: (r) => <Badge variant="lavender" size="xs">{r.instrumentType}</Badge> },
    { key: 'bankName', header: 'Bank' },
    { key: 'studentName', header: 'Student' },
    { key: 'amount', header: 'Amount', render: (r) => formatCurrency(r.amount) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div>
          <Badge
            variant={r.status === 'CLEARED' ? 'success' : r.status === 'BOUNCED' ? 'danger' : 'pending'}
            size="xs"
          >
            {r.status}
          </Badge>
          {r.bounceCharge > 0 && (
            <p className="text-[11px] text-[#F2545B] mt-0.5">Bounce fee: {formatCurrency(r.bounceCharge)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'act',
      header: 'Clearing',
      sortable: false,
      render: (r) =>
        r.status !== 'CLEARED' && canMutateFees ? (
          <div className="flex items-center gap-1.5">
            <Button size="xs" variant="soft" onClick={() => handleChequeStatus(r.id, 'CLEARED')}>
              Clear
            </Button>
            {r.status !== 'BOUNCED' && (
              <Button size="xs" variant="outline" onClick={() => handleChequeStatus(r.id, 'BOUNCED')}>
                Bounce
              </Button>
            )}
          </div>
        ) : (
          <span className="text-xs text-[#A0A4B0]">{r.status === 'CLEARED' ? 'Done' : 'View Only'}</span>
        ),
    },
  ];

  const dayBookCols: Column<any>[] = [
    { key: 'receiptNumber', header: 'Receipt #' },
    { key: 'paymentDate', header: 'Date', render: (r) => formatDate(r.paymentDate, 'dd MMM yyyy') },
    { key: 'studentName', header: 'Student' },
    { key: 'invoiceTitle', header: 'Fee Head' },
    { key: 'paymentMode', header: 'Mode', render: (r) => <Badge variant="cyan" size="xs">{r.paymentMode}</Badge> },
    { key: 'amountPaid', header: 'Amount', render: (r) => <strong>{formatCurrency(r.amountPaid)}</strong> },
  ];

  const bouncedCount = data.cheques.filter((c: any) => c.status === 'BOUNCED').length;
  const totalDayBook = data.dayBook.reduce((s: number, d: any) => s + (d.amountPaid || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Fees 2.0 &amp; Collections Suite</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            UPI/QR/Card payment gateway sandbox, AutoPay/eNACH mandates, cheque bounce register, instant fees, advance credits, Day-Book, Cash-Book, and Tally CSV export.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" leftIcon={<Download className="w-4 h-4 text-[#F2545B]" />} onClick={exportTallyCsv}>
            Tally Accounting CSV
          </Button>
          {canMutateFees && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setInstantModal(true)}>
              Instant Fee
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard compact title="Day-Book Collections" value={formatCurrency(totalDayBook)} icon={<Wallet className="w-6 h-6" />} variant="coral" />
        <StatCard compact title="Active AutoPay Mandates" value={data.mandates.filter((m: any) => m.status === 'ACTIVE').length} icon={<Repeat className="w-6 h-6" />} variant="coral" />
        <StatCard compact title="Bounced Cheques" value={bouncedCount} icon={<AlertTriangle className="w-6 h-6" />} variant="coral" />
      </div>

      {qrResult && (
        <Card className="p-4 bg-[#E6F8FA] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-xs text-[#0E7490]">
            <p className="font-bold">Latest UPI QR Payload Generated (Sandbox Adapter)</p>
            <p className="font-mono break-all mt-0.5">{qrResult}</p>
          </div>
          <Button size="xs" variant="outline" onClick={() => setQrResult(null)}>Dismiss</Button>
        </Card>
      )}

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'gateway', label: 'Online Gateway & Invoices', count: data.invoices.length, icon: <CreditCard className="w-4 h-4" /> },
          { id: 'mandates', label: 'UPI AutoPay / eNACH', count: data.mandates.length, icon: <Repeat className="w-4 h-4" /> },
          { id: 'cheques', label: 'Cheque & DD Clearing', count: data.cheques.length, icon: <Landmark className="w-4 h-4" /> },
          { id: 'instant', label: 'Instant Fees & Advances', count: data.instantCharges.length + data.advances.length, icon: <Sparkles className="w-4 h-4" /> },
          { id: 'daybook', label: 'Day-Book & Cash-Book', count: data.dayBook.length, icon: <BookOpen className="w-4 h-4" /> },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={6} />
      ) : activeTab === 'gateway' ? (
        <DataTable columns={invoiceCols} data={data.invoices} searchPlaceholder="Search student or invoice #..." exportFilename="fee_invoices_v2" />
      ) : activeTab === 'mandates' ? (
        <DataTable
          columns={mandateCols}
          data={data.mandates}
          searchPlaceholder="Search mandates..."
          exportFilename="autopay_mandates"
          actions={
            canMutateFees ? (
              <Button size="sm" onClick={() => setMandateModal(true)} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                New Mandate
              </Button>
            ) : undefined
          }
        />
      ) : activeTab === 'cheques' ? (
        <DataTable
          columns={chequeCols}
          data={data.cheques}
          searchPlaceholder="Search cheque/DD #, bank, student..."
          exportFilename="cheque_dd_register"
          actions={
            canMutateFees ? (
              <Button size="sm" onClick={() => setChequeModal(true)} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Record Cheque / DD
              </Button>
            ) : undefined
          }
        />
      ) : activeTab === 'instant' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14142B]">Instant / One-Time Fees</h3>
              {canMutateFees && (
                <Button size="xs" onClick={() => setInstantModal(true)}>+ Add Charge</Button>
              )}
            </div>
            <div className="space-y-2.5">
              {data.instantCharges.map((ch: any) => (
                <div key={ch.id} className="p-3.5 rounded-2xl bg-[#FAFBFD] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#14142B]">{ch.title}</p>
                    <p className="text-xs text-[#6B7280]">{ch.category} • Scope: {ch.classScope} • Due {formatDate(ch.dueDate, 'dd MMM')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#F2545B]">{formatCurrency(ch.amount)}</p>
                    <Badge variant="success" size="xs">{ch.paidCount} paid</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14142B]">Advance Payments &amp; Campus Series</h3>
              {canMutateFees && (
                <Button size="xs" variant="soft" onClick={() => setAdvanceModal(true)}>+ Record Advance</Button>
              )}
            </div>
            <div className="space-y-2.5">
              {data.advances.map((adv: any) => (
                <div key={adv.id} className="p-3.5 rounded-2xl bg-[#FAFBFD] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#14142B]">{adv.studentName}</p>
                    <p className="text-xs text-[#6B7280]">{adv.referenceNo} • {adv.mode} • {adv.notes || 'Advance credit'}</p>
                  </div>
                  <p className="text-sm font-bold text-[#15803D]">{formatCurrency(adv.remaining)} credit</p>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#F0F2F7] space-y-2">
              <p className="text-xs font-bold uppercase text-[#A0A4B0]">Receipt Series per Campus</p>
              {data.receiptSeries.map((rs: any) => (
                <div key={rs.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#F5F6FA]">
                  <span className="font-semibold text-[#14142B]">{rs.campusName}</span>
                  <span className="font-mono text-[#F2545B] font-bold">{rs.prefix}-{rs.nextNumber}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <DataTable
            columns={dayBookCols}
            data={data.dayBook}
            searchPlaceholder="Search Day-Book receipts..."
            exportFilename="school_day_book"
            actions={
              <Button size="sm" variant="outline" onClick={exportTallyCsv} leftIcon={<Download className="w-3.5 h-3.5" />}>
                Export Tally CSV
              </Button>
            }
          />
          <Card className="space-y-2">
            <h3 className="text-sm font-bold text-[#14142B]">Cash-Book Summary ({data.cashBook.length} Cash Receipts)</h3>
            <p className="text-xs text-[#6B7280]">
              Total Cash-in-Hand Counter Collection:{' '}
              <strong className="text-[#14142B]">
                {formatCurrency(data.cashBook.reduce((s: number, c: any) => s + (c.amountPaid || 0), 0))}
              </strong>
            </p>
          </Card>
        </div>
      )}

      {/* Gateway Payment Modal */}
      <Modal
        isOpen={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title="Collect via Payment Gateway (Sandbox)"
        subtitle={payModal ? `${payModal.invoiceNumber} — ${payModal.title}` : ''}
      >
        <form onSubmit={handleGatewayPay} className="space-y-4">
          <div>
            <label className={FORM_STYLES.label}>Payment Mode</label>
            <div className="grid grid-cols-4 gap-2">
              {(['UPI', 'QR', 'CARD', 'NETBANKING'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    payMethod === m ? 'bg-[#F2545B] text-white' : 'bg-[#F5F6FA] text-[#6B7280]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Amount (INR)</label>
            <input
              type="number"
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={FORM_STYLES.input}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayModal(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Capture Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Mandate Modal */}
      <Modal isOpen={mandateModal} onClose={() => setMandateModal(false)} title="Register UPI AutoPay / eNACH Mandate">
        <form onSubmit={handleCreateMandate} className="space-y-3">
          <input placeholder="Student Name *" value={mandateForm.studentName} onChange={(e) => setMandateForm({ ...mandateForm, studentName: e.target.value })} className={FORM_STYLES.input} required />
          <input placeholder="Parent Name *" value={mandateForm.parentName} onChange={(e) => setMandateForm({ ...mandateForm, parentName: e.target.value })} className={FORM_STYLES.input} required />
          <div className="grid grid-cols-2 gap-3">
            <select value={mandateForm.mandateType} onChange={(e) => setMandateForm({ ...mandateForm, mandateType: e.target.value })} className={FORM_STYLES.select}>
              <option value="UPI_AUTOPAY">UPI AutoPay</option>
              <option value="ENACH">eNACH Bank Mandate</option>
            </select>
            <input type="number" placeholder="Max Amount" value={mandateForm.maxAmount} onChange={(e) => setMandateForm({ ...mandateForm, maxAmount: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <input placeholder="UPI Handle or Bank Account (e.g. parent@okhdfcbank) *" value={mandateForm.handleOrBank} onChange={(e) => setMandateForm({ ...mandateForm, handleOrBank: e.target.value })} className={FORM_STYLES.input} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMandateModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Register Mandate</Button>
          </div>
        </form>
      </Modal>

      {/* Cheque/DD Modal */}
      <Modal isOpen={chequeModal} onClose={() => setChequeModal(false)} title="Record Cheque / Demand Draft">
        <form onSubmit={handleCreateCheque} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Cheque / DD Number *" value={chequeForm.instrumentNo} onChange={(e) => setChequeForm({ ...chequeForm, instrumentNo: e.target.value })} className={FORM_STYLES.input} required />
            <select value={chequeForm.instrumentType} onChange={(e) => setChequeForm({ ...chequeForm, instrumentType: e.target.value })} className={FORM_STYLES.select}>
              <option value="CHEQUE">Cheque</option>
              <option value="DD">Demand Draft (DD)</option>
            </select>
          </div>
          <input placeholder="Issuing Bank *" value={chequeForm.bankName} onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })} className={FORM_STYLES.input} required />
          <input placeholder="Student Name *" value={chequeForm.studentName} onChange={(e) => setChequeForm({ ...chequeForm, studentName: e.target.value })} className={FORM_STYLES.input} required />
          <input type="number" placeholder="Amount (INR) *" value={chequeForm.amount} onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })} className={FORM_STYLES.input} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setChequeModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save Instrument</Button>
          </div>
        </form>
      </Modal>

      {/* Instant Fee Modal */}
      <Modal isOpen={instantModal} onClose={() => setInstantModal(false)} title="Create Instant / One-Time Fee">
        <form onSubmit={handleCreateInstant} className="space-y-3">
          <input placeholder="Charge Title (e.g. Annual Day Costume / Relief Fund) *" value={instantForm.title} onChange={(e) => setInstantForm({ ...instantForm, title: e.target.value })} className={FORM_STYLES.input} required />
          <div className="grid grid-cols-2 gap-3">
            <select value={instantForm.category} onChange={(e) => setInstantForm({ ...instantForm, category: e.target.value })} className={FORM_STYLES.select}>
              <option value="EVENT">School Event</option>
              <option value="RELIEF_FUND">Relief Fund</option>
              <option value="EXAM_EXTRA">Olympiad / Extra Exam</option>
            </select>
            <input type="number" placeholder="Amount *" value={instantForm.amount} onChange={(e) => setInstantForm({ ...instantForm, amount: e.target.value })} className={FORM_STYLES.input} required />
          </div>
          <input type="date" value={instantForm.dueDate} onChange={(e) => setInstantForm({ ...instantForm, dueDate: e.target.value })} className={FORM_STYLES.input} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInstantModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Publish Charge</Button>
          </div>
        </form>
      </Modal>

      {/* Advance Payment Modal */}
      <Modal isOpen={advanceModal} onClose={() => setAdvanceModal(false)} title="Record Student Advance Credit">
        <form onSubmit={handleRecordAdvance} className="space-y-3">
          <input placeholder="Student Name *" value={advanceForm.studentName} onChange={(e) => setAdvanceForm({ ...advanceForm, studentName: e.target.value })} className={FORM_STYLES.input} required />
          <input placeholder="Admission No" value={advanceForm.admissionNo} onChange={(e) => setAdvanceForm({ ...advanceForm, admissionNo: e.target.value })} className={FORM_STYLES.input} />
          <input type="number" placeholder="Advance Amount (INR) *" value={advanceForm.amount} onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })} className={FORM_STYLES.input} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAdvanceModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Record Advance</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
