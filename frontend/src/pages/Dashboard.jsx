import {
  LayoutDashboard, Users, UserCog, GraduationCap, CalendarCheck, FileBadge, Wallet, AlertCircle,
  BookOpen, Layers, Receipt,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { PageHeader, StatCard, Spinner, Alert, DataTable, Badge, inr, fmtDate } from '../components/ui.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch('/dashboard');
  const role = user.role_code;

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const s = data.stats || {};

  if (role === 'ACCOUNTANT' || role === 'MD') {
    return (
      <>
        <PageHeader
          title={role === 'MD' ? 'Managing Director — Finance & Audit Overview' : 'Finance Dashboard'}
          subtitle={role === 'MD' ? 'Read-only executive monitoring of collections, dues, and Admin/Accountant activity' : 'Fee collection, dues, and recent receipts'}
          icon={Wallet}
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard index={0} label="Total Billed" value={inr(s.total_billed)} icon={Receipt} />
          <StatCard index={1} label="Collected" value={inr(s.total_collected)} icon={Wallet} tone="green" />
          <StatCard index={2} label="Pending Dues" value={inr(s.total_pending)} icon={AlertCircle} tone="amber" />
          <StatCard index={3} label="Invoices" value={`${s.paid_invoices || 0} paid / ${s.total_invoices || 0}`} icon={Layers} tone="blue" />
        </div>
        {role === 'MD' && (
          <div className="card mt-6">
            <div className="border-b border-line px-5 py-4 font-bold">Recent Admin & Accountant Audit Activity</div>
            <DataTable
              rows={data.recent_audits}
              rowKey="audit_id"
              empty="No finance audit events recorded yet."
              columns={[
                { key: 'audit_id', label: 'ID' },
                { key: 'created_at', label: 'Date', render: (r) => fmtDate(r.created_at) },
                { key: 'user_name', label: 'User', render: (r) => `${r.user_name} (${r.user_role})` },
                { key: 'action_type', label: 'Action', render: (r) => <Badge tone="coral">{r.action_type}</Badge> },
                { key: 'reason', label: 'Details' },
              ]}
            />
          </div>
        )}
        <div className="card mt-6">
          <div className="border-b border-line px-5 py-4 font-bold">Recent Payments</div>
          <DataTable
            rows={data.recent_payments}
            rowKey="payment_id"
            columns={[
              { key: 'receipt_number', label: 'Receipt' },
              { key: 'student_name', label: 'Student' },
              { key: 'admission_number', label: 'Admission No' },
              { key: 'amount_paid', label: 'Amount', render: (r) => inr(r.amount_paid) },
              { key: 'payment_mode', label: 'Mode' },
              { key: 'paid_at', label: 'Paid On', render: (r) => fmtDate(r.paid_at) },
            ]}
          />
        </div>
      </>
    );
  }

  if (role === 'FACULTY') {
    return (
      <>
        <PageHeader title="My Classroom" subtitle="Your assigned classes, sections, and subjects" icon={LayoutDashboard} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard index={0} label="Assigned Sections" value={s.assigned_sections} icon={Layers} />
          <StatCard index={1} label="Subjects" value={s.assigned_subjects} icon={BookOpen} tone="blue" />
          <StatCard index={2} label="My Students" value={s.assigned_students} icon={Users} tone="green" />
          <StatCard index={3} label="Homework Created" value={s.homework_created} icon={FileBadge} tone="violet" />
        </div>
        <div className="card mt-6">
          <div className="border-b border-line px-5 py-4 font-bold">My Allocations</div>
          <DataTable
            rows={data.assignments}
            rowKey="assignment_id"
            empty="No classes are currently assigned to you."
            columns={[
              { key: 'class_name', label: 'Class' },
              { key: 'section_name', label: 'Section' },
              { key: 'subject_name', label: 'Subject' },
              { key: 'assignment_role', label: 'Role', render: (r) => <Badge tone="coral">{r.assignment_role}</Badge> },
              { key: 'periods_per_week', label: 'Periods / week' },
            ]}
          />
        </div>
      </>
    );
  }

  // SUPER_ADMIN / SCHOOL_ADMIN / PRINCIPAL
  return (
    <>
      <PageHeader
        title={role === 'PRINCIPAL' ? 'Executive Overview' : 'School Dashboard'}
        subtitle="Live figures from the schoolerp database"
        icon={LayoutDashboard}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard index={0} label="Active Students" value={s.total_students} icon={Users} />
        <StatCard index={1} label="Faculty" value={s.total_faculty} icon={UserCog} tone="blue" />
        <StatCard index={2} label="Classes / Sections" value={`${s.total_classes} / ${s.total_sections}`} icon={GraduationCap} tone="violet" />
        <StatCard index={3} label="Attendance Rate" value={`${s.attendance_rate}%`} icon={CalendarCheck} tone="green" />
        <StatCard index={4} label="Examinations" value={s.total_examinations} icon={BookOpen} tone="amber" />
        <StatCard index={5} label="Published Report Cards" value={s.published_report_cards} icon={FileBadge} />
        <StatCard index={6} label="Fees Collected" value={inr(s.fee_collected)} icon={Wallet} tone="green" />
        <StatCard index={7} label="Fees Pending" value={inr(s.fee_pending)} icon={AlertCircle} tone="amber" />
      </div>
      <div className="card mt-6">
        <div className="border-b border-line px-5 py-4 font-bold">Recent Announcements</div>
        <DataTable
          rows={data.recent_announcements}
          rowKey="announcement_id"
          columns={[
            { key: 'title', label: 'Title' },
            { key: 'target_audience', label: 'Audience' },
            { key: 'priority', label: 'Priority', render: (r) => <Badge tone={r.priority === 'HIGH' ? 'red' : 'gray'}>{r.priority}</Badge> },
            { key: 'published_at', label: 'Published', render: (r) => fmtDate(r.published_at) },
          ]}
        />
      </div>
    </>
  );
}
