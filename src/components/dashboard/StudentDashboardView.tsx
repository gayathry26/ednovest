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
      <div className="bg-[#990000] text-white rounded-2xl p-5 sm:p-6 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
        <div className="flex items-center gap-3.5 md:col-span-2">
          <Avatar
            name={`${studentData?.user?.firstName || 'Student'} ${studentData?.user?.lastName || ''}`}
            size="xl"
            shape="rounded"
            status="online"
            className="ring-2 ring-white/30 shadow-md shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold">
                {studentData?.user?.firstName || 'Student'} {studentData?.user?.lastName || ''}
              </h2>
              <span className="text-xs bg-emerald-500/20 text-white px-2.5 py-0.5 rounded-full font-bold border border-emerald-400/30">
                Active
              </span>
            </div>
            <p className="text-[13px] text-[#FEF2F2] mt-0.5">
              Admission #{studentData?.admissionNumber || 'EDV-2025-0101'} • Roll No: {studentData?.rollNumber || '01'}
            </p>
            <p className="text-sm text-white font-bold mt-0.5">
              Class 10 - Section A • House: {studentData?.house || 'Emerald'}
            </p>
          </div>
        </div>

        <div className="bg-white/10 p-3.5 rounded-xl border border-white/20">
          <p className="text-xs text-[#FEF2F2] uppercase tracking-wider font-semibold">Attendance Rate</p>
          <p className="text-2xl font-black text-white mt-0.5">94.2%</p>
          <p className="text-xs text-[#FEF2F2]">CBSE Board Exam Eligible</p>
        </div>

        <div className="bg-white/10 p-3.5 rounded-xl border border-white/20">
          <p className="text-xs text-[#FEF2F2] uppercase tracking-wider font-semibold">Academic Rank</p>
          <p className="text-2xl font-black text-[#FDE68A] mt-0.5">#4 in Class</p>
          <Link href="/dashboard/portfolio" className="text-xs text-white underline font-semibold inline-block mt-0.5">
            View Student Portfolio &rarr;
          </Link>
        </div>
      </div>

      {/* AI Study Assistant Quick Doubt Bar */}
      <div className="bg-gradient-to-r from-[#FEF2F2] via-[#FEF2F2] to-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 sm:p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#990000]" />
            <h3 className="text-sm font-bold text-[#171717]">
              AI Study Assistant — Instant Doubt Solver
            </h3>
          </div>
          <span className="text-xs font-bold text-[#990000] bg-white px-2.5 py-0.5 rounded-full border border-[#FECACA]">
            Powered by Gemini
          </span>
        </div>
        <form onSubmit={handleAskAi} className="flex gap-2">
          <input
            type="text"
            value={aiDoubtQuery}
            onChange={(e) => setAiDoubtQuery(e.target.value)}
            placeholder="Ask any math formula, physics theorem, English grammar question..."
            className="flex-1 bg-white border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm text-[#171717] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#990000]/20"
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
          variant="red"
        />
        <StatCard
          title="Attendance"
          value="94.2%"
          subtitle="2 Absences this term"
          icon={<CalendarCheck className="w-5 h-5" />}
          variant="red"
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
          variant="red"
        />
        <StatCard
          title="Results"
          value="91.8% (A1)"
          subtitle="Term 1 Board Score"
          icon={<Award className="w-5 h-5" />}
          variant="red"
        />
        <StatCard
          title="Study Materials"
          value="14 Chapters"
          subtitle="NCERT Notes &amp; Video Labs"
          icon={<BookOpen className="w-5 h-5" />}
          variant="red"
        />
      </div>

      {/* Timetable & Homework List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Timetable */}
        <div className="lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#990000]" />
                <span>Today&apos;s Class Schedule</span>
              </CardTitle>
              <Link href="/dashboard/timetable">
                <Button variant="ghost" size="xs">Weekly Grid</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="text-xs bg-[#990000] text-white font-bold px-2.5 py-0.5 rounded-full">
                    08:30 – 09:15 AM
                  </span>
                  <h4 className="text-sm font-bold text-[#171717] mt-1.5">Mathematics (Algebra)</h4>
                  <p className="text-xs text-[#737373]">Mr. Vikram Verma • Room 1001</p>
                </div>
                <Badge variant="green" size="sm">In Progress</Badge>
              </div>

              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="text-xs bg-white text-[#737373] font-bold px-2.5 py-0.5 rounded-full border border-[#E5E5E5]">
                    09:15 – 10:00 AM
                  </span>
                  <h4 className="text-sm font-bold text-[#171717] mt-1.5">Physics Lab</h4>
                  <p className="text-xs text-[#737373]">Dr. Sen Gupta • Science Wing</p>
                </div>
                <Badge variant="slate" size="sm">Next</Badge>
              </div>

              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="text-xs bg-white text-[#737373] font-bold px-2.5 py-0.5 rounded-full border border-[#E5E5E5]">
                    10:15 – 11:00 AM
                  </span>
                  <h4 className="text-sm font-bold text-[#171717] mt-1.5">English Literature</h4>
                  <p className="text-xs text-[#737373]">Ms. Shweta Kapoor • Room 1001</p>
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
                <BookOpen className="w-4 h-4 text-[#D97706]" />
                <span>Homework &amp; Assignments</span>
              </CardTitle>
              <Link href="/dashboard/homework">
                <Button variant="ghost" size="sm">Submit Homework</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3">
              <div className="p-3.5 bg-[#FEF3C7]/40 border border-[#FDE68A] rounded-xl flex items-center justify-between text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-[#171717]">Quadratic Formula Exercises 4.2</h4>
                    <Badge variant="amber" size="sm">Due Tomorrow</Badge>
                  </div>
                  <p className="text-xs text-[#737373] mt-0.5">Mathematics • Solve Q1 to Q10 in homework notebook</p>
                </div>
                <Link href="/dashboard/homework">
                  <Button variant="primary" size="sm">Submit</Button>
                </Link>
              </div>

              <div className="p-3.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-[#171717]">Light Ray Diagram Worksheet</h4>
                    <Badge variant="slate" size="sm">Due in 3 Days</Badge>
                  </div>
                  <p className="text-xs text-[#737373] mt-0.5">Science • Complete diagrams for concave mirrors</p>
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
            <BellRing className="w-4 h-4 text-[#990000]" />
            <span>School Announcements</span>
          </CardTitle>
          <Link href="/dashboard/communication">
            <Button variant="ghost" size="sm">All Notices</Button>
          </Link>
        </CardHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {announcements.slice(0, 2).map((ann) => (
            <div key={ann.id} className="p-3.5 bg-[#F5F5F5] rounded-xl border border-[#E5E5E5] text-sm">
              <div className="flex items-center justify-between text-xs text-[#737373]">
                <span className="font-bold text-[#990000]">{ann.targetAudience}</span>
                <span>{formatDate(ann.publishedAt, 'dd MMM')}</span>
              </div>
              <p className="font-bold text-[#171717] mt-1 text-sm">{ann.title}</p>
              <p className="text-xs sm:text-[13px] text-[#737373] mt-0.5 line-clamp-2">{ann.content}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

