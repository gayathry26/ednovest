'use client';

import React from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  ClipboardList,
  Clock,
  BookOpen,
  FileCheck2,
  AlertTriangle,
  BookMarked,
  CheckCircle2,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TeacherTimetableWidget } from '@/components/dashboard/TeacherTimetableWidget';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { DonutChart } from '@/components/ui/DonutChart';
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard';
import { ClassAdvisorCockpit } from '@/components/dashboard/ClassAdvisorCockpit';
import { formatDate } from '@/lib/formatters';

export interface TeacherDashboardProps {
  recentExams: any[];
  announcements: any[];
  teacherData?: {
    assignedClassesCount: number;
    lessonPlans: any[];
    presentCount: number;
    absentCount: number;
    pendingSubmissions: number;
    activeHomeworksCount: number;
    watchlist: Array<{ name: string; roll: string; className: string; absences: number }>;
  };
}

export const TeacherDashboardView: React.FC<TeacherDashboardProps> = ({
  recentExams,
  announcements,
  teacherData,
}) => {
  const assignedClasses = teacherData?.assignedClassesCount ?? 0;
  const presentCnt = teacherData?.presentCount ?? 0;
  const absentCnt = teacherData?.absentCount ?? 0;
  const totalMarked = presentCnt + absentCnt;
  const attendancePct = totalMarked > 0 ? Math.round((presentCnt / totalMarked) * 100) : 0;
  const lessonPlans = teacherData?.lessonPlans || [];
  const watchlist = teacherData?.watchlist || [];

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Live Faculty Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Teaching Sections"
          value={String(assignedClasses)}
          subtitle="Allocated active sections"
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Roll Call Attendance"
          value={totalMarked > 0 ? `${attendancePct}%` : '—'}
          subtitle={totalMarked > 0 ? `${presentCnt} of ${totalMarked} present` : 'No roll call marked yet'}
          icon={<CalendarCheck className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Active Homeworks"
          value={String(teacherData?.activeHomeworksCount ?? 0)}
          subtitle={`${teacherData?.pendingSubmissions ?? 0} pending evaluation`}
          icon={<ClipboardList className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Row 2: 8-Col Live Teacher Personal Timetable Widget + 4-Col Lesson Plans & Quick Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <TeacherTimetableWidget />
        </div>

        <div className="xl:col-span-4 flex flex-col gap-6">
          <Card hoverEffect className="p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight">
                  Lesson Plans
                </h3>
                <p className="text-[12px] text-[#6B7280] mt-0.5">Your active syllabus entries</p>
              </div>
              <Link
                href="/dashboard/lesson-plans"
                className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
              >
                View all
              </Link>
            </div>

            {lessonPlans.length === 0 ? (
              <p className="text-xs text-[#8E93A6] py-4 text-center">
                No lesson plans created yet.
              </p>
            ) : (
              <div className="space-y-3">
                {lessonPlans.slice(0, 2).map((lp: any) => {
                  const pct =
                    lp.completionStatus === 'COMPLETED'
                      ? 100
                      : lp.completionStatus === 'IN_PROGRESS'
                      ? 60
                      : 20;
                  return (
                    <div key={lp.id} className="p-3 rounded-2xl bg-[#F8F9FC] space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-semibold text-[#14142B] truncate">
                          {lp.class?.name}-{lp.section?.name}: {lp.topicTitle}
                        </span>
                        <span className="font-bold text-[#16A34A] tabular-nums shrink-0">{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                        <div className="h-full rounded-full bg-[#F2545B]" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[11px] text-[#8E93A6] truncate">
                        {lp.subject?.name} · {formatDate(lp.scheduledDate, 'dd MMM')}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card hoverEffect className="p-6 flex-1 flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight">
                Quick Actions
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Everyday classroom tasks</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link href="/dashboard/attendance">
                <Button variant="primary" size="sm" className="w-full" leftIcon={<CalendarCheck className="w-3.5 h-3.5" />}>
                  Attendance
                </Button>
              </Link>
              <Link href="/dashboard/homework">
                <Button variant="secondary" size="sm" className="w-full" leftIcon={<BookMarked className="w-3.5 h-3.5" />}>
                  Homework
                </Button>
              </Link>
              <Link href="/dashboard/exams">
                <Button variant="secondary" size="sm" className="w-full" leftIcon={<FileCheck2 className="w-3.5 h-3.5" />}>
                  Marks Entry
                </Button>
              </Link>
              <Link href="/dashboard/lesson-plans">
                <Button variant="secondary" size="sm" className="w-full" leftIcon={<Clock className="w-3.5 h-3.5" />}>
                  Syllabus
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>

      {/* Row 3: Calendar | Class Attendance Donut | Announcements */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-4">
          <CalendarWidget compact />
        </div>
        <div className="xl:col-span-4">
          <DonutChart
            title="Class Attendance"
            subtitle="Recent campus roll call"
            presentPct={attendancePct}
            absentPct={totalMarked > 0 ? 100 - attendancePct : 0}
            presentCount={presentCnt}
            absentCount={absentCnt}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Class Advisor Cockpit */}
      <ClassAdvisorCockpit />

      {/* Upcoming Exams & Live Absence Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B]">Upcoming Exams</h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Scheduled assessments &amp; mark entry</p>
            </div>
            <Link
              href="/dashboard/exams"
              className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B]"
            >
              View all
            </Link>
          </div>
          {recentExams.length === 0 ? (
            <p className="text-xs text-[#8E93A6] py-4 text-center">No exams scheduled.</p>
          ) : (
            <div className="divide-y divide-[#F0F2F7]">
              {recentExams.slice(0, 3).map((ex) => (
                <div key={ex.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#14142B] truncate">{ex.name}</p>
                    <p className="text-[11px] text-[#8E93A6] mt-0.5">
                      {formatDate(ex.startDate)} – {formatDate(ex.endDate)}
                    </p>
                  </div>
                  <Badge variant={ex.isLocked ? 'danger' : 'success'} size="xs">
                    {ex.isLocked ? 'Locked' : 'Open'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
                <span>Attendance Watchlist</span>
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Students with recent recorded absences</p>
            </div>
            <Link
              href="/dashboard/students"
              className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B]"
            >
              Roster
            </Link>
          </div>

          {watchlist.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <CheckCircle2 className="w-6 h-6 text-[#16A34A] mx-auto" />
              <p className="text-xs font-semibold text-[#14142B]">All students attending regularly</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {watchlist.map((item) => (
                <div key={item.roll} className="p-3 rounded-2xl bg-[#FEF9C3]/40 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#14142B] truncate">
                      {item.name} ({item.className})
                    </p>
                    <p className="text-[11px] text-[#854D0E] truncate mt-0.5">
                      {item.absences} recent absence{item.absences === 1 ? '' : 's'} logged
                    </p>
                  </div>
                  <Link href="/dashboard/attendance">
                    <Button variant="outline" size="sm">Review</Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
