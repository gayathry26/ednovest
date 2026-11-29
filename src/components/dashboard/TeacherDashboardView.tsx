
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
  ArrowRight,
  BookMarked,
  Sparkles,
  Users,
  CheckCircle2,
  PlusCircle,
  MessageSquare,
  GraduationCap,
  TrendingUp,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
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
      {/* Teacher Profile & Greeting Banner */}
      <div className="bg-gradient-to-r from-[#990000] to-[#171717] text-white rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            name="Teacher Faculty"
            size="xl"
            shape="rounded"
            status="online"
            className="ring-2 ring-white/30 shadow-md shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold">Faculty Teaching Cockpit</h2>
              <span className="text-xs bg-emerald-500/20 text-[#990000] px-2.5 py-0.5 rounded-full font-bold border border-emerald-400/30">
                Active Session
              </span>
            </div>
            <p className="text-sm text-[#FEF2F2] mt-0.5">
              Form Tutor • Class 10-A • Mathematics &amp; Science Department
            </p>
            <p className="text-xs text-[#FFFFFF] mt-0.5 font-medium">
              Academic Session 2026–2027 • CBSE Curriculum Grounded
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <span className="text-xs uppercase tracking-wider text-cyan-200 font-mono block">Today&apos;s Schedule</span>
          <span className="text-base font-bold text-white">4 Teaching Periods Allocated</span>
        </div>
      </div>

      {/* Class Advisor Cockpit: Displays personalized student roster, attendance rate, pending homework, and exams */}
      <ClassAdvisorCockpit />

      {/* 6 Teacher Core Metric KPI Cards as specified in ERP Directive */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <StatCard
          title="My Classes"
          value="4 Classes"
          subtitle="10-A, 9-B, 10-B, 11-A"
          icon={<BookOpen className="w-6 h-6" />}
          variant="red"
        />
        <StatCard
          title="Today's Timetable"
          value="4 Periods"
          subtitle="Next: 10:45 AM (Lab)"
          icon={<Clock className="w-6 h-6" />}
          variant="red"
        />
        <StatCard
          title="Attendance"
          value="42 / 45"
          subtitle="93.3% Present Today"
          icon={<CalendarCheck className="w-6 h-6" />}
          variant="red"
        />
        <StatCard
          title="Homework"
          value="8 Tasks"
          subtitle="3 Active Assignments"
          icon={<BookMarked className="w-6 h-6" />}
          variant="red"
        />
        <StatCard
          title="Pending Evaluations"
          value="18"
          subtitle="Assignments to grade"
          icon={<ClipboardList className="w-6 h-6" />}
          variant="amber"
        />
        <StatCard
          title="Student Performance"
          value="82.4%"
          subtitle="Class 10-A Term Avg"
          icon={<TrendingUp className="w-6 h-6" />}
          variant="red"
        />
      </div>

      {/* Teacher Quick Action Bar */}
      <div className="bg-white border border-[#EAEAEA] rounded-2xl p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-sm font-bold text-[#171717] uppercase tracking-wider">
            Teacher Everyday Workflows
          </h3>
          <span className="text-xs text-[#525252] font-semibold">Fast Action Bar</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link href="/dashboard/attendance">
            <Button variant="primary" size="md" className="w-full" leftIcon={<CalendarCheck className="w-4 h-4" />}>
              Mark Class Attendance
            </Button>
          </Link>
          <Link href="/dashboard/homework">
            <Button variant="outline" size="md" className="w-full" leftIcon={<BookMarked className="w-4 h-4" />}>
              Assign Homework
            </Button>
          </Link>
          <Link href="/dashboard/exams">
            <Button variant="outline" size="md" className="w-full" leftIcon={<FileCheck2 className="w-4 h-4" />}>
              Enter Exam Marks
            </Button>
          </Link>
          <Link href="/dashboard/lesson-plans">
            <Button variant="outline" size="md" className="w-full" leftIcon={<ClipboardList className="w-4 h-4" />}>
              Update Lesson Plan
            </Button>
          </Link>
        </div>
      </div>

      {/* Schedule Grid & Lesson Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Class Period Schedule */}
        <div className="lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#990000]" />
                <span>Today&apos;s Class Periods</span>
              </CardTitle>
              <Link href="/dashboard/timetable">
                <Button variant="ghost" size="xs">Full Timetable</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs bg-[#990000] text-white font-bold px-2.5 py-0.5 rounded-full">
                      08:30 – 09:15 AM
                    </span>
                    <Badge variant="green" size="sm">Current / Active</Badge>
                  </div>
                  <h4 className="text-sm font-bold text-[#171717] mt-1">Mathematics • Class 10-A</h4>
                  <p className="text-xs text-[#525252]">Room 1001 • Class Form Teacher</p>
                </div>
                <Link href="/dashboard/attendance">
                  <Button variant="success" size="sm">Mark Done</Button>
                </Link>
              </div>

              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <span className="text-xs bg-[#F1F5F7] text-[#525252] font-bold px-2.5 py-0.5 rounded-full">
                    10:15 – 11:00 AM
                  </span>
                  <h4 className="text-sm font-bold text-[#171717] mt-1">Algebraic Proofs • Class 9-B</h4>
                  <p className="text-xs text-[#525252]">Room 902 • Subject Teacher</p>
                </div>
                <Badge variant="slate" size="sm">Upcoming</Badge>
              </div>

              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <span className="text-xs bg-[#F1F5F7] text-[#525252] font-bold px-2.5 py-0.5 rounded-full">
                    11:30 – 12:15 PM
                  </span>
                  <h4 className="text-sm font-bold text-[#171717] mt-1">Trigonometry Lab • Class 10-B</h4>
                  <p className="text-xs text-[#525252]">Math Lab 2</p>
                </div>
                <Badge variant="slate" size="sm">Upcoming</Badge>
              </div>
            </div>
          </Card>
        </div>

        {/* Lesson Plan Progress & Syllabus Tracker */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-[#C00000]" />
                <span>Active Lesson Plans</span>
              </CardTitle>
              <Link href="/dashboard/lesson-plans">
                <Button variant="ghost" size="sm">All Plans</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3.5 text-sm">
              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#171717]">Class 10-A: Coordinate Geometry</span>
                  <span className="text-xs text-emerald-700 font-bold">85% Complete</span>
                </div>
                <div className="w-full bg-[#E5E5E5] h-2.5 rounded-full overflow-hidden">
                  <div className="bg-[#990000] h-full rounded-full" style={{ width: '85%' }} />
                </div>
                <p className="text-xs text-[#525252]">Next: Section Formula &amp; Distance Problems</p>
              </div>

              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#171717]">Class 9-B: Polynomials</span>
                  <span className="text-xs text-[#990000] font-bold">70% Complete</span>
                </div>
                <div className="w-full bg-[#E5E5E5] h-2.5 rounded-full overflow-hidden">
                  <div className="bg-[#990000] h-full rounded-full" style={{ width: '70%' }} />
                </div>
                <p className="text-xs text-[#525252]">Next: Remainder Theorem &amp; Factorization</p>
              </div>
            </div>
          </Card>

          {/* Student Alerts for Class 10-A */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>Student Watchlist (Class 10-A)</span>
              </CardTitle>
            </CardHeader>
            <div className="space-y-2.5 text-sm">
              <div className="p-3 bg-amber-50/50 border border-amber-100 rounded-xl flex items-center justify-between">
                <div>
                  <p className="font-bold text-[#171717]">Rohan Joshi (Roll #14)</p>
                  <p className="text-xs text-amber-800 mt-0.5">Missed 3 consecutive days without leave letter</p>
                </div>
                <Link href="/dashboard/students">
                  <Button variant="outline" size="sm">Call Parent</Button>
                </Link>
              </div>
              <div className="p-3 bg-amber-50/50 border border-amber-100 rounded-xl flex items-center justify-between">
                <div>
                  <p className="font-bold text-[#171717]">Sneha Patel (Roll #22)</p>
                  <p className="text-xs text-amber-800 mt-0.5">2 Homework assignments unsubmitted</p>
                </div>
                <Link href="/dashboard/homework">
                  <Button variant="outline" size="sm">Remind</Button>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Upcoming Exams & School Notices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#990000]" />
              <span>Upcoming Exams &amp; Marks Entry</span>
            </CardTitle>
            <Link href="/dashboard/exams">
              <Button variant="ghost" size="sm">All Exams</Button>
            </Link>
          </CardHeader>
          <div className="space-y-3">
            {recentExams.map((ex) => (
              <div key={ex.id} className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-sm">
                <div>
                  <h4 className="font-bold text-[#171717]">{ex.name}</h4>
                  <p className="text-xs text-[#525252] mt-0.5">
                    {formatDate(ex.startDate)} to {formatDate(ex.endDate)}
                  </p>
                </div>
                <Badge variant={ex.isLocked ? 'rose' : 'green'} size="sm">
                  {ex.isLocked ? 'Locked' : 'Marks Entry Open'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[#990000]" />
              <span>Staff &amp; Campus Notices</span>
            </CardTitle>
            <Link href="/dashboard/communication">
              <Button variant="ghost" size="sm">Notices</Button>
            </Link>
          </CardHeader>
          <div className="space-y-3">
            {announcements.slice(0, 3).map((ann) => (
              <div key={ann.id} className="p-3 bg-[#F5F5F5] rounded-xl border border-[#E5E5E5] text-sm">
                <div className="flex items-center justify-between text-xs text-[#525252]">
                  <span className="font-bold text-[#990000]">{ann.targetAudience}</span>
                  <span className="font-medium">{formatDate(ann.publishedAt, 'dd MMM')}</span>
                </div>
                <p className="font-bold text-[#171717] mt-1">{ann.title}</p>
                <p className="text-xs text-[#525252] mt-0.5 line-clamp-1">{ann.content}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

