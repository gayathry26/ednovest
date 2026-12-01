'use client';

import React from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  BookOpen,
  CalendarCheck,
  Award,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { TimetableGrid } from '@/components/ui/TimetableGrid';
import { DonutChart } from '@/components/ui/DonutChart';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { AssignmentsStatusPanel } from '@/components/dashboard/AssignmentsStatusPanel';
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard';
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
  assignmentStats?: any;
}

export const PrincipalDashboardView: React.FC<PrincipalDashboardProps> = ({
  totalStudents,
  totalTeachers,
  totalSubjects = 0,
  presentCount,
  absentCount,
  totalCollected,
  totalPending,
  recentExams,
  upcomingEvents,
  announcements,
  recentHomeworks = [],
  assignmentStats,
}) => {
  const attendanceRate =
    presentCount + absentCount > 0
      ? Math.round((presentCount / (presentCount + absentCount)) * 100)
      : 92;

  const calendarEvents = upcomingEvents.map((e) => ({
    id: e.id,
    title: e.title,
    date: e.startDate || new Date().toISOString(),
    time: formatDate(e.startDate, 'dd MMM'),
    duration: '45m',
  }));

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Equal Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Total Students"
          value={totalStudents.toLocaleString()}
          subtitle="Active institutional strength"
          trend={{ value: '+4%', isPositive: true }}
          sparkline={[6, 7, 8, 8, 9, 10]}
          icon={<GraduationCap className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Total Teachers"
          value={totalTeachers.toLocaleString()}
          subtitle="Allocated across departments"
          sparkline={[3, 3, 4, 4, 4, 4]}
          icon={<Users className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Total Subjects"
          value={totalSubjects.toLocaleString()}
          subtitle={`${recentExams.length} active assessments`}
          sparkline={[5, 6, 6, 7, 8, Math.max(8, totalSubjects)]}
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Row 2: Balanced 8 + 4 Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <TimetableGrid actionHref="/dashboard/timetable" />
        </div>
        <div className="xl:col-span-4">
          <AssignmentsStatusPanel recentHomeworks={recentHomeworks} assignmentStats={assignmentStats} />
        </div>
      </div>

      {/* Row 3: 4 + 4 + 4 Grid (Calendar | Attendance | Announcements) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-4">
          <CalendarWidget compact events={calendarEvents} />
        </div>
        <div className="xl:col-span-4">
          <DonutChart
            title="Attendance"
            subtitle="Daily presence across campus"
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

      {/* Executive Summary Bar */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6 flex-wrap text-xs">
          <div>
            <span className="text-[#6B7280] block">Scheduled Exams</span>
            <strong className="text-[15px] font-bold text-[#14142B] tabular-nums">
              {recentExams.length}
            </strong>
          </div>
          <div>
            <span className="text-[#6B7280] block">Fees Collected</span>
            <strong className="text-[15px] font-bold text-[#16A34A] tabular-nums">
              {formatCurrency(totalCollected)}
            </strong>
          </div>
          <div>
            <span className="text-[#6B7280] block">Pending Dues</span>
            <strong className="text-[15px] font-bold text-[#F2545B] tabular-nums">
              {formatCurrency(totalPending)}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1.5 py-2 px-4 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_4px_14px_rgba(242,84,91,0.28)] transition-colors"
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>Attendance</span>
          </Link>
          <Link
            href="/dashboard/exams"
            className="inline-flex items-center gap-1.5 py-2 px-4 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
          >
            <Award className="w-3.5 h-3.5 text-[#F2545B]" />
            <span>Results</span>
          </Link>
        </div>
      </Card>
    </div>
  );
};
