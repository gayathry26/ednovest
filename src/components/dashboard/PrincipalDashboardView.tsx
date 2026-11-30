'use client';

import React from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  CalendarCheck,
  FileCheck2,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Award,
  DollarSign,
  BarChart2,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/lib/formatters';

export interface PrincipalDashboardProps {
  totalStudents: number;
  totalTeachers: number;
  presentCount: number;
  absentCount: number;
  totalCollected: number;
  totalPending: number;
  recentExams: any[];
  upcomingEvents: any[];
  announcements: any[];
}

export const PrincipalDashboardView: React.FC<PrincipalDashboardProps> = ({
  totalStudents,
  totalTeachers,
  presentCount,
  absentCount,
  totalCollected,
  totalPending,
  recentExams,
  upcomingEvents,
}) => {
  const attendanceRate = totalStudents > 0 ? Math.round((presentCount / (presentCount + absentCount || 1)) * 100) : 94;

  return (
    <div className="space-y-6">
      {/* Principal Executive Briefing Banner */}
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-5 sm:p-6 rounded-2xl shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-200/80 dark:border-slate-800">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-xs font-semibold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/50">
              Executive Briefing
            </span>
            <span className="text-xs text-slate-500">• Session 2026–2027 • CBSE Affiliated</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-heading tracking-tight">
            Institutional Academics &amp; Campus Oversight
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
            Campus morning attendance is holding strong at <strong className="text-[#4F46E5] font-semibold">{attendanceRate}%</strong> with 45 active class registers verified and automated backups synced.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <Link href="/dashboard/academic-intelligence">
            <Button variant="primary" size="sm" className="bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-xs shadow-xs rounded-xl">
              Academic Intelligence
            </Button>
          </Link>
          <Link href="/dashboard/command-centre">
            <Button variant="outline" size="sm" className="bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 border-slate-200 dark:border-slate-700 font-semibold text-xs rounded-xl">
              Command HQ
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Core Executive Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Overall Attendance"
          value={`${attendanceRate}%`}
          subtitle="CBSE statutory compliance met"
          icon={<CalendarCheck className="w-5 h-5" />}
          variant="emerald"
          trend={{ value: '+1.4% vs last term', isPositive: true }}
        />
        <StatCard
          title="Syllabus Completion"
          value="82.4%"
          subtitle="Term 2 mid-point milestone"
          icon={<BookOpen className="w-5 h-5" />}
          variant="emerald"
          trend={{ value: 'On schedule', isPositive: true }}
        />
        <StatCard
          title="Academic Pass Index"
          value="96.2%"
          subtitle="Based on Term 1 outcomes"
          icon={<Award className="w-5 h-5" />}
          variant="teal"
          trend={{ value: '+2.1%', isPositive: true }}
        />
        <StatCard
          title="Fee Inflow Status"
          value={formatCurrency(totalCollected)}
          subtitle={`${formatCurrency(totalPending)} outstanding`}
          icon={<DollarSign className="w-5 h-5" />}
          variant="amber"
          trend={{ value: '82% collected', isPositive: true }}
        />
      </div>

      {/* Class-wise Performance & Syllabus Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Class-Wise Attendance & Readiness */}
        <div className="lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Class Attendance &amp; Academic Health</span>
              </CardTitle>
              <Link href="/dashboard/attendance">
                <Button variant="ghost" size="xs">View Matrix</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              {[
                { class: 'Class 10-A (Secondary)', attendance: 95, syllabus: 88, risk: 1, teacher: 'Mr. Vikram Verma' },
                { class: 'Class 10-B (Secondary)', attendance: 92, syllabus: 85, risk: 3, teacher: 'Ms. Sunita Rao' },
                { class: 'Class 9-A (Secondary)', attendance: 94, syllabus: 80, risk: 2, teacher: 'Mr. Rajesh Sharma' },
                { class: 'Class 12-Science (Senior)', attendance: 97, syllabus: 91, risk: 0, teacher: 'Dr. Sen Gupta' },
                { class: 'Class 12-Commerce (Senior)', attendance: 89, syllabus: 78, risk: 4, teacher: 'Mrs. Neha Mehta' },
              ].map((item, idx) => (
                <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{item.class}</span>
                      {item.risk > 0 && (
                        <span className="text-[11px] bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 px-1.5 py-0.2 rounded font-medium border border-rose-200 dark:border-rose-800">
                          {item.risk} At Risk
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500 mt-0.5">Advisor: {item.teacher}</p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="text-slate-400 text-[11px]">Attendance</span>
                      <p className="font-semibold text-emerald-600">{item.attendance}%</p>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 text-[11px]">Syllabus</span>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">{item.syllabus}%</p>
                    </div>
                    <Link href="/dashboard/academic-intelligence">
                      <Button variant="outline" size="xs">Audit</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Academic Risk Students & Action Items */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Intervention Watchlist</span>
              </CardTitle>
              <Badge variant="rose" size="xs">Priority</Badge>
            </CardHeader>
            <div className="space-y-2.5">
              {[
                { name: 'Karan Malhotra', class: 'Class 10-B', issue: 'Math score dropped to 38%', tag: 'Needs Remedial' },
                { name: 'Riya Singhania', class: 'Class 9-A', issue: 'Attendance 68% (< 75% CBSE)', tag: 'Parent Call' },
                { name: 'Devendra Patel', class: 'Class 12-Commerce', issue: 'Failed Unit Test 2 Accountancy', tag: 'Doubt Clearing' },
              ].map((student, idx) => (
                <div key={idx} className="p-3 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 rounded-lg flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{student.name}</p>
                    <p className="text-rose-700 dark:text-rose-400 font-medium mt-0.5">{student.issue}</p>
                    <p className="text-slate-500 mt-0.5">{student.class}</p>
                  </div>
                  <Badge variant="rose" size="xs">{student.tag}</Badge>
                </div>
              ))}
            </div>
          </Card>

          {/* Pending Executive Approvals */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>Pending Approvals</span>
              </CardTitle>
              <Badge variant="teal" size="xs">3 Pending</Badge>
            </CardHeader>
            <div className="space-y-2.5 text-xs">
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Staff Medical Leave (2 Days)</p>
                  <p className="text-slate-500 mt-0.5">Mrs. Anjali Rao • Biology Dept</p>
                </div>
                <Button variant="success" size="xs">Approve</Button>
              </div>
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Science Lab Reagents Purchase</p>
                  <p className="text-slate-500 mt-0.5">Voucher #VCH-2026-081 • ₹14,200</p>
                </div>
                <Button variant="success" size="xs">Approve</Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
