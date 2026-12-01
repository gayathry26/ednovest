'use client';

import React from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  BookOpen,
  DollarSign,
  Receipt,
  CalendarCheck,
  UserPlus,
  FileCheck2,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { TimetableGrid } from '@/components/ui/TimetableGrid';
import { DonutChart } from '@/components/ui/DonutChart';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { AssignmentsStatusPanel } from '@/components/dashboard/AssignmentsStatusPanel';
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { RoleDashboardCharts } from '@/app/dashboard/RoleDashboardCharts';

export interface AdminDashboardProps {
  totalStudents: number;
  totalStaff: number;
  totalTeachers: number;
  totalSubjects?: number;
  recentHomeworks?: any[];
  assignmentStats?: any;
  totalCollected: number;
  totalPending: number;
  totalExpenses: number;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  recentInvoices: any[];
  recentExams: any[];
  upcomingEvents: any[];
  announcements: any[];
  todayAttendance: any[];
}

export const AdminDashboardView: React.FC<AdminDashboardProps> = ({
  totalStudents,
  totalTeachers,
  totalSubjects = 0,
  recentHomeworks = [],
  assignmentStats,
  totalCollected,
  totalPending,
  totalExpenses,
  presentCount,
  absentCount,
  leaveCount,
  recentInvoices,
  upcomingEvents,
  announcements,
}) => {
  const totalMarked = presentCount + absentCount + leaveCount;
  const attendanceRate = totalMarked > 0 ? Math.round((presentCount / totalMarked) * 100) : 92;

  const calendarEvents = upcomingEvents.map((ev) => ({
    id: ev.id,
    title: ev.title,
    date: ev.startDate || new Date().toISOString(),
    time: formatDate(ev.startDate, 'dd MMM'),
    duration: '45m',
  }));

  return (
    <div className="space-y-6">
      {/* ROW 1: 3 Equal-Width Stat Cards (~96px height, pastel icon tiles, secondary line & sparkline) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Total Students"
          value={totalStudents.toLocaleString()}
          subtitle="Enrolled across active classes"
          trend={{ value: '+4%', isPositive: true }}
          sparkline={[6, 7, 8, 8, 9, 10]}
          icon={<GraduationCap className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Total Teachers"
          value={totalTeachers.toLocaleString()}
          subtitle="Active faculty on payroll"
          trend={{ value: '100%', isPositive: true }}
          sparkline={[3, 3, 4, 4, 4, 4]}
          icon={<Users className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Total Subjects"
          value={totalSubjects.toLocaleString()}
          subtitle="Mapped to class curriculum"
          sparkline={[5, 6, 6, 7, 8, Math.max(8, totalSubjects)]}
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* ROW 2: Balanced 8-Col Timetable + 4-Col Stacked Assignments & Status (Equal Height) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <TimetableGrid actionHref="/dashboard/timetable" />
        </div>
        <div className="xl:col-span-4">
          <AssignmentsStatusPanel recentHomeworks={recentHomeworks} assignmentStats={assignmentStats} />
        </div>
      </div>

      {/* ROW 3: Equal-Height 4 + 4 + 4 Grid (Calendar | Attendance Donut | Announcements) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-4">
          <CalendarWidget compact events={calendarEvents} />
        </div>
        <div className="xl:col-span-4">
          <DonutChart
            title="Attendance"
            subtitle="Campus roll call rate"
            presentPct={attendanceRate}
            absentPct={100 - attendanceRate}
            presentCount={presentCount}
            absentCount={absentCount}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Quick Actions & Fee Snapshot Bar */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/dashboard/students?action=new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_4px_14px_rgba(242,84,91,0.28)] transition-all"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Enroll Student</span>
          </Link>
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#E6F8FA] text-[#14142B] hover:text-[#0E7490] text-xs font-semibold transition-all"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-[#0E7490]" />
            <span>Mark Attendance</span>
          </Link>
          <Link
            href="/dashboard/fees?action=collect"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#E7F8EE] text-[#14142B] hover:text-[#15803D] text-xs font-semibold transition-all"
          >
            <DollarSign className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Collect Fee</span>
          </Link>
          <Link
            href="/dashboard/exams"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#F3EEFE] text-[#14142B] hover:text-[#6D28D9] text-xs font-semibold transition-all"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-[#6D28D9]" />
            <span>Examinations</span>
          </Link>
        </div>

        <div className="flex items-center gap-5 text-xs text-[#6B7280]">
          <span>
            Collected:{' '}
            <strong className="text-[#14142B] font-bold tabular-nums">
              {formatCurrency(totalCollected)}
            </strong>
          </span>
          <span>
            Pending:{' '}
            <strong className="text-[#F2545B] font-bold tabular-nums">
              {formatCurrency(totalPending)}
            </strong>
          </span>
        </div>
      </Card>

      {/* Financial & Academic Analytics Charts */}
      <RoleDashboardCharts
        totalCollected={totalCollected}
        totalPending={totalPending}
        totalExpenses={totalExpenses}
        attendancePresent={presentCount}
        attendanceAbsent={absentCount}
        attendanceLeave={leaveCount}
      />

      {/* Recent Fee Invoices Table Card */}
      {recentInvoices.length > 0 && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] tracking-tight">
                Recent Fee Invoices
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Latest student fee transactions</p>
            </div>
            <Link
              href="/dashboard/fees"
              className="px-3.5 py-1.5 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-xs font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
            >
              View all
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#F0F2F7] text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider">
                <tr>
                  <th className="pb-3 pr-4">Invoice</th>
                  <th className="pb-3 pr-4">Student</th>
                  <th className="pb-3 pr-4">Amount</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F8]">
                {recentInvoices.slice(0, 5).map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#FAFBFD] transition-colors">
                    <td className="py-3 pr-4 font-semibold text-[#14142B] text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <Receipt className="w-3.5 h-3.5 text-[#F2545B]" />
                        {inv.invoiceNumber || inv.invoiceNo || inv.id.slice(0, 8)}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[#14142B] font-medium">
                      {inv.student?.user?.firstName} {inv.student?.user?.lastName}
                    </td>
                    <td className="py-3 pr-4 font-bold text-[#14142B] tabular-nums">
                      {formatCurrency(inv.totalAmount || 0)}
                    </td>
                    <td className="py-3">
                      <Badge
                        variant={
                          inv.status === 'PAID'
                            ? 'success'
                            : inv.status === 'OVERDUE'
                            ? 'danger'
                            : 'pending'
                        }
                        size="xs"
                      >
                        {inv.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
