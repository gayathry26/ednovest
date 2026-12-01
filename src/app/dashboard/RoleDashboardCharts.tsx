'use client';

import React from 'react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { formatCurrency } from '@/lib/formatters';

export interface ChartsProps {
  totalCollected: number;
  totalPending: number;
  totalExpenses: number;
  attendancePresent?: number;
  attendanceAbsent?: number;
  attendanceLeave?: number;
}

const ATTENDANCE_TREND_DATA = [
  { day: 'Mon', attendance: 95.4 },
  { day: 'Tue', attendance: 96.8 },
  { day: 'Wed', attendance: 94.2 },
  { day: 'Thu', attendance: 97.1 },
  { day: 'Fri', attendance: 96.3 },
  { day: 'Sat', attendance: 93.8 },
];

const FEE_QUARTERLY_DATA = [
  { quarter: 'Q1 (Apr–Jun)', Collected: 485000, Pending: 45000 },
  { quarter: 'Q2 (Jul–Sep)', Collected: 520000, Pending: 62000 },
  { quarter: 'Q3 (Oct–Dec)', Collected: 490000, Pending: 78000 },
  { quarter: 'Q4 (Jan–Mar)', Collected: 380000, Pending: 95000 },
];

const ACADEMIC_PERFORMANCE_DATA = [
  { wing: 'Primary (1-5)', Distinction: 78, Average: 84 },
  { wing: 'Middle (6-8)', Distinction: 72, Average: 81 },
  { wing: 'Secondary (9-10)', Distinction: 85, Average: 88 },
  { wing: 'Sr. Sec (11-12)', Distinction: 82, Average: 86 },
];

const ADMISSIONS_FUNNEL_DATA = [
  { stage: 'Initial Inquiries', count: 480, pct: '100%', fill: '#7AD7E2' },
  { stage: 'Applications Submitted', count: 320, pct: '66.7%', fill: '#C9B8F5' },
  { stage: 'Documents Verified', count: 210, pct: '43.8%', fill: '#BFEBD0' },
  { stage: 'Seats Confirmed & Paid', count: 165, pct: '34.4%', fill: '#F2545B' },
];

export const RoleDashboardCharts: React.FC<ChartsProps> = ({
  totalCollected,
  totalPending,
  attendancePresent = 42,
  attendanceAbsent = 3,
}) => {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. Attendance Trend (Cyan Line Chart) */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Weekly Attendance Trend</CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5 font-normal">
                Daily attendance vs 90% school benchmark
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#E6F8FA] text-[#0E7490]">
              Avg 95.6%
            </span>
          </CardHeader>
          <div className="h-56 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={ATTENDANCE_TREND_DATA} margin={{ top: 10, right: 15, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEF4" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#A0A4B0' }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={[80, 100]}
                  tick={{ fontSize: 12, fill: '#A0A4B0' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) => `${val}%`}
                />
                <Tooltip
                  formatter={(val: any) => [`${val}%`, 'Attendance']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '14px',
                    border: 'none',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(20,20,43,0.1)',
                  }}
                />
                <ReferenceLine y={90} stroke="#E5E7EB" strokeDasharray="4 4" />
                <Line
                  type="monotone"
                  dataKey="attendance"
                  stroke="#7AD7E2"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#7AD7E2', strokeWidth: 2, stroke: '#FFFFFF' }}
                  activeDot={{ r: 6, fill: '#F2545B' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-[#F0F2F7] flex items-center justify-between text-xs text-[#6B7280]">
            <span>
              Present Today: <strong className="text-[#14142B] font-semibold">{attendancePresent}</strong>
            </span>
            <span>
              Absent: <strong className="text-[#F2545B] font-semibold">{attendanceAbsent}</strong>
            </span>
          </div>
        </Card>

        {/* 2. Fee Collection vs Pending (Cyan + Light Grey Rounded Bar Chart) */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Fee Collection vs Pending</CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5 font-normal">
                Quarterly tuition receipts and remaining balances
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#FFF0F1] text-[#F2545B]">
              FY 2026–27
            </span>
          </CardHeader>
          <div className="h-56 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={FEE_QUARTERLY_DATA} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEF4" vertical={false} />
                <XAxis dataKey="quarter" tick={{ fontSize: 11, fill: '#A0A4B0' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#A0A4B0' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) => `₹${val / 1000}k`}
                />
                <Tooltip
                  formatter={(val: any) => formatCurrency(Number(val))}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '14px',
                    border: 'none',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(20,20,43,0.1)',
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Bar dataKey="Collected" stackId="a" fill="#7AD7E2" radius={[0, 0, 6, 6]} />
                <Bar dataKey="Pending" stackId="a" fill="#E5E7EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-[#F0F2F7] flex items-center justify-between text-xs text-[#6B7280]">
            <span>
              Collected: <strong className="text-[#14142B] font-semibold">{formatCurrency(totalCollected)}</strong>
            </span>
            <span>
              Pending: <strong className="text-[#F2545B] font-semibold">{formatCurrency(totalPending)}</strong>
            </span>
          </div>
        </Card>
      </div>

      {/* Bottom 2 Charts: Academic Wing Performance & Admissions Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Academic Wing Performance</CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5 font-normal">
                Term distinction rate vs class average
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F3EEFE] text-[#6D28D9]">
              CBSE / ICSE
            </span>
          </CardHeader>
          <div className="h-56 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ACADEMIC_PERFORMANCE_DATA} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEF4" vertical={false} />
                <XAxis dataKey="wing" tick={{ fontSize: 11, fill: '#A0A4B0' }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#A0A4B0' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) => `${val}%`}
                />
                <Tooltip
                  formatter={(val: any) => [`${val}%`, '']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '14px',
                    border: 'none',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(20,20,43,0.1)',
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Bar dataKey="Distinction" fill="#7AD7E2" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Average" fill="#C9B8F5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Admissions Pipeline</CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5 font-normal">
                Session 2026–27 inquiry to enrollment conversion
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#DCFCE7] text-[#15803D]">
              34.4% Conv.
            </span>
          </CardHeader>
          <div className="space-y-4 py-2">
            {ADMISSIONS_FUNNEL_DATA.map((item) => (
              <div key={item.stage} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#14142B]">{item.stage}</span>
                  <span className="text-[#6B7280] font-semibold">
                    {item.count} <span className="text-[#A0A4B0]">({item.pct})</span>
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#F2F3F7] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: item.pct, backgroundColor: item.fill }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
