'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CalendarCheck,
  ClipboardList,
  Clock,
  BookOpen,
  FileCheck2,
  Award,
  Sparkles,
  ArrowRight,
  BookMarked,
  Download,
  Search,
  CheckCircle2,
  BellRing,
  HelpCircle,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { formatDate } from '@/lib/formatters';

export interface StudentDashboardProps {
  studentData: any;
  announcements: any[];
}

export const StudentDashboardView: React.FC<StudentDashboardProps> = ({
  studentData,
  announcements,
}) => {
  const router = useRouter();
  const [aiDoubtQuery, setAiDoubtQuery] = useState('');

  const handleAskAi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDoubtQuery.trim()) return;
    router.push(`/dashboard/ai-learning?q=${encodeURIComponent(aiDoubtQuery)}`);
  };

  return (
    <div className="space-y-6">
      {/* Student Profile Card */}
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl p-5 sm:p-6 shadow-2xs border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
        <div className="flex items-center gap-3.5 md:col-span-2">
          <Avatar
            name={`${studentData?.user?.firstName || 'Student'} ${studentData?.user?.lastName || ''}`}
            size="xl"
            shape="rounded"
            status="online"
            className="ring-2 ring-indigo-100 dark:ring-indigo-900/50 shadow-xs shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold font-heading text-slate-900 dark:text-white">
                {studentData?.user?.firstName || 'Student'} {studentData?.user?.lastName || ''}
              </h2>
              <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-semibold border border-indigo-200/80 dark:border-indigo-800/50">
                Active
              </span>
            </div>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
              Admission #{studentData?.admissionNumber || 'EDV-2025-0101'} • Roll No: {studentData?.rollNumber || '01'}
            </p>
            <p className="text-sm text-[#4F46E5] dark:text-indigo-400 font-semibold mt-0.5">
              Class 10 - Section A • House: {studentData?.house || 'Emerald'}
            </p>
          </div>
        </div>

        <div className="bg-white/10 dark:bg-slate-800/60 p-3.5 rounded-xl border border-white/15">
          <p className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Attendance Rate</p>
          <p className="text-2xl font-bold font-heading text-white mt-0.5">94.2%</p>
          <p className="text-xs text-emerald-300">CBSE Board Exam Eligible</p>
        </div>

        <div className="bg-white/10 dark:bg-slate-800/60 p-3.5 rounded-xl border border-white/15">
          <p className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Academic Rank</p>
          <p className="text-2xl font-bold font-heading text-amber-300 mt-0.5">#4 in Class</p>
          <Link href="/dashboard/portfolio" className="text-xs text-teal-300 underline font-semibold inline-block mt-0.5">
            View Student Portfolio &rarr;
          </Link>
        </div>
      </div>

      {/* AI Study Assistant Quick Doubt Bar */}
      <div className="bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-emerald-50/70 dark:bg-slate-900 border border-emerald-100 dark:border-emerald-900/40 rounded-2xl p-4 sm:p-5 shadow-soft">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-heading">
              AI Study Assistant — Instant Doubt Solver
            </h3>
          </div>
          <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-800 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
            Powered by Gemini
          </span>
        </div>
        <form onSubmit={handleAskAi} className="flex gap-2">
          <input
            type="text"
            value={aiDoubtQuery}
            onChange={(e) => setAiDoubtQuery(e.target.value)}
            placeholder="Ask any math formula, physics theorem, English grammar question..."
            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
          <Button variant="primary" size="sm" type="submit" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
            Explain
          </Button>
        </form>
      </div>

      {/* 6 Core Student Metric Stat Cards as specified in ERP Directive */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
        <StatCard
          title="My Timetable"
          value="4 Periods"
          subtitle="Next: Algebra (08:30 AM)"
          icon={<Clock className="w-5 h-5" />}
          variant="emerald"
        />
        <StatCard
          title="Attendance"
          value="94.2%"
          subtitle="2 Absences this term"
          icon={<CalendarCheck className="w-5 h-5" />}
          variant="emerald"
        />
        <StatCard
          title="Homework"
          value="3 Tasks"
          subtitle="Next due: Tomorrow"
          icon={<ClipboardList className="w-5 h-5" />}
          variant="amber"
        />
        <StatCard
          title="Exam Schedule"
          value="2 Exams"
          subtitle="Mathematics this Friday"
          icon={<FileCheck2 className="w-5 h-5" />}
          variant="teal"
        />
        <StatCard
          title="Results"
          value="91.8% (A1)"
          subtitle="Term 1 Board Score"
          icon={<Award className="w-5 h-5" />}
          variant="violet"
        />
        <StatCard
          title="Study Materials"
          value="14 Chapters"
          subtitle="NCERT Notes &amp; Video Labs"
          icon={<BookOpen className="w-5 h-5" />}
          variant="sky"
        />
      </div>

      {/* Timetable & Homework List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Timetable */}
        <div className="lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Today&apos;s Class Schedule</span>
              </CardTitle>
              <Link href="/dashboard/timetable">
                <Button variant="ghost" size="xs">Weekly Grid</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              <div className="p-3.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="text-xs bg-[#065F46] text-white font-bold px-2.5 py-0.5 rounded-full">
                    08:30 – 09:15 AM
                  </span>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5">Mathematics (Algebra)</h4>
                  <p className="text-xs text-slate-500">Mr. Vikram Verma • Room 1001</p>
                </div>
                <Badge variant="green" size="sm">In Progress</Badge>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="text-xs bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-600">
                    09:15 – 10:00 AM
                  </span>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5">Physics Lab</h4>
                  <p className="text-xs text-slate-500">Dr. Sen Gupta • Science Wing</p>
                </div>
                <Badge variant="slate" size="sm">Next</Badge>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="text-xs bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-600">
                    10:15 – 11:00 AM
                  </span>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5">English Literature</h4>
                  <p className="text-xs text-slate-500">Ms. Shweta Kapoor • Room 1001</p>
                </div>
                <Badge variant="slate" size="sm">Upcoming</Badge>
              </div>
            </div>
          </Card>
        </div>

        {/* Pending Homework Assignments */}
        <div className="lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Homework &amp; Assignments</span>
              </CardTitle>
              <Link href="/dashboard/homework">
                <Button variant="ghost" size="sm">Submit Homework</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-slate-900 dark:text-slate-100">Quadratic Formula Exercises 4.2</h4>
                    <Badge variant="amber" size="sm">Due Tomorrow</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">Mathematics • Solve Q1 to Q10 in homework notebook</p>
                </div>
                <Link href="/dashboard/homework">
                  <Button variant="primary" size="sm">Submit</Button>
                </Link>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-slate-900 dark:text-slate-100">Light Ray Diagram Worksheet</h4>
                    <Badge variant="slate" size="sm">Due in 3 Days</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">Science • Complete diagrams for concave mirrors</p>
                </div>
                <Link href="/dashboard/homework">
                  <Button variant="outline" size="sm">View</Button>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* School Announcements */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>School Announcements</span>
          </CardTitle>
          <Link href="/dashboard/communication">
            <Button variant="ghost" size="sm">All Notices</Button>
          </Link>
        </CardHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {announcements.slice(0, 2).map((ann) => (
            <div key={ann.id} className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 text-sm">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">{ann.targetAudience}</span>
                <span>{formatDate(ann.publishedAt, 'dd MMM')}</span>
              </div>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mt-1 text-sm">{ann.title}</p>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 line-clamp-2">{ann.content}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

