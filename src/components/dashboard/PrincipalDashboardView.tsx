'use client';

import React from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  BookOpen,
  Megaphone,
  ArrowRight,
  CalendarCheck,
  Award,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { TimetableGrid } from '@/components/ui/TimetableGrid';
import { DonutChart } from '@/components/ui/DonutChart';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { formatCurrency, formatDate } from '@/lib/formatters';

export interface PrincipalDashboardProps {
  totalStudents: number;
  totalTeachers: number;
  totalSubjects?: number;
  presentCount: number;
  absentCount: number;
  totalCollected: number;
  totalPending: number;
  recentExams: any[];
  upcomingEvents: any[];
  announcements: any[];
  recentHomeworks?: any[];
}

export const PrincipalDashboardView: React.FC<PrincipalDashboardProps> = ({
  totalStudents,
  totalTeachers,
  totalSubjects = 12,
  presentCount,
  absentCount,
  totalCollected,
  totalPending,
  recentExams,
  upcomingEvents,
  announcements,
  recentHomeworks = [],
}) => {
  const attendanceRate =
    presentCount + absentCount > 0
      ? Math.round((presentCount / (presentCount + absentCount)) * 100)
      : 92;

  const featuredAnnouncement = announcements[0] || {
    title: 'Academic Council Review — Term 2',
    content: 'Department heads are requested to review syllabus coverage before Friday.',
  };

  const statusItems =
    recentHomeworks.length > 0
      ? recentHomeworks.slice(0, 4).map((hw, idx) => ({
          id: hw.id,
          subject: hw.subject?.name || hw.title,
          dueLabel: `Due ${formatDate(hw.dueDate, 'dd MMM')}`,
          status: idx < 2 ? 'Yet to submit' : 'Submitted',
        }))
      : [
          { id: 'p1', subject: 'Social Science', dueLabel: 'Due 25 Dec', status: 'Yet to submit' },
          { id: 'p2', subject: 'Science', dueLabel: 'Due 28 Dec', status: 'Yet to submit' },
          { id: 'p3', subject: 'History', dueLabel: 'Submitted on 10 Dec', status: 'Submitted' },
          { id: 'p4', subject: 'English', dueLabel: 'Submitted on 12 Dec', status: 'Submitted' },
        ];

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Reference Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Total Students"
          value={totalStudents.toLocaleString()}
          icon={<GraduationCap className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Total Teachers"
          value={totalTeachers.toLocaleString()}
          icon={<Users className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Total Subjects"
          value={totalSubjects.toLocaleString()}
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
      </div>

      {/* Row 2 & 3: Timetable + Bottom Widgets | Right Assignments + Exams */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 flex flex-col gap-6">
          <TimetableGrid actionHref="/dashboard/timetable" />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1">
            <CalendarWidget
              compact
              events={upcomingEvents.map((e) => ({
                id: e.id,
                title: e.title,
                date: e.startDate || new Date().toISOString(),
                time: formatDate(e.startDate, 'dd MMM'),
                duration: '45 mins',
              }))}
            />

            <DonutChart
              title="Attendance"
              presentPct={attendanceRate}
              absentPct={100 - attendanceRate}
            />

            <Card className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="text-[15px] font-bold text-[#14142B]">Announcements</h3>
                  <Link
                    href="/dashboard/communication"
                    className="px-3 py-1 rounded-full border border-[#E2E5EE] text-[11px] font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
                  >
                    View all
                  </Link>
                </div>
                <div className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center mb-3">
                  <Megaphone className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <p className="text-[13px] font-bold text-[#14142B] leading-snug line-clamp-2">
                  {featuredAnnouncement.title}
                </p>
                <p className="text-xs text-[#A0A4B0] mt-2 leading-relaxed line-clamp-3">
                  {featuredAnnouncement.content}
                </p>
              </div>
              <Link
                href="/dashboard/communication"
                className="text-xs font-semibold text-[#F2545B] hover:underline inline-flex items-center gap-1"
              >
                <span>Open notices</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </Card>
          </div>
        </div>

        {/* Right Summary Card */}
        <Card className="xl:col-span-4 p-6 flex flex-col justify-between gap-6">
          <div>
            <h3 className="text-[16px] font-bold text-[#14142B] mb-4">Academic Overview</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Scheduled Exams</span>
                <span className="font-bold text-[#14142B]">{recentExams.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Fees Collected</span>
                <span className="font-bold text-[#22C55E]">{formatCurrency(totalCollected)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Pending Dues</span>
                <span className="font-bold text-[#F2545B]">{formatCurrency(totalPending)}</span>
              </div>
            </div>
          </div>

          <div className="border-t border-[#F0F2F7] pt-5 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-[#14142B]">Homework Status</h3>
              <Link
                href="/dashboard/homework"
                className="px-3 py-1 rounded-full border border-[#E2E5EE] text-[11px] font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
              >
                View all
              </Link>
            </div>
            <div className="space-y-3">
              {statusItems.map((item) => (
                <Link
                  key={item.id}
                  href="/dashboard/homework"
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FAFBFD] hover:bg-[#F5F6FA] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#14142B] truncate">{item.subject}</p>
                    <p className="text-[11px] text-[#A0A4B0] mt-0.5 truncate">{item.dueLabel}</p>
                  </div>
                  <Badge variant={item.status === 'Submitted' ? 'success' : 'pending'} size="xs">
                    {item.status}
                  </Badge>
                </Link>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#F0F2F7] flex items-center gap-2">
            <Link
              href="/dashboard/attendance"
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold transition-colors"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Attendance</span>
            </Link>
            <Link
              href="/dashboard/exams"
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
            >
              <Award className="w-3.5 h-3.5 text-[#F2545B]" />
              <span>Results</span>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};
