'use client';

import React from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  DollarSign,
  CalendarCheck,
  FileCheck2,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ClipboardList,
  Clock,
  TrendingUp,
  Receipt,
  UserPlus,
  AlertCircle,
  BookMarked,
  Sparkles,
  Calendar,
  MessageSquare,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { RoleDashboardCharts } from '@/app/dashboard/RoleDashboardCharts';
import { CampusArchitectureWidget } from '@/app/dashboard/CampusArchitectureWidget';

export interface AdminDashboardProps {
  totalStudents: number;
  totalStaff: number;
  totalTeachers: number;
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
  totalStaff,
  totalTeachers,
  totalCollected,
  totalPending,
  totalExpenses,
  presentCount,
  absentCount,
  leaveCount,
  recentInvoices,
  recentExams,
  upcomingEvents,
  announcements,
  todayAttendance,
}) => {
  const totalMarked = presentCount + absentCount + leaveCount;
  const attendanceRate = totalMarked > 0 ? Math.round((presentCount / totalMarked) * 100) : 94;

  return (
    <div className="space-y-6">
      {/* 1. 8 Core Vital Stat KPI Cards (Consistent height, 12px radius, soft shadow, hover lift) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Students"
          value={totalStudents.toLocaleString()}
          subtitle="LKG to Class 12 • Active Roster"
          icon={<GraduationCap className="w-5 h-5" />}
          variant="emerald"
          trend={{ value: '+4.2% vs last mo', isPositive: true }}
          sparkline={[1120, 1150, 1180, 1205, 1220, 1238, 1248]}
        />
        <StatCard
          title="Teaching Faculty"
          value={totalTeachers.toLocaleString()}
          subtitle={`${totalStaff} total campus staff`}
          icon={<Users className="w-5 h-5" />}
          variant="teal"
          trend={{ value: '+2 new onboarded', isPositive: true }}
          sparkline={[38, 40, 41, 41, 42, 43, 44]}
        />
        <StatCard
          title="Today's Attendance"
          value={`${attendanceRate}%`}
          subtitle={`${presentCount} Present • ${absentCount} Absent`}
          icon={<CalendarCheck className="w-5 h-5" />}
          variant="emerald"
          trend={{ value: '+1.8% vs yesterday', isPositive: true }}
          sparkline={[92, 93, 91, 95, 94, 96, 96.8]}
        />
        <StatCard
          title="Fee Collection"
          value={formatCurrency(totalCollected)}
          subtitle="Realized institutional receipts"
          icon={<DollarSign className="w-5 h-5" />}
          variant="emerald"
          trend={{ value: '+8.4% target', isPositive: true }}
          sparkline={[320000, 380000, 420000, 460000, 490000, 560000]}
        />
        <StatCard
          title="Pending Fees"
          value={formatCurrency(totalPending)}
          subtitle="Outstanding term balances"
          icon={<Receipt className="w-5 h-5" />}
          variant="amber"
          trend={{ value: '-3.2% recovery', isPositive: false }}
          sparkline={[180000, 165000, 158000, 152000, 148000]}
        />
        <StatCard
          title="Upcoming Assessments"
          value={recentExams.length.toString()}
          subtitle="Active term papers scheduled"
          icon={<FileCheck2 className="w-5 h-5" />}
          variant="violet"
          trend={{ value: 'Term 2 Active', isPositive: true }}
          sparkline={[2, 3, 3, 4, 4, 4, 4]}
        />
        <StatCard
          title="Recent Admissions"
          value="18"
          subtitle="New student registrations"
          icon={<UserPlus className="w-5 h-5" />}
          variant="sky"
          trend={{ value: '+18 seats filled', isPositive: true }}
          sparkline={[4, 6, 9, 12, 15, 17, 18]}
        />
        <StatCard
          title="Academic Performance"
          value="84.2%"
          subtitle="School Index (A1 Exemplary)"
          icon={<TrendingUp className="w-5 h-5" />}
          variant="teal"
          trend={{ value: '+2.4% avg mark', isPositive: true }}
          sparkline={[78, 80, 81, 82, 83, 84.2]}
        />
      </div>

      {/* 2. Fast Actions Bar: Pill buttons, first one solid primary forest green */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-soft">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white font-heading">
              Administrative Fast Actions
            </h3>
            <span className="text-xs text-slate-400 font-normal">• 1-Tap Workflows</span>
          </div>
          <span className="text-xs text-slate-400 font-medium">Quick Shortcuts</span>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          <Link href="/dashboard/students?action=new">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#065F46] hover:bg-[#044E39] text-white text-xs font-semibold shadow-xs transition-all whitespace-nowrap cursor-pointer active:scale-[0.99]">
              <UserPlus className="w-4 h-4" />
              <span>+ Enroll Student</span>
            </button>
          </Link>
          <Link href="/dashboard/attendance">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap cursor-pointer shadow-2xs">
              <CalendarCheck className="w-4 h-4 text-emerald-600" />
              <span>Mark Attendance</span>
            </button>
          </Link>
          <Link href="/dashboard/fees?action=collect">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap cursor-pointer shadow-2xs">
              <DollarSign className="w-4 h-4 text-emerald-700" />
              <span>Collect Fee</span>
            </button>
          </Link>
          <Link href="/dashboard/exams?action=new">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap cursor-pointer shadow-2xs">
              <FileCheck2 className="w-4 h-4 text-violet-600" />
              <span>New Assessment</span>
            </button>
          </Link>
          <Link href="/dashboard/communication?action=new">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap cursor-pointer shadow-2xs">
              <MessageSquare className="w-4 h-4 text-teal-600" />
              <span>Publish Circular</span>
            </button>
          </Link>
          <Link href="/dashboard/hr?action=new">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap cursor-pointer shadow-2xs">
              <Users className="w-4 h-4 text-sky-600" />
              <span>Add Faculty</span>
            </button>
          </Link>
        </div>
      </div>

      {/* 3. Recharts Visual Analytics Suite (Attendance trend, Fee collection vs pending, Wing performance, Funnel) */}
      <RoleDashboardCharts
        totalCollected={totalCollected}
        totalPending={totalPending}
        totalExpenses={totalExpenses}
        attendancePresent={presentCount}
        attendanceAbsent={absentCount}
        attendanceLeave={leaveCount}
      />

      {/* 4. Smart Ecosystem Hubs Widget */}
      <CampusArchitectureWidget />

      {/* 5. Three Side-by-Side Information Panels: Alerts, Activity, and Upcoming Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Panel 1: Alerts Needing Attention (4 cols) */}
        <div className="lg:col-span-4">
          <Card className="h-full flex flex-col justify-between">
            <div>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span>Needs Attention</span>
                </CardTitle>
                <Badge variant="amber" size="xs">4 Action Items</Badge>
              </CardHeader>

              <div className="space-y-3">
                <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 rounded-lg flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">12 students with low attendance</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Below 75% CBSE minimum</p>
                  </div>
                  <Link href="/dashboard/attendance?filter=absent">
                    <Button variant="outline" size="xs">Review</Button>
                  </Link>
                </div>

                <div className="p-3 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 rounded-lg flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">28 fee accounts overdue</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Term 2 tuition balance</p>
                  </div>
                  <Link href="/dashboard/fees?filter=pending">
                    <Button variant="outline" size="xs">Collect</Button>
                  </Link>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">3 teacher registers pending</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Class 8-B, 9-A, 11-Science</p>
                  </div>
                  <Link href="/dashboard/attendance">
                    <Button variant="outline" size="xs">Remind</Button>
                  </Link>
                </div>

                <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 rounded-lg flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">2 exam papers this week</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Mathematics & Physics Mocks</p>
                  </div>
                  <Link href="/dashboard/exams">
                    <Button variant="outline" size="xs">Date Sheet</Button>
                  </Link>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Panel 2: Recent Activity Ledger (4 cols) */}
        <div className="lg:col-span-4">
          <Card className="h-full flex flex-col justify-between">
            <div>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Recent Activity</span>
                </CardTitle>
                <Link href="/dashboard/audit-logs">
                  <Button variant="ghost" size="xs" rightIcon={<ArrowRight className="w-3 h-3" />}>
                    Audit Log
                  </Button>
                </Link>
              </CardHeader>

              <div className="space-y-3.5">
                <div className="flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">Student admission confirmed</p>
                    <p className="text-slate-500 mt-0.5 truncate">Aarav Verma enrolled in Class 10-A (#EDV-2026-0142)</p>
                  </div>
                  <span className="text-slate-400 shrink-0">10m ago</span>
                </div>

                <div className="flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">Fee counter payment receipt</p>
                    <p className="text-slate-500 mt-0.5 truncate">₹18,500 paid by cash for Diya Sharma (10-A)</p>
                  </div>
                  <span className="text-slate-400 shrink-0">28m ago</span>
                </div>

                <div className="flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-teal-500 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">Staff leave request approved</p>
                    <p className="text-slate-500 mt-0.5 truncate">Casual leave approved for Meenakshi Sundaram</p>
                  </div>
                  <span className="text-slate-400 shrink-0">1h ago</span>
                </div>

                <div className="flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">Bus route GPS deviation alert</p>
                    <p className="text-slate-500 mt-0.5 truncate">Route #4 delayed by 12 mins due to traffic</p>
                  </div>
                  <span className="text-slate-400 shrink-0">2h ago</span>
                </div>

                <div className="flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">Exam schedule published</p>
                    <p className="text-slate-500 mt-0.5 truncate">Term 2 Assessment Routine circulated to parents</p>
                  </div>
                  <span className="text-slate-400 shrink-0">3h ago</span>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Panel 3: Upcoming Events & Examinations (4 cols) */}
        <div className="lg:col-span-4">
          <Card className="h-full flex flex-col justify-between">
            <div>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Upcoming Events</span>
                </CardTitle>
                <Link href="/dashboard/events">
                  <Button variant="ghost" size="xs" rightIcon={<ArrowRight className="w-3 h-3" />}>
                    Calendar
                  </Button>
                </Link>
              </CardHeader>

              <div className="space-y-3">
                {upcomingEvents.length > 0 ? (
                  upcomingEvents.map((evt: any) => (
                    <div key={evt.id} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/50 flex flex-col items-center justify-center shrink-0 leading-none">
                        <span className="text-[10px] font-semibold uppercase">{new Date(evt.startDate).toLocaleString('en-US', { month: 'short' })}</span>
                        <span className="text-sm font-bold mt-0.5">{new Date(evt.startDate).getDate()}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{evt.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{evt.location || 'Main Campus Auditorium'}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50 flex flex-col items-center justify-center shrink-0 leading-none">
                        <span className="text-[10px] font-semibold uppercase">Dec</span>
                        <span className="text-sm font-bold mt-0.5">04</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">Term 2 Mathematics Examination</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Senior Wing Examination Hall</p>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/50 flex flex-col items-center justify-center shrink-0 leading-none">
                        <span className="text-[10px] font-semibold uppercase">Dec</span>
                        <span className="text-sm font-bold mt-0.5">10</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">Annual Science Exhibition</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Innovation & Robotics Lab</p>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 flex flex-col items-center justify-center shrink-0 leading-none">
                        <span className="text-[10px] font-semibold uppercase">Dec</span>
                        <span className="text-sm font-bold mt-0.5">16</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">Parent-Teacher Conference (PTM)</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Classrooms & Online Portal</p>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
