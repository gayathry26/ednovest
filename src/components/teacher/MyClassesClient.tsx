'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  CalendarDays,
  Search,
  Award,
  MapPin,
  Loader2,
} from 'lucide-react';

interface ClassStudent {
  id: string;
  admissionNo: string;
  rollNumber: string;
  name: string;
  email: string;
  gender: string;
  sectionId: string;
  sectionName: string;
  className: string;
}

interface AssignedClassItem {
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  roomNumber: string;
  capacity: number;
  isAdvisor: boolean;
  classTeacherName: string;
  subjectsTaught: string[];
  studentCount: number;
  students: ClassStudent[];
}

interface MyClassesPayload {
  academicYear: { id: string; name: string } | null;
  isClassAdvisor: boolean;
  classes: AssignedClassItem[];
  summary: {
    totalSections: number;
    advisorSections: number;
    totalStudents: number;
    totalSubjects: number;
  };
}

export const MyClassesClient: React.FC = () => {
  const [data, setData] = useState<MyClassesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/teachers/my-classes', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load assigned classes');
        if (active) {
          setData(json);
          if (json.classes?.length > 0) {
            setSelectedSectionId(json.classes[0].sectionId);
          }
        }
      } catch (e: unknown) {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load assigned classes');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const activeClass = useMemo(() => {
    if (!data?.classes?.length) return null;
    return data.classes.find((c) => c.sectionId === selectedSectionId) || data.classes[0];
  }, [data, selectedSectionId]);

  const filteredStudents = useMemo(() => {
    if (!activeClass) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeClass.students;
    return activeClass.students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q)
    );
  }, [activeClass, search]);

  if (loading) {
    return (
      <div className="bg-white rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm text-[#6B7280] shadow-[0_6px_24px_rgba(20,20,43,0.04)]">
        <Loader2 className="w-5 h-5 animate-spin text-[#F2545B]" />
        Loading your assigned classes...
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
      {/* Header Banner */}
      <div className="bg-white rounded-[24px] p-6 shadow-[0_6px_24px_rgba(20,20,43,0.04)] border border-[#F0F2F7] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF0F1] text-[#F2545B]">
              <GraduationCap className="w-3.5 h-3.5" />
              Assigned Teaching Scope
            </span>
            {data?.academicYear && (
              <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#F5F6FA] text-[#6B7280]">
                {data.academicYear.name}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">My Classes & Sections</h1>
          <p className="text-sm text-[#6B7280]">
            View only the classes, sections, and enrolled students assigned to you.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.25)] transition-colors"
          >
            <CalendarCheck className="w-4 h-4" />
            Mark Attendance
          </Link>
          <Link
            href="/dashboard/exams?tab=marks"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14142B] hover:bg-[#232346] text-white text-xs font-semibold transition-colors"
          >
            <ClipboardList className="w-4 h-4" />
            Enter Marks
          </Link>
          <Link
            href="/dashboard/my-timetable"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
          >
            <CalendarDays className="w-4 h-4 text-[#F2545B]" />
            My Timetable
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Assigned Sections', value: data?.summary.totalSections ?? 0, icon: GraduationCap, accent: 'bg-[#FFF0F1] text-[#F2545B]' },
          { label: 'Class Advisor Of', value: data?.summary.advisorSections ?? 0, icon: Award, accent: 'bg-[#FEF3C7] text-[#B45309]' },
          { label: 'Students in My Classes', value: data?.summary.totalStudents ?? 0, icon: Users, accent: 'bg-[#DBEAFE] text-[#1D4ED8]' },
          { label: 'Subjects Assigned', value: data?.summary.totalSubjects ?? 0, icon: BookOpen, accent: 'bg-[#DCFCE7] text-[#15803D]' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-[20px] p-5 border border-[#F0F2F7] shadow-[0_4px_16px_rgba(20,20,43,0.03)] flex items-center gap-4"
            >
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${kpi.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-2xl font-bold text-[#14142B] leading-tight">{kpi.value}</p>
                <p className="text-xs text-[#6B7280] font-medium mt-0.5">{kpi.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Section Tabs + Roster */}
      {!data?.classes?.length ? (
        <div className="bg-white rounded-[24px] p-12 text-center border border-[#F0F2F7] space-y-2">
          <GraduationCap className="w-10 h-10 text-[#A0A4B0] mx-auto" />
          <h3 className="text-base font-bold text-[#14142B]">No Classes Assigned Yet</h3>
          <p className="text-sm text-[#6B7280] max-w-md mx-auto">
            Once your School Administrator allocates classes, sections, or published timetable periods to your profile, they will automatically appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {data.classes.map((cls) => {
              const isSelected = activeClass?.sectionId === cls.sectionId;
              return (
                <button
                  key={cls.sectionId}
                  onClick={() => setSelectedSectionId(cls.sectionId)}
                  className={`px-4 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                    isSelected
                      ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                      : 'bg-white text-[#14142B] border border-[#ECEEF4] hover:border-[#F2545B]/40'
                  }`}
                >
                  <span>
                    {cls.className} – Section {cls.sectionName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-[#F5F6FA] text-[#6B7280]'
                    }`}
                  >
                    {cls.studentCount}
                  </span>
                  {cls.isAdvisor && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isSelected ? 'bg-amber-300 text-[#14142B]' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      Advisor
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeClass && (
            <div className="bg-white rounded-[24px] border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] overflow-hidden">
              <div className="p-5 border-b border-[#F0F2F7] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#14142B]">
                      {activeClass.className} – Section {activeClass.sectionName}
                    </h2>
                    {activeClass.isAdvisor && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                        Class Advisor
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs text-[#6B7280]">
                      <MapPin className="w-3.5 h-3.5 text-[#F2545B]" />
                      {activeClass.roomNumber}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B7280]">
                    <span>Subjects you teach:</span>
                    {activeClass.subjectsTaught.length > 0 ? (
                      activeClass.subjectsTaught.map((sub) => (
                        <span
                          key={sub}
                          className="px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B] font-semibold text-[11px]"
                        >
                          {sub}
                        </span>
                      ))
                    ) : (
                      <span className="text-[#94A3B8]">Class Advisor Scope</span>
                    )}
                  </div>
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search student or admission no..."
                    className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F5F6FA] text-xs text-[#14142B] border border-transparent focus:border-[#F2545B] focus:bg-white outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9FAFC] border-b border-[#F0F2F7] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                      <th className="py-3 px-5">Roll No</th>
                      <th className="py-3 px-5">Admission No</th>
                      <th className="py-3 px-5">Student Name</th>
                      <th className="py-3 px-5">Gender</th>
                      <th className="py-3 px-5">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2F7] text-sm">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-xs text-[#94A3B8]">
                          No enrolled students match your filter in this section.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((stu) => (
                        <tr key={stu.id} className="hover:bg-[#FAFBFD] transition-colors">
                          <td className="py-3 px-5 font-semibold text-[#14142B]">{stu.rollNumber}</td>
                          <td className="py-3 px-5 font-mono text-xs text-[#6B7280]">{stu.admissionNo}</td>
                          <td className="py-3 px-5 font-semibold text-[#14142B]">{stu.name}</td>
                          <td className="py-3 px-5 text-xs text-[#6B7280]">{stu.gender}</td>
                          <td className="py-3 px-5 text-xs text-[#6B7280]">{stu.email}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
