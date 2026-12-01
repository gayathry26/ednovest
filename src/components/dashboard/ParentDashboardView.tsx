'use client';

import React from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  DollarSign,
  Award,
  Bus,
  Phone,
} from 'lucide-react';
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
}

export const ParentDashboardView: React.FC<ParentDashboardProps> = ({
  studentData,
  announcements,
}) => {
  const enrollment = studentData?.enrollments?.[0];
  const wardName = `${studentData?.user?.firstName || 'Aarav'} ${studentData?.user?.lastName || 'Verma'}`;
  const classLabel = enrollment
    ? `${enrollment.class?.name} – Section ${enrollment.section?.name}`
    : 'Class 10 – Section A';

  const feeDue = 12500;
  const attendancePct = 94;

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Core Parent Vital Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Ward Attendance"
          value={`${attendancePct}%`}
          subtitle={`${wardName} · ${classLabel}`}
          trend={{ value: 'Present', isPositive: true }}
          icon={<CalendarCheck className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Fee Balance"
          value={formatCurrency(feeDue)}
          subtitle="Term invoice due this week"
          icon={<DollarSign className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Latest Grade"
          value="A1 (92.4%)"
          subtitle="Term 1 Assessment Summary"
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
          <AssignmentsStatusPanel />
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
            absentPct={100 - attendancePct}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <AnnouncementsCard announcements={announcements} />
        </div>
      </div>

      {/* Bottom Row: Ward Fee Pay + School Bus Transport Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar name={wardName} size="md" shape="rounded" status="online" />
            <div>
              <p className="text-[15px] font-bold text-[#14142B]">{wardName}</p>
              <p className="text-[12px] text-[#6B7280]">
                {classLabel} · Admission #{studentData?.admissionNumber || 'EDV-2023-0101'}
              </p>
            </div>
          </div>
          <Link href="/dashboard/parent-portal-v2">
            <Button variant="primary" size="sm">
              Pay Online ({formatCurrency(feeDue)})
            </Button>
          </Link>
        </Card>

        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E6F8FA] text-[#0891B2] flex items-center justify-center shrink-0">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[14px] font-bold text-[#14142B]">Route #4 (North Campus Express)</p>
              <p className="text-[12px] text-[#6B7280]">Driver: Mr. Ramesh Yadav · ETA 10 mins</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="tel:+919876543210"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F5F6FA] hover:bg-[#E6F8FA] text-xs font-semibold text-[#14142B] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#0891B2]" />
              Call Driver
            </a>
            <Link
              href="/dashboard/transport"
              className="px-3.5 py-2 rounded-full bg-[#FFF0F1] text-[#F2545B] text-xs font-semibold hover:bg-[#FFE0E2] transition-colors"
            >
              Live Map
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};
