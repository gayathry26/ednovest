'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookMarked,
  Clock,
  Layers,
  FolderOpen,
  FileCheck2,
  ClipboardList,
  Loader2,
} from 'lucide-react';

interface AssignedSubjectItem {
  id: string;
  name: string;
  code: string;
  type: string;
  description: string | null;
  assignedClasses: Array<{
    classId: string;
    className: string;
    sectionId: string;
    sectionName: string;
    periodsPerWeek: number;
  }>;
  weeklyPeriods: number;
  lessonPlansCount: number;
  studyMaterialsCount: number;
  assignmentsCount: number;
}

interface MySubjectsPayload {
  academicYear: { id: string; name: string } | null;
  subjects: AssignedSubjectItem[];
  summary: {
    totalSubjects: number;
    totalWeeklyPeriods: number;
    totalClasses: number;
  };
}

export const MySubjectsClient: React.FC = () => {
  const [data, setData] = useState<MySubjectsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/teachers/my-subjects', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load assigned subjects');
        if (active) setData(json);
      } catch (e: unknown) {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load subjects');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm text-[#6B7280] shadow-[0_6px_24px_rgba(20,20,43,0.04)]">
        <Loader2 className="w-5 h-5 animate-spin text-[#F2545B]" />
        Loading your assigned subjects...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-[24px] p-8 border border-[#FFE0E3] text-sm text-[#E0434A]">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[24px] p-6 shadow-[0_6px_24px_rgba(20,20,43,0.04)] border border-[#F0F2F7] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF0F1] text-[#F2545B]">
              <BookMarked className="w-3.5 h-3.5" />
              Teaching Curriculum
            </span>
            {data?.academicYear && (
              <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#F5F6FA] text-[#6B7280]">
                {data.academicYear.name}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">My Subjects</h1>
          <p className="text-sm text-[#6B7280]">
            Subjects allocated to your teaching load, weekly periods, lesson plans, and marks entry shortcuts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/lesson-plans"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
          >
            <Layers className="w-4 h-4 text-[#F2545B]" />
            Lesson Plans
          </Link>
          <Link
            href="/dashboard/study-materials"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.25)] transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            Study Materials
          </Link>
        </div>
      </div>

      {!data?.subjects?.length ? (
        <div className="bg-white rounded-[24px] p-12 text-center border border-[#F0F2F7] space-y-2">
          <BookMarked className="w-10 h-10 text-[#A0A4B0] mx-auto" />
          <h3 className="text-base font-bold text-[#14142B]">No Subjects Assigned</h3>
          <p className="text-sm text-[#6B7280] max-w-md mx-auto">
            Subjects assigned to you through Faculty Allocation or Published Class Timetables will automatically sync here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {data.subjects.map((sub) => (
            <div
              key={sub.id}
              className="bg-white rounded-[24px] p-5 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B]">
                      {sub.code} • {sub.type}
                    </span>
                    <h3 className="text-lg font-bold text-[#14142B] mt-1.5">{sub.name}</h3>
                  </div>
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F5F6FA] text-xs font-semibold text-[#14142B] shrink-0">
                    <Clock className="w-3.5 h-3.5 text-[#F2545B]" />
                    {sub.weeklyPeriods} / wk
                  </div>
                </div>

                {sub.assignedClasses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sub.assignedClasses.map((ac) => (
                      <span
                        key={`${ac.classId}-${ac.sectionId}`}
                        className="px-2.5 py-1 rounded-xl bg-[#F5F6FA] text-[11px] font-semibold text-[#14142B]"
                      >
                        {ac.className} – {ac.sectionName}
                        {ac.periodsPerWeek > 0 ? ` (${ac.periodsPerWeek}p)` : ''}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="rounded-xl bg-[#F9FAFC] p-2.5 text-center">
                    <p className="text-base font-bold text-[#14142B]">{sub.lessonPlansCount}</p>
                    <p className="text-[10.5px] text-[#6B7280] font-medium">Lessons</p>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFC] p-2.5 text-center">
                    <p className="text-base font-bold text-[#14142B]">{sub.studyMaterialsCount}</p>
                    <p className="text-[10.5px] text-[#6B7280] font-medium">Materials</p>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFC] p-2.5 text-center">
                    <p className="text-base font-bold text-[#14142B]">{sub.assignmentsCount}</p>
                    <p className="text-[10.5px] text-[#6B7280] font-medium">Assignments</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#F0F2F7]">
                <Link
                  href="/dashboard/exams?tab=marks"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#FFF0F1] hover:bg-[#F2545B] text-[#F2545B] hover:text-white text-xs font-semibold transition-colors"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  Marks Entry
                </Link>
                <Link
                  href="/dashboard/homework"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Assignments
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
