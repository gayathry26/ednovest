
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
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <Avatar
            name="Teacher Faculty"
            size="xl"
            shape="rounded"
            status="online"
            className="ring-2 ring-indigo-100 dark:ring-indigo-900/50 shadow-xs shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold font-heading text-slate-900 dark:text-white">Faculty Teaching Cockpit</h2>
              <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-semibold border border-indigo-200/80 dark:border-indigo-800/50">
                Active Session
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Form Tutor • Class 10-A • Mathematics &amp; Science Department
            </p>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              Academic Session 2026–2027 • CBSE Curriculum Grounded
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">Today&apos;s Schedule</span>
          <span className="text-base font-bold text-[#4F46E5] dark:text-indigo-400">4 Teaching Periods Allocated</span>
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
          icon={<BookOpen className="w-5 h-5" />}
          variant="emerald"
        />
        <StatCard
          title="Today's Timetable"
          value="4 Periods"
          subtitle="Next: 10:45 AM (Lab)"
          icon={<Clock className="w-5 h-5" />}
          variant="teal"
        />
        <StatCard
          title="Attendance"
          value="42 / 45"
          subtitle="93.3% Present Today"
          icon={<CalendarCheck className="w-5 h-5" />}
          variant="emerald"
        />
        <StatCard
          title="Homework"
          value="8 Tasks"
          subtitle="3 Active Assignments"
          icon={<BookMarked className="w-5 h-5" />}
          variant="sky"
        />
        <StatCard
          title="Pending Evaluations"
          value="18"
          subtitle="Assignments to grade"
          icon={<ClipboardList className="w-5 h-5" />}
          variant="amber"
        />
        <StatCard
          title="Student Performance"
          value="82.4%"
          subtitle="Class 10-A Term Avg"
          icon={<TrendingUp className="w-5 h-5" />}
          variant="violet"
        />
      </div>

      {/* Teacher Quick Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-soft">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wider font-heading">
            Teacher Everyday Workflows
          </h3>
          <span className="text-xs text-slate-500 font-medium">Fast Action Bar</span>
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
                <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Today&apos;s Class Periods</span>
              </CardTitle>
              <Link href="/dashboard/timetable">
                <Button variant="ghost" size="xs">Full Timetable</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              <div className="p-3.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-xl flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs bg-[#065F46] text-white font-bold px-2.5 py-0.5 rounded-full">
                      08:30 – 09:15 AM
                    </span>
                    <Badge variant="green" size="sm">Current / Active</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">Mathematics • Class 10-A</h4>
                  <p className="text-xs text-slate-500">Room 1001 • Class Form Teacher</p>
                </div>
                <Link href="/dashboard/attendance">
                  <Button variant="primary" size="sm">Mark Done</Button>
                </Link>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <span className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-2.5 py-0.5 rounded-full">
                    10:15 – 11:00 AM
                  </span>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">Algebraic Proofs • Class 9-B</h4>
                  <p className="text-xs text-slate-500">Room 902 • Subject Teacher</p>
                </div>
                <Badge variant="slate" size="sm">Upcoming</Badge>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <span className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-2.5 py-0.5 rounded-full">
                    11:30 – 12:15 PM
                  </span>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">Trigonometry Lab • Class 10-B</h4>
                  <p className="text-xs text-slate-500">Math Lab 2</p>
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
                <ClipboardList className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>Active Lesson Plans</span>
              </CardTitle>
              <Link href="/dashboard/lesson-plans">
                <Button variant="ghost" size="sm">All Plans</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3.5 text-sm">
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Class 10-A: Coordinate Geometry</span>
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">85% Complete</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                  <div className="bg-[#065F46] h-full rounded-full" style={{ width: '85%' }} />
                </div>
                <p className="text-xs text-slate-500">Next: Section Formula &amp; Distance Problems</p>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Class 9-B: Polynomials</span>
                  <span className="text-xs text-teal-600 dark:text-teal-400 font-semibold">70% Complete</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                  <div className="bg-teal-600 h-full rounded-full" style={{ width: '70%' }} />
                </div>
                <p className="text-xs text-slate-500">Next: Remainder Theorem &amp; Factorization</p>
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
              <FileCheck2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <span>Upcoming Exams &amp; Marks Entry</span>
            </CardTitle>
            <Link href="/dashboard/exams">
              <Button variant="ghost" size="sm">All Exams</Button>
            </Link>
          </CardHeader>
          <div className="space-y-3">
            {recentExams.map((ex) => (
              <div key={ex.id} className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100">{ex.name}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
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
              <MessageSquare className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>Staff &amp; Campus Notices</span>
            </CardTitle>
            <Link href="/dashboard/communication">
              <Button variant="ghost" size="sm">Notices</Button>
            </Link>
          </CardHeader>
          <div className="space-y-3">
            {announcements.slice(0, 3).map((ann) => (
              <div key={ann.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 text-sm">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">{ann.targetAudience}</span>
                  <span className="font-medium">{formatDate(ann.publishedAt, 'dd MMM')}</span>
                </div>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-1">{ann.title}</p>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{ann.content}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

