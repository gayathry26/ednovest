'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarCheck, DollarSign, Award, Bus, Phone } from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { TimetableGrid } from '@/components/ui/TimetableGrid';
import { CalendarWidget } from '@/components/ui/CalendarWidget';
import { DonutChart } from '@/components/ui/DonutChart';
import { AssignmentsStatusPanel } from '@/components/dashboard/AssignmentsStatusPanel';
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard';
import { formatCurrency } from '@/lib/formatters';

export interface ParentDashboardProps {
  studentData: any;
  announcements: any[];
  recentHomeworks?: any[];
  assignmentStats?: any;
}

function gradeForPct(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  return pct >= 33 ? 'D' : 'E';
}

export const ParentDashboardView: React.FC<ParentDashboardProps> = ({
  studentData,
  announcements,
  recentHomeworks = [],
  assignmentStats,
}) => {
  const enrollment = studentData?.enrollments?.[0];
  const wardName = studentData?.user
    ? `${studentData.user.firstName} ${studentData.user.lastName}`
    : 'Student Ward';
  const classLabel = enrollment
    ? `${enrollment.class?.name} – Section ${enrollment.section?.name}`
    : 'Active Enrollment';

  // Live DB Fee Balance from ward invoices
  const invoices = studentData?.invoices || [];
  const feeDue = invoices.reduce(
    (sum: number, inv: any) => sum + Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0)),
    0
  );

  // Live DB Attendance Rate
  const attendanceList = studentData?.attendance || [];
  const presentCnt = attendanceList.filter((a: any) => a.status === 'PRESENT').length;
  const absentCnt = attendanceList.filter((a: any) => a.status === 'ABSENT').length;
  const attendancePct =
    attendanceList.length > 0 ? Math.round((presentCnt / attendanceList.length) * 100) : 0;

  // Live DB Exam Grade
  const marks = studentData?.markEntries || [];
  let avgPct = 0;
  if (marks.length > 0) {
    const sumPct = marks.reduce((acc: number, m: any) => {
      const obtained = (m.theoryMarks || 0) + (m.practicalMarks || 0) + (m.graceMarks || 0);
      const max = m.examSchedule?.maxMarks || 100;
      return acc + (max > 0 ? (obtained / max) * 100 : 0);
    }, 0);
    avgPct = Number((sumPct / marks.length).toFixed(1));
  }

  // Live DB Transport Assignment
  const transport = studentData?.transportAssign;
  const routeName = transport?.route?.routeName || null;
  const stopName = transport?.stop?.stopName || null;
  const driverUser = transport?.route?.vehicle?.driverStaff?.user;
  const driverName = driverUser ? `${driverUser.firstName} ${driverUser.lastName}` : null;
  const driverPhone = driverUser?.phone || null;

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Live Parent Vital Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Ward Attendance"
          value={attendanceList.length > 0 ? `${attendancePct}%` : '—'}
          subtitle={`${wardName} · ${classLabel}`}
          icon={<CalendarCheck className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Fee Balance"
          value={formatCurrency(feeDue)}
          subtitle={feeDue > 0 ? `${invoices.length} invoice(s) on file` : 'All dues settled'}
          icon={<DollarSign className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Exam Average"
          value={marks.length > 0 ? `${gradeForPct(avgPct)} (${avgPct}%)` : '—'}
          subtitle={marks.length > 0 ? `Across ${marks.length} evaluated paper(s)` : 'Awaiting published results'}
          icon={<Award className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Row 2: 8-Col Ward Finalized Timetable + 4-Col Assignments & Status */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <TimetableGrid actionHref="/dashboard/parent-portal-v2" />
        </div>
        <div className="xl:col-span-4">
          <AssignmentsStatusPanel
            recentHomeworks={recentHomeworks}
            assignmentStats={assignmentStats}
          />
        </div>
      </div>

      {/* Row 3: Calendar | Attendance Donut | Announcements */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-4">
          <CalendarWidget compact />
        </div>
        <div className="xl:col-span-4">
          <DonutChart
            title="Ward Attendance"
            subtitle="Current term attendance"
            presentPct={attendancePct}
            absentPct={attendanceList.length > 0 ? 100 - attendancePct : 0}
            presentCount={presentCnt}
            absentCount={absentCnt}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Bottom Row: Ward Fee Pay + Live School Bus Transport Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar name={wardName} size="md" shape="rounded" status="online" />
            <div>
              <p className="text-[15px] font-bold text-[#14142B]">{wardName}</p>
              <p className="text-[12px] text-[#6B7280]">
                {classLabel} · Admission #{studentData?.admissionNumber || '—'}
              </p>
            </div>
          </div>
          <Link href="/dashboard/parent-portal-v2">
            <Button variant="primary" size="sm">
              {feeDue > 0 ? `Pay Online (${formatCurrency(feeDue)})` : 'Open Parent Portal'}
            </Button>
          </Link>
        </Card>

        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E6F8FA] text-[#0891B2] flex items-center justify-center shrink-0">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[14px] font-bold text-[#14142B]">
                {routeName || 'School Transport Not Assigned'}
              </p>
              <p className="text-[12px] text-[#6B7280]">
                {routeName
                  ? `${stopName ? `Stop: ${stopName}` : 'Active bus route'}${driverName ? ` · Driver: ${driverName}` : ''}`
                  : 'Contact the transport desk to enroll in a school bus route'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {driverPhone && (
              <a
                href={`tel:${driverPhone}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#E6F8FA] text-xs font-semibold text-[#14142B] transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#0891B2]" />
                Call Driver
              </a>
            )}
            <Link
              href="/dashboard/transport"
              className="px-3.5 py-2 rounded-full bg-[#FFF0F1] text-[#F2545B] text-xs font-semibold hover:bg-[#FFE0E2] transition-colors"
            >
              Transport Info
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};
