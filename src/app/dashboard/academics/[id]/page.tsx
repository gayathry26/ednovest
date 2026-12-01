import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  Users,
  BookOpen,
  Layers,
  CalendarDays,
  UserCheck,
} from 'lucide-react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'ACADEMICS')) redirect('/dashboard');

  const { id } = await params;

  const classRecord = await prisma.class.findUnique({
    where: { id },
    include: {
      academicYear: true,
      sections: {
        where: { isActive: true },
        orderBy: { name: 'asc' },
        include: {
          classTeacher: { include: { user: true } },
          enrollments: {
            include: {
              student: { include: { user: true } },
            },
          },
          timetables: {
            where: { status: 'PUBLISHED' },
            orderBy: { version: 'desc' },
            take: 1,
            include: { _count: { select: { entries: true } } },
          },
        },
      },
      subjects: {
        where: { isActive: true },
        orderBy: { name: 'asc' },
        include: {
          teacherAllocations: {
            include: {
              teacher: { include: { user: true } },
              section: true,
            },
          },
        },
      },
    },
  });

  if (!classRecord) notFound();

  const totalStudents = classRecord.sections.reduce((s, sec) => s + sec.enrollments.length, 0);
  const totalCapacity = classRecord.sections.reduce((s, sec) => s + sec.capacity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/academics"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Academics
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="info">{classRecord.stream || 'General'}</Badge>
          <Badge variant={classRecord.isActive ? 'success' : 'slate'}>
            {classRecord.isActive ? 'Active Class' : 'Archived'}
          </Badge>
        </div>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-[24px] font-bold text-[#14142B] tracking-tight">{classRecord.name}</h1>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Class Overview · {classRecord.sections.length} Active Section(s) ·{' '}
          {classRecord.academicYear?.name?.replace(/\?/g, '–') || 'Current Session'}
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Enrolled Students"
          value={String(totalStudents)}
          subtitle={`Capacity: ${totalStudents} / ${totalCapacity} seats`}
          icon={<Users className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Active Sections"
          value={String(classRecord.sections.length)}
          subtitle="Independent timetables & advisors"
          icon={<Layers className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Curriculum Subjects"
          value={String(classRecord.subjects.length)}
          subtitle="Active mapped subjects"
          icon={<BookOpen className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Sections Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {classRecord.sections.map((sec) => {
          const pubTt = sec.timetables[0];
          const fillPct = sec.capacity > 0 ? Math.min(100, Math.round((sec.enrollments.length / sec.capacity) * 100)) : 0;
          return (
            <Card key={sec.id} className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-semibold text-[#14142B]">
                    {classRecord.name} – Section {sec.name}
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Room: {sec.roomNo || 'Unassigned'} · {sec.enrollments.length} / {sec.capacity} students
                  </p>
                </div>
                {pubTt ? (
                  <Badge variant="success" size="xs">
                    Timetable v{pubTt.version} ({pubTt._count.entries} slots)
                  </Badge>
                ) : (
                  <Badge variant="amber" size="xs">Timetable Unpublished</Badge>
                )}
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                <div className="h-full rounded-full bg-[#F2545B]" style={{ width: `${fillPct}%` }} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0F2F7] text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#6B7280]">
                  <UserCheck className="w-3.5 h-3.5 text-[#F2545B]" />
                  Advisor:{' '}
                  {sec.classTeacher ? (
                    <Link
                      href={`/dashboard/hr/${sec.classTeacher.id}`}
                      className="font-semibold text-[#14142B] hover:text-[#F2545B]"
                    >
                      {sec.classTeacher.user.firstName} {sec.classTeacher.user.lastName}
                    </Link>
                  ) : (
                    <span className="text-[#94A3B8]">Not assigned</span>
                  )}
                </span>
                <Link
                  href="/dashboard/timetable"
                  className="inline-flex items-center gap-1 text-[#F2545B] font-semibold hover:underline"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  Open Timetable
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Curriculum Subjects & Teacher Allocations */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#14142B]">
              Mapped Subjects &amp; Teacher Allocations
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Master curriculum feeding the Timetable Assignment modal
            </p>
          </div>
          <Link
            href="/dashboard/academics?tab=subjects"
            className="text-xs font-semibold text-[#F2545B] hover:underline"
          >
            Edit Curriculum
          </Link>
        </div>

        {classRecord.subjects.length === 0 ? (
          <p className="text-xs text-[#8E93A6] py-4">
            No active subjects mapped to {classRecord.name} yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#F0F2F7] text-[#6B7280] font-semibold">
                <tr>
                  <th className="pb-2.5 pr-4">Subject</th>
                  <th className="pb-2.5 pr-4">Code</th>
                  <th className="pb-2.5 pr-4">Type</th>
                  <th className="pb-2.5">Allocated Teachers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F6FA]">
                {classRecord.subjects.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2.5 pr-4 font-semibold text-[#14142B]">{sub.name}</td>
                    <td className="py-2.5 pr-4 font-mono text-[#6B7280]">{sub.code || '—'}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="info" size="xs">{sub.type}</Badge>
                    </td>
                    <td className="py-2.5">
                      {sub.teacherAllocations.length === 0 ? (
                        <span className="text-[#94A3B8]">Unallocated</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {sub.teacherAllocations.map((a) => (
                            <Link key={a.id} href={`/dashboard/hr/${a.teacherId}`}>
                              <Badge variant="purple" size="xs">
                                {a.teacher.user.firstName} {a.teacher.user.lastName} (Sec {a.section.name})
                              </Badge>
                            </Link>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Enrolled Student Roster */}
      <Card className="p-6 space-y-4">
        <h2 className="text-[18px] font-semibold text-[#14142B]">
          Enrolled Students ({totalStudents})
        </h2>
        {totalStudents === 0 ? (
          <p className="text-xs text-[#8E93A6] py-4">No students currently enrolled in this class.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#F0F2F7] text-[#6B7280] font-semibold">
                <tr>
                  <th className="pb-2.5 pr-4">Admission #</th>
                  <th className="pb-2.5 pr-4">Student Name</th>
                  <th className="pb-2.5 pr-4">Section</th>
                  <th className="pb-2.5">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F6FA]">
                {classRecord.sections.flatMap((sec) =>
                  sec.enrollments.map((enr) => (
                    <tr key={enr.id} className="hover:bg-[#FAFBFD]">
                      <td className="py-2.5 pr-4 font-mono text-[#6B7280]">
                        {enr.student.admissionNumber}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-[#14142B]">
                        {enr.student.user.firstName} {enr.student.user.lastName}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="slate" size="xs">Section {sec.name}</Badge>
                      </td>
                      <td className="py-2.5">
                        <Link
                          href={`/dashboard/students/${enr.student.id}`}
                          className="text-[#F2545B] font-semibold hover:underline"
                        >
                          View Profile &rarr;
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
