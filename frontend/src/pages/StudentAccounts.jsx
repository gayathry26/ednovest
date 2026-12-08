import { useState } from 'react';
import { Wallet, Eye, Download } from 'lucide-react';
import { downloadPdf } from '../api.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { PageHeader, DataTable, Badge, statusTone, Modal, Field, Alert, Spinner, inr, fmtDate } from '../components/ui.jsx';

export default function StudentAccounts() {
  const [filter, setFilter] = useState({ classId: '', sectionId: '' });
  const [search, setSearch] = useState('');
  const { data, loading, error } = useFetch('/student-accounts', {
    class_id: filter.classId || undefined,
    section_id: filter.sectionId || undefined,
    search: search || undefined,
  });
  const [ledgerId, setLedgerId] = useState(null);
  const ledger = useFetch(ledgerId ? `/student-accounts/${ledgerId}` : null);

  return (
    <>
      <PageHeader title="Student Accounts" subtitle="Fee-only financial ledger per student" icon={Wallet} />
      <Alert>{error}</Alert>
      <div className="card mb-4 grid gap-3 p-4 md:grid-cols-3">
        <ClassSectionPicker classId={filter.classId} sectionId={filter.sectionId} onChange={setFilter} />
        <Field label="Search"><input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or admission no." /></Field>
      </div>
      <div className="card">
        <DataTable
          loading={loading}
          rows={data?.data}
          rowKey="student_id"
          columns={[
            { key: 'admission_number', label: 'Admission No' },
            { key: 'full_name', label: 'Student', render: (r) => <span className="font-semibold">{r.full_name}</span> },
            { key: 'class_name', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
            { key: 'total_billed', label: 'Billed', render: (r) => inr(r.total_billed) },
            { key: 'total_paid', label: 'Paid', render: (r) => inr(r.total_paid) },
            { key: 'total_pending', label: 'Pending', render: (r) => <span className={r.total_pending > 0 ? 'font-bold text-coral' : ''}>{inr(r.total_pending)}</span> },
            { key: 'invoice_count', label: 'Invoices' },
            { key: 'a', label: '', render: (r) => <button className="btn-ghost !px-2 !py-1" onClick={() => setLedgerId(r.student_id)}><Eye size={14} /> Ledger</button> },
          ]}
        />
      </div>

      <Modal open={Boolean(ledgerId)} title="Fee Ledger" onClose={() => setLedgerId(null)}>
        {ledger.loading || !ledger.data ? <Spinner /> : (
          <div className="space-y-4">
            <p className="text-sm"><b>{ledger.data.data.student.full_name}</b> — {ledger.data.data.student.admission_number} ({ledger.data.data.student.class_name}-{ledger.data.data.student.section_name})</p>
            <DataTable
              rows={ledger.data.data.invoices}
              rowKey="fee_id"
              empty="No invoices"
              columns={[
                { key: 'invoice_number', label: 'Invoice' },
                { key: 'title', label: 'Title' },
                { key: 'total_amount', label: 'Total', render: (r) => inr(r.total_amount) },
                { key: 'balance_amount', label: 'Balance', render: (r) => inr(r.balance_amount) },
                { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
              ]}
            />
            <p className="font-bold">Payments</p>
            <DataTable
              rows={ledger.data.data.payments}
              rowKey="payment_id"
              empty="No payments yet"
              columns={[
                { key: 'receipt_number', label: 'Receipt' },
                { key: 'amount_paid', label: 'Amount', render: (r) => inr(r.amount_paid) },
                { key: 'payment_mode', label: 'Mode' },
                { key: 'paid_at', label: 'Date', render: (r) => fmtDate(r.paid_at) },
                { key: 'pdf', label: '', render: (r) => r.receipt_id && (
                  <button className="btn-ghost !px-2 !py-1" onClick={() => downloadPdf(`/fees/receipts/${r.receipt_id}/pdf`, `${r.receipt_number}.pdf`)}><Download size={14} /></button>
                ) },
              ]}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
