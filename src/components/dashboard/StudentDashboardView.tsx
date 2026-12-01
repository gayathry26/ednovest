'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarCheck, Award, BookOpen } from 'lucide-react';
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
  recentHomeworks?: any[];
  assignmentStats?: any;
  studyMaterialCount?: number;
}

function gradeForPct(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  return pct >= 33 ? 'D' : 'E';
}

export const StudentDashboardView: React.FC<StudentDashboardProps> = ({
  studentData,
  announcements,
  recentHomeworks = [],
  assignmentStats,
  studyMaterialCount = 0,
}) => {
  const enrollment = studentData?.enrollments?.[0];
  const classLabel = enrollment
    ? `${enrollment.class?.name} – Section ${enrollment.section?.name}`
    : 'Unenrolled';

  const attendanceList = studentData?.attendance || [];
  const presentCnt = attendanceList.filter((a: any) => a.status === 'PRESENT').length;
  const absentCnt = attendanceList.filter((a: any) => a.status === 'ABSENT').length;
  const attendancePct =
    attendanceList.length > 0 ? Math.round((presentCnt / attendanceList.length) * 100) : 0;

  // Real average percentage from ExamMarkEntry records
  const marks = studentData?.markEntries || [];
  let avgPct = 0;
  if (marks.length > 0) {
    const sumPct = marks.reduce((acc: number, m: any) => {
      const obtained = (m.theoryMarks || 0) + (m.practicalMarks || 0) + (m.graceMarks || 0);
      const max = m.examSchedule?.maxMarks || 100;
      return acc + (max > 0 ? (obtained / max) * 100 : 0);
    }, 0);
    avgPct = Number((sumPct / marks.length).toFixed(1));
  }

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Live Student Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Attendance Rate"
          value={attendanceList.length > 0 ? `${attendancePct}%` : '—'}
          subtitle={`${classLabel} · ${presentCnt}/${attendanceList.length} days`}
          icon={<CalendarCheck className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Exam Performance"
          value={marks.length > 0 ? `${avgPct}%` : '—'}
          subtitle={marks.length > 0 ? `Grade ${gradeForPct(avgPct)} across ${marks.length} paper(s)` : 'No exam results published yet'}
          icon={<Award className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Study Materials"
          value={String(studyMaterialCount)}
          subtitle="Available syllabus notes & files"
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
          <AssignmentsStatusPanel
            recentHomeworks={recentHomeworks}
            assignmentStats={assignmentStats}
          />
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
            absentPct={attendanceList.length > 0 ? 100 - attendancePct : 0}
            presentCount={presentCnt}
            absentCount={absentCnt}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Student Profile Summary Strip */}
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
              {classLabel} · Admission #{studentData?.admissionNumber || '—'} · House:{' '}
              {studentData?.house || 'Assigned'}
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
