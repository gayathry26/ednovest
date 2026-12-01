'use client';

import React from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  Award,
  BookOpen,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { TimetableGrid } from '@/components/ui/TimetableGrid';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { DonutChart } from '@/components/ui/DonutChart';
import { AssignmentsStatusPanel } from '@/components/dashboard/AssignmentsStatusPanel';
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';

export interface StudentDashboardProps {
  studentData: any;
  announcements: any[];
}

export const StudentDashboardView: React.FC<StudentDashboardProps> = ({
  studentData,
  announcements,
}) => {
  const enrollment = studentData?.enrollments?.[0];
  const classLabel = enrollment
    ? `${enrollment.class?.name} – Section ${enrollment.section?.name}`
    : 'Class 10 – Section A';

  const attendanceList = studentData?.attendance || [];
  const presentCnt = attendanceList.filter((a: any) => a.status === 'PRESENT').length;
  const attendancePct =
    attendanceList.length > 0 ? Math.round((presentCnt / attendanceList.length) * 100) : 94;

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Student Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Attendance Rate"
          value={`${attendancePct}%`}
          subtitle={`${classLabel} · Exam Eligible`}
          trend={{ value: 'Good', isPositive: true }}
          icon={<CalendarCheck className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Term Performance"
          value="91.8%"
          subtitle="Grade A1 · Rank #4 in Class"
          icon={<Award className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Study Materials"
          value="14 Chapters"
          subtitle="Notes, worksheets & syllabus"
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Row 2: 8-Col Enrolled Class Published Timetable + 4-Col Assignments & Status */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <TimetableGrid actionHref="/dashboard/timetable" />
        </div>
        <div className="xl:col-span-4">
          <AssignmentsStatusPanel />
        </div>
      </div>

      {/* Row 3: Calendar | Attendance Donut | Announcements */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-4">
          <CalendarWidget compact />
        </div>
        <div className="xl:col-span-4">
          <DonutChart
            title="My Attendance"
            subtitle="Current academic term"
            presentPct={attendancePct}
            absentPct={100 - attendancePct}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Compact Student Profile Summary Strip */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Avatar
            name={`${studentData?.user?.firstName || 'Student'} ${studentData?.user?.lastName || ''}`}
            size="md"
            shape="rounded"
            status="online"
          />
          <div>
            <p className="text-[15px] font-bold text-[#14142B]">
              {studentData?.user?.firstName || 'Student'} {studentData?.user?.lastName || ''}
            </p>
            <p className="text-[12px] text-[#6B7280]">
              {classLabel} · Admission #{studentData?.admissionNumber || 'EDV-2023-0101'} · House:{' '}
              {studentData?.house || 'Sapphire'}
            </p>
          </div>
        </div>
        <Link
          href="/dashboard/portfolio"
          className="px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-xs font-semibold text-[#14142B] hover:text-[#F2545B] transition-colors"
        >
          View Student Portfolio &rarr;
        </Link>
      </Card>
    </div>
  );
};
