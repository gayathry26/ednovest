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
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TimetableGrid } from '@/components/ui/TimetableGrid';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { DonutChart } from '@/components/ui/DonutChart';
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard';
import { ClassAdvisorCockpit } from '@/components/dashboard/ClassAdvisorCockpit';
import { formatDate } from '@/lib/formatters';

export interface TeacherDashboardProps {
  recentExams: any[];
  announcements: any[];
}

export const TeacherDashboardView: React.FC<TeacherDashboardProps> = ({
  recentExams,
  announcements,
}) => {
  return (
    <div className="space-y-6">
      {/* Row 1: 3 Core Faculty Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Teaching Classes"
          value="4 Classes"
          subtitle="Assigned active sections"
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Today's Attendance"
          value="93.3%"
          subtitle="42 of 45 students present"
          trend={{ value: '+1.2%', isPositive: true }}
          icon={<CalendarCheck className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Pending Evaluations"
          value="18"
          subtitle="8 homework tasks active"
          icon={<ClipboardList className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Row 2: 8-Col Live Teaching / Advisor Timetable + 4-Col Lesson Plans & Watchlist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <TimetableGrid actionHref="/dashboard/timetable" />
        </div>

        <div className="xl:col-span-4 flex flex-col gap-6">
          <Card hoverEffect className="p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight">
                  Lesson Plans
                </h3>
                <p className="text-[12px] text-[#6B7280] mt-0.5">Active chapter progress</p>
              </div>
              <Link
                href="/dashboard/lesson-plans"
                className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
              >
                View all
              </Link>
            </div>

            <div className="space-y-3">
              {[
                { label: 'Class 10-A: Coordinate Geometry', pct: 85, next: 'Section Formula' },
                { label: 'Class 9-B: Polynomials', pct: 70, next: 'Remainder Theorem' },
              ].map((lp) => (
                <div key={lp.label} className="p-3 rounded-2xl bg-[#F8F9FC] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-semibold text-[#14142B] truncate">{lp.label}</span>
                    <span className="font-bold text-[#16A34A] tabular-nums shrink-0">{lp.pct}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                    <div className="h-full rounded-full bg-[#F2545B]" style={{ width: `${lp.pct}%` }} />
                  </div>
                  <p className="text-[11px] text-[#8E93A6] truncate">Next: {lp.next}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card hoverEffect className="p-6 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight">
                  Quick Actions
                </h3>
                <p className="text-[12px] text-[#6B7280] mt-0.5">Everyday classroom tasks</p>
              </div>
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
            subtitle="Today's homeroom roll call"
            presentPct={93}
            absentPct={7}
            presentCount={42}
            absentCount={3}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Class Advisor Cockpit */}
      <ClassAdvisorCockpit />

      {/* Upcoming Exams & Student Watchlist */}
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
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
                <span>Student Watchlist</span>
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Attendance &amp; homework alerts</p>
            </div>
            <Link
              href="/dashboard/students"
              className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B]"
            >
              Roster
            </Link>
          </div>
          <div className="space-y-2.5">
            {[
              { name: 'Rohan Joshi (Roll #14)', note: 'Missed 3 consecutive days without leave note', href: '/dashboard/students', cta: 'Review' },
              { name: 'Sneha Patel (Roll #22)', note: '2 homework assignments pending submission', href: '/dashboard/homework', cta: 'Remind' },
            ].map((item) => (
              <div key={item.name} className="p-3 rounded-2xl bg-[#FEF9C3]/40 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#14142B] truncate">{item.name}</p>
                  <p className="text-[11px] text-[#854D0E] truncate mt-0.5">{item.note}</p>
                </div>
                <Link href={item.href}>
                  <Button variant="outline" size="sm">{item.cta}</Button>
                </Link>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
