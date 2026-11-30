'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  CalendarCheck,
  FileCheck2,
  BookOpen,
  Phone,
  Mail,
  AlertCircle,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Megaphone,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/formatters';

export const ClassAdvisorCockpit: React.FC<{ initialSectionId?: string }> = ({ initialSectionId }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'roster' | 'homework' | 'exams'>('roster');

  const fetchContext = async (sectionId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const url = sectionId
        ? `/api/classes/advisor-context?sectionId=${sectionId}`
        : '/api/classes/advisor-context';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Failed to load advisor context (${res.status})`);
      }
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message || 'Error fetching advisor context');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContext(initialSectionId);
  }, [initialSectionId]);

  if (loading) {
    return (
      <div className="p-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-3 text-sm text-slate-500">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        <span>Loading Class Advisor Cockpit...</span>
      </div>
    );
  }

  if (error || !data || !data.isAdvisor) {
    return null; // Not an advisor or no section assigned
  }

  const { section, stats, studentRoster, pendingHomeworks, upcomingExams, announcements } = data;

  return (
    <div className="space-y-6">
      {/* Advisor Header Banner */}
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-6 rounded-2xl shadow-2xs border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-indigo-300 text-xs font-semibold uppercase tracking-wider border border-indigo-200/80 dark:border-indigo-800/50">
              Class Advisor Cockpit
            </span>
            <span className="text-xs text-slate-500 font-mono">• Room: {section.roomNo || 'Room 101'}</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-heading">
            {section.className} — Section {section.name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl">
            You are the designated Form Tutor for this class. You have administrative jurisdiction to mark morning registers, publish section notices, verify parent communication, and track student marks.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link href={`/dashboard/attendance?sectionId=${section.id}`}>
            <Button
              variant="primary"
              size="md"
              className="bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-xs sm:text-sm shadow-xs rounded-xl"
              leftIcon={<CalendarCheck className="w-4 h-4" />}
            >
              Mark Morning Register
            </Button>
          </Link>
          <Link href={`/dashboard/homework`}>
            <Button
              variant="secondary"
              size="md"
              className="bg-teal-600 hover:bg-teal-700 text-white font-semibold border-transparent text-xs sm:text-sm shadow-xs"
              leftIcon={<BookOpen className="w-4 h-4" />}
            >
              Post Homework
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Advisor Vital KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Students Enrolled"
          value={stats.totalStudents}
          subtitle={`Capacity: ${stats.capacity} (${stats.availableSeats} seats open)`}
          icon={<Users className="w-5 h-5" />}
          variant="emerald"
        />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          subtitle={`${stats.attendancePercentage}% Daily Attendance Rate`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          variant="emerald"
        />
        <StatCard
          title="Absent / Unmarked"
          value={`${stats.absentToday} Absent`}
          subtitle={`${stats.unmarkedToday} students unmarked`}
          icon={<AlertCircle className="w-5 h-5" />}
          variant="danger"
        />
        <StatCard
          title="Pending Homework & Exams"
          value={stats.pendingHomeworkCount}
          subtitle={`${stats.upcomingExamsCount} upcoming CBSE exams`}
          icon={<FileCheck2 className="w-5 h-5" />}
          variant="amber"
        />
      </div>

      {/* Interactive Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-soft space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('roster')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'roster'
                  ? 'bg-[#065F46] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Class Roster ({studentRoster.length})
            </button>
            <button
              onClick={() => setActiveTab('homework')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'homework'
                  ? 'bg-[#065F46] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Section Homework ({pendingHomeworks.length})
            </button>
            <button
              onClick={() => setActiveTab('exams')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'exams'
                  ? 'bg-[#065F46] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Upcoming Examinations ({upcomingExams.length})
            </button>
          </div>

          <span className="text-xs text-slate-500 font-medium hidden sm:inline">
            Class Advisor: <strong className="text-slate-800 dark:text-slate-200">{section.advisorName}</strong>
          </span>
        </div>

        {/* TAB 1: STUDENT ROSTER WITH ATTENDANCE & PARENT CONTACTS */}
        {activeTab === 'roster' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">Roll #</th>
                  <th className="p-3">Student Name</th>
                  <th className="p-3">Admission #</th>
                  <th className="p-3">Today Status</th>
                  <th className="p-3">Parent / Guardian</th>
                  <th className="p-3">Emergency Phone</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {studentRoster.map((student: any) => (
                  <tr key={student.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="p-3 font-mono font-bold text-slate-800 dark:text-slate-200">{student.rollNumber}</td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{student.name}</div>
                      <div className="text-xs text-slate-500">{student.email}</div>
                    </td>
                    <td className="p-3 font-mono text-sm text-slate-500">{student.admissionNumber}</td>
                    <td className="p-3">
                      {student.todayStatus === 'PRESENT' ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
                          PRESENT
                        </span>
                      ) : student.todayStatus === 'ABSENT' ? (
                        <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-200">
                          ABSENT
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200">
                          UNMARKED
                        </span>
                      )}
                    </td>
                    <td className="p-3 font-medium text-sm text-slate-800 dark:text-slate-200">{student.parentName}</td>
                    <td className="p-3 font-mono text-sm text-slate-500 flex items-center gap-1.5 pt-4">
                      <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>{student.parentPhone}</span>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/dashboard/students/${student.id}`}
                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Dossier &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: PENDING HOMEWORK */}
        {activeTab === 'homework' && (
          <div className="space-y-3">
            {pendingHomeworks.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No active homework tasks assigned for this section.
              </p>
            ) : (
              pendingHomeworks.map((hw: any) => (
                <div
                  key={hw.id}
                  className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{hw.title}</span>
                      <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 text-xs">
                        {hw.subject?.name}
                      </span>
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-500">{hw.description}</p>
                    <p className="text-slate-400 text-xs">
                      Due: {formatDate(hw.dueDate)} • Max Marks: {hw.maxMarks}
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="font-mono font-semibold text-sm text-emerald-700 dark:text-emerald-400">
                      {hw._count?.submissions || 0} Submitted
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: UPCOMING EXAMS */}
        {activeTab === 'exams' && (
          <div className="space-y-3">
            {upcomingExams.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No upcoming term examinations scheduled for this class.
              </p>
            ) : (
              upcomingExams.map((ex: any) => (
                <div
                  key={ex.id}
                  className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{ex.name}</span>
                      <span className="bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-semibold px-2 py-0.5 rounded border border-teal-200 dark:border-teal-800 text-xs">
                        Term {ex.term}
                      </span>
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-500">
                      Window: {formatDate(ex.startDate)} to {formatDate(ex.endDate)}
                    </p>
                  </div>

                  <Link href={`/dashboard/exams`}>
                    <Button variant="outline" size="sm" className="text-xs">
                      View Syllabus
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

