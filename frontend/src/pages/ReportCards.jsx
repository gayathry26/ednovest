import { useState } from 'react';
import { FileBadge, Download, Eye, Send, Wand2 } from 'lucide-react';
import api, { apiError, downloadPdf } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../navigation.js';
import { useFetch } from '../hooks/useFetch.js';
import ClassSectionPicker from '../components/ClassSectionPicker.jsx';
import { Alert, Badge, DataTable, Field, Modal, PageHeader, Select, Spinner, StatCard, statusTone } from '../components/ui.jsx';

export default function ReportCards() {
  const { user } = useAuth();
  const writable = canWrite(user.role_code, 'report_cards');
  const exams = useFetch('/examinations');
  const [examId, setExamId] = useState('');
  const [sel, setSel] = useState({ classId: '', sectionId: '' });
  const { data, loading, reload } = useFetch('/report-cards', { examination_id: examId || undefined, section_id: sel.sectionId || undefined });
  const [msg, setMsg] = useState({ ok: '', err: '' });
  const [viewId, setViewId] = useState(null);
  const detail = useFetch(viewId ? `/report-cards/${viewId}` : null);

  const rows = data?.data || [];
  const generate = async () => {
    try {
      const { data: res } = await api.post('/report-cards/generate', { examination_id: examId, section_id: sel.sectionId });
      setMsg({ ok: `Generated ${res.generated_count} report cards from marks entry`, err: '' });
      reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };
  const publish = async (id) => {
    try {
      await api.put(`/report-cards/${id}/publish`, { status: 'PUBLISHED' });
      reload();
    } catch (e) { setMsg({ ok: '', err: apiError(e) }); }
  };

  return (
    <>
      <PageHeader title="Report Cards" subtitle="Generated from Marks Entry — approve, publish, and download" icon={FileBadge} />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Report Cards" value={rows.length} />
        <StatCard label="Published" value={rows.filter((r) => r.status === 'PUBLISHED').length} tone="green" index={1} />
        <StatCard label="Awaiting Publish" value={rows.filter((r) => r.status !== 'PUBLISHED').length} tone="amber" index={2} />
        <StatCard label="Pass" value={rows.filter((r) => r.result_status === 'PASS').length} tone="blue" index={3} />
      </div>
      <div className="card mb-4 grid gap-3 p-4 md:grid-cols-4">
        <Field label="Examination"><Select value={examId} onChange={setExamId} options={exams.data?.data || []} valueKey="examination_id" labelKey="name" placeholder="All exams" /></Field>
        <ClassSectionPicker classId={sel.classId} sectionId={sel.sectionId} onChange={setSel} />
        {writable && (
          <div className="flex items-end"><button className="btn-primary w-full" disabled={!examId || !sel.sectionId} onClick={generate}><Wand2 size={16} /> Generate</button></div>
        )}
      </div>
      <Alert kind="success">{msg.ok}</Alert>
      <Alert>{msg.err}</Alert>
      <div className="card">
        <DataTable loading={loading} rows={rows} rowKey="report_card_id" columns={[
          { key: 'class_rank', label: 'Rank' },
          { key: 'admission_number', label: 'Admission No' },
          { key: 'student_name', label: 'Student', render: (r) => <span className="font-semibold">{r.student_name}</span> },
          { key: 'class_name', label: 'Class', render: (r) => `${r.class_name} - ${r.section_name}` },
          { key: 'exam_name', label: 'Exam' },
          { key: 'total', label: 'Total', render: (r) => `${r.total_obtained_marks} / ${r.total_max_marks}` },
          { key: 'percentage', label: '%', render: (r) => `${r.percentage}%` },
          { key: 'overall_grade', label: 'Grade' },
          { key: 'result_status', label: 'Result', render: (r) => <Badge tone={statusTone(r.result_status)}>{r.result_status}</Badge> },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          { key: 'a', label: '', render: (r) => (
            <div className="flex gap-1">
              <button className="btn-ghost !px-2 !py-1" onClick={() => setViewId(r.report_card_id)}><Eye size={14} /></button>
              <button className="btn-ghost !px-2 !py-1" onClick={() => downloadPdf(`/report-cards/${r.report_card_id}?format=pdf`, `ReportCard_${r.admission_number}.pdf`)}><Download size={14} /></button>
              {writable && r.status !== 'PUBLISHED' && <button className="btn-ghost !px-2 !py-1" onClick={() => publish(r.report_card_id)}><Send size={14} /></button>}
            </div>
          ) },
        ]} />
      </div>

      <Modal open={Boolean(viewId)} title="Student Result" onClose={() => setViewId(null)}>
        {detail.loading || !detail.data ? <Spinner /> : (
          <>
            <p className="mb-3 text-sm"><b>{detail.data.data.student_name}</b> — {detail.data.data.exam_name} ({detail.data.data.academic_year})</p>
            <DataTable rows={detail.data.data.subjects} rowKey="id" columns={[
              { key: 'subject_name', label: 'Subject' },
              { key: 'max_marks', label: 'Max' },
              { key: 'obtained_marks', label: 'Obtained' },
              { key: 'percentage', label: '%' },
              { key: 'grade', label: 'Grade' },
              { key: 'is_passed', label: 'Result', render: (r) => <Badge tone={r.is_passed ? 'green' : 'red'}>{r.is_passed ? 'PASS' : 'FAIL'}</Badge> },
            ]} />
          </>
        )}
      </Modal>
    </>
  );
}
