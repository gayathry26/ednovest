import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  Mail,
  Phone,
  Briefcase,
  Calendar,
  BookOpen,
  Clock,
  CreditCard,
  Building2,
} from 'lucide-react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { StatCard } from '@/components/ui/StatCard';
import { formatCurrency, formatDate } from '@/lib/formatters';

export default async function StaffDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'HR_MANAGEMENT')) redirect('/dashboard');

  const { id } = await params;

  const [teacher, staff] = await Promise.all([
    prisma.teacherProfile.findUnique({
      where: { id },
      include: {
        user: true,
        department: true,
        sections: { where: { isActive: true }, include: { class: true } },
        teacherAllocations: {
          include: { class: true, section: true, subject: true, academicYear: true },
          orderBy: { createdAt: 'desc' },
        },
        timetableEntries: {
          where: { timetable: { status: 'PUBLISHED' } },
          include: { subject: true, section: { include: { class: true } }, classroom: true },
          orderBy: [{ dayOfWeek: 'asc' }, { periodIndex: 'asc' }],
        },
        leaveRequests: { orderBy: { createdAt: 'desc' }, take: 8 },
        salarySlips: { orderBy: { createdAt: 'desc' }, take: 6 },
        attendanceRecords: { orderBy: { date: 'desc' }, take: 10 },
      },
    }),
    prisma.staffProfile.findUnique({
      where: { id },
      include: {
        user: true,
        department: true,
        leaveRequests: { orderBy: { createdAt: 'desc' }, take: 8 },
        salarySlips: { orderBy: { createdAt: 'desc' }, take: 6 },
        staffAttendance: { orderBy: { date: 'desc' }, take: 10 },
      },
    }),
  ]);

  const record = teacher || staff;
  if (!record) notFound();

  const isTeacher = Boolean(teacher);
  const fullName = `${record.user.firstName} ${record.user.lastName}`;
  const attendanceLogs = teacher ? teacher.attendanceRecords : staff?.staffAttendance || [];
  const publishedPeriods = teacher?.timetableEntries || [];
  const allocations = teacher?.teacherAllocations || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/hr"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Teachers &amp; HR
        </Link>
        <Badge variant={record.status === 'ACTIVE' ? 'success' : 'amber'}>{record.status}</Badge>
      </div>

      {/* Hero Profile Card */}
      <Card className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <Avatar name={fullName} size="xl" shape="rounded" status="online" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-bold text-[#14142B]">{fullName}</h1>
              <Badge variant="info" size="xs">{record.employeeCode}</Badge>
              <Badge variant="purple" size="xs">{isTeacher ? 'Faculty' : 'Staff'}</Badge>
            </div>
            <p className="text-sm text-[#6B7280] mt-0.5">
              {record.designation}
              {record.department ? ` · ${record.department.name}` : ''}
              {teacher?.specialization ? ` · ${teacher.specialization}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-[#6B7280]">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#F2545B]" /> {record.user.email}
              </span>
              {record.user.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#F2545B]" /> {record.user.phone}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#F2545B]" /> Joined{' '}
                {formatDate(record.joiningDate, 'dd MMM yyyy')}
              </span>
            </div>
          </div>
        </div>

        <div className="text-left md:text-right">
          <span className="text-xs text-[#6B7280] block">Monthly Basic Salary</span>
          <span className="text-2xl font-bold text-[#14142B] tabular-nums">
            {formatCurrency(record.basicSalary)}
          </span>
        </div>
      </Card>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Published Weekly Load"
          value={`${publishedPeriods.length} Periods`}
          subtitle={isTeacher ? `${allocations.length} subject allocation(s)` : 'Non-teaching staff'}
          icon={<Clock className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Attendance Logs"
          value={String(attendanceLogs.length)}
          subtitle="Recent recorded workdays"
          icon={<Briefcase className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Payslips Issued"
          value={String(record.salarySlips.length)}
          subtitle={`${record.leaveRequests.length} leave request(s) on file`}
          icon={<CreditCard className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Main Detail Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left 7 Cols: Subject Allocations & Published Teaching Periods */}
        <div className="xl:col-span-7 space-y-6">
          {isTeacher && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#F2545B]" />
                    <span>Class &amp; Subject Allocations</span>
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Authorized teaching assignments from Academics master data
                  </p>
                </div>
                <Link
                  href="/dashboard/academics"
                  className="text-xs font-semibold text-[#F2545B] hover:underline"
                >
                  Manage Allocations
                </Link>
              </div>

              {allocations.length === 0 ? (
                <p className="text-xs text-[#8E93A6] py-4">No subject allocations recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#F0F2F7] text-[#6B7280] font-semibold">
                      <tr>
                        <th className="pb-2.5 pr-3">Class &amp; Section</th>
                        <th className="pb-2.5 pr-3">Subject</th>
                        <th className="pb-2.5 pr-3">Role</th>
                        <th className="pb-2.5">Periods/Wk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F5F6FA]">
                      {allocations.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2.5 pr-3 font-semibold text-[#14142B]">
                            <Link
                              href={`/dashboard/academics/${a.classId}`}
                              className="hover:text-[#F2545B] transition-colors"
                            >
                              {a.class.name} – Sec {a.section.name}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-3 text-[#334155]">{a.subject?.name || 'General'}</td>
                          <td className="py-2.5 pr-3">
                            <Badge variant="info" size="xs">{a.role.replace(/_/g, ' ')}</Badge>
                          </td>
                          <td className="py-2.5 font-bold text-[#14142B] tabular-nums">
                            {a.periodsPerWeek}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {isTeacher && (
            <Card className="p-6 space-y-4">
              <h2 className="text-[18px] font-semibold text-[#14142B]">
                Published Teaching Schedule ({publishedPeriods.length} slots)
              </h2>
              {publishedPeriods.length === 0 ? (
                <p className="text-xs text-[#8E93A6] py-4">
                  No published timetable periods assigned to this teacher yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {publishedPeriods.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-3 rounded-2xl bg-[#F8F9FC] border border-[rgba(20,20,43,0.04)] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#14142B]">
                          {slot.dayOfWeek} · P{slot.periodIndex}
                        </span>
                        <span className="text-[11px] text-[#6B7280] tabular-nums">
                          {slot.startTime}–{slot.endTime}
                        </span>
                      </div>
                      <p className="font-semibold text-[#F2545B]">{slot.subject.name}</p>
                      <p className="text-[11px] text-[#6B7280]">
                        {slot.section.class.name} – Sec {slot.section.name} ·{' '}
                        {slot.classroom?.roomNumber || slot.roomNumber || 'Room TBA'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right 5 Cols: Leave Requests & Salary Slips */}
        <div className="xl:col-span-5 space-y-6">
          <Card className="p-6 space-y-3.5">
            <h2 className="text-[18px] font-semibold text-[#14142B]">Recent Leave History</h2>
            {record.leaveRequests.length === 0 ? (
              <p className="text-xs text-[#8E93A6] py-3">No leave requests submitted.</p>
            ) : (
              <div className="divide-y divide-[#F0F2F7] text-xs">
                {record.leaveRequests.map((lv) => (
                  <div key={lv.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#14142B]">{lv.leaveType} Leave</p>
                      <p className="text-[11px] text-[#6B7280]">
                        {formatDate(lv.startDate, 'dd MMM')} – {formatDate(lv.endDate, 'dd MMM yyyy')}
                      </p>
                    </div>
                    <Badge
                      variant={
                        lv.status === 'APPROVED'
                          ? 'success'
                          : lv.status === 'REJECTED'
                          ? 'danger'
                          : 'amber'
                      }
                      size="xs"
                    >
                      {lv.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-3.5">
            <h2 className="text-[18px] font-semibold text-[#14142B]">Salary Slips</h2>
            {record.salarySlips.length === 0 ? (
              <p className="text-xs text-[#8E93A6] py-3">No salary slips generated yet.</p>
            ) : (
              <div className="divide-y divide-[#F0F2F7] text-xs">
                {record.salarySlips.map((slip) => (
                  <div key={slip.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#14142B]">{slip.month}</p>
                      <p className="text-[11px] text-[#6B7280]">
                        Basic {formatCurrency(slip.basicSalary)} · Deductions {formatCurrency(slip.deductions)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#14142B] tabular-nums">
                        {formatCurrency(slip.netSalary)}
                      </p>
                      <Badge variant={slip.status === 'PAID' ? 'success' : 'amber'} size="xs">
                        {slip.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {teacher && teacher.sections.length > 0 && (
            <Card className="p-6 space-y-3">
              <h2 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#F2545B]" />
                <span>Class Advisor Responsibility</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                {teacher.sections.map((sec) => (
                  <Link
                    key={sec.id}
                    href={`/dashboard/academics/${sec.classId}`}
                    className="px-3.5 py-2 rounded-xl bg-[#FFF0F1] text-[#F2545B] text-xs font-semibold hover:bg-[#FFE0E2] transition-colors"
                  >
                    {sec.class.name} – Section {sec.name}
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
