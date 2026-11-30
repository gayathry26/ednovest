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

// 1. Weekly Attendance Trend Data (Line chart)
const ATTENDANCE_TREND_DATA = [
  { day: 'Mon', attendance: 95.4, target: 90 },
  { day: 'Tue', attendance: 96.8, target: 90 },
  { day: 'Wed', attendance: 94.2, target: 90 },
  { day: 'Thu', attendance: 97.1, target: 90 },
  { day: 'Fri', attendance: 96.3, target: 90 },
  { day: 'Sat', attendance: 93.8, target: 90 },
];

// 2. Quarterly Fee Collection vs Pending Dues (Stacked Bar chart)
const FEE_QUARTERLY_DATA = [
  { quarter: 'Q1 (Apr–Jun)', Collected: 485000, Pending: 45000 },
  { quarter: 'Q2 (Jul–Sep)', Collected: 520000, Pending: 62000 },
  { quarter: 'Q3 (Oct–Dec)', Collected: 490000, Pending: 78000 },
  { quarter: 'Q4 (Jan–Mar)', Collected: 380000, Pending: 95000 },
];

// 3. Class-wise Academic Performance (Bar chart)
const ACADEMIC_PERFORMANCE_DATA = [
  { wing: 'Primary (1-5)', Distinction: 78, Average: 84 },
  { wing: 'Middle (6-8)', Distinction: 72, Average: 81 },
  { wing: 'Secondary (9-10)', Distinction: 85, Average: 88 },
  { wing: 'Sr. Sec (11-12)', Distinction: 82, Average: 86 },
];

// 4. Admissions Funnel Data
const ADMISSIONS_FUNNEL_DATA = [
  { stage: 'Initial Inquiries', count: 480, pct: '100%', fill: '#065F46' },
  { stage: 'Applications Submitted', count: 320, pct: '66.7%', fill: '#059669' },
  { stage: 'Documents Verified', count: 210, pct: '43.8%', fill: '#0D9488' },
  { stage: 'Seats Confirmed & Paid', count: 165, pct: '34.4%', fill: '#D97706' },
];

export const RoleDashboardCharts: React.FC<ChartsProps> = ({
  totalCollected,
  totalPending,
  totalExpenses,
  attendancePresent = 42,
  attendanceAbsent = 2,
  attendanceLeave = 1,
}) => {
  return (
    <div className="space-y-6">
      {/* Top 2 Primary Charts: Attendance Trend (Line) & Fee Collection vs Pending (Stacked Bar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 1. Attendance Trend (Line Chart) */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Attendance Pacing Trend</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                Weekly attendance trajectory vs. 90% statutory CBSE threshold
              </p>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              Avg 95.6%
            </span>
          </CardHeader>
          <div className="h-64 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={ATTENDANCE_TREND_DATA} margin={{ top: 10, right: 15, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.6} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis domain={[80, 100]} tick={{ fontSize: 12, fill: '#64748B' }} tickFormatter={(val) => `${val}%`} />
                <Tooltip
                  formatter={(val: any) => [`${val}%`, 'Attendance']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                  }}
                />
                <ReferenceLine y={90} stroke="#F59E0B" strokeDasharray="3 3" label={{ value: 'Min 90%', fill: '#D97706', fontSize: 10 }} />
                <Line
                  type="monotone"
                  dataKey="attendance"
                  stroke="#065F46"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#065F46', strokeWidth: 2, stroke: '#FFFFFF' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Classroom Roll Call: <strong className="text-slate-900 dark:text-white font-semibold">{attendancePresent} Present</strong></span>
            <span>Absentees Flagged: <strong className="text-rose-600 font-semibold">{attendanceAbsent} Students</strong></span>
          </div>
        </Card>

        {/* 2. Fee Collection vs Pending (Stacked Bar Chart) */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Fee Collection vs. Pending Dues</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                Quarterly tuition realization and outstanding recovery balances
              </p>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              FY 2026–27
            </span>
          </CardHeader>
          <div className="h-64 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={FEE_QUARTERLY_DATA} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.6} />
                <XAxis dataKey="quarter" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(val) => `₹${val / 1000}k`} />
                <Tooltip
                  formatter={(val: any) => formatCurrency(Number(val))}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Bar dataKey="Collected" stackId="a" fill="#065F46" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Pending" stackId="a" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Total Realized: <strong className="text-emerald-800 dark:text-emerald-300 font-semibold">{formatCurrency(totalCollected)}</strong></span>
            <span>Total Outstanding: <strong className="text-amber-600 font-semibold">{formatCurrency(totalPending)}</strong></span>
          </div>
        </Card>
      </div>

      {/* Bottom 2 Supporting Charts: Class-wise Academic Performance (Bar) & Admissions Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 3. Class-wise Academic Performance */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Academic Wing Performance</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                Term examination distinction rate vs school grade point average
              </p>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
              CBSE / ICSE
            </span>
          </CardHeader>
          <div className="h-60 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ACADEMIC_PERFORMANCE_DATA} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.6} />
                <XAxis dataKey="wing" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(val) => `${val}%`} />
                <Tooltip
                  formatter={(val: any) => [`${val}%`, '']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Bar dataKey="Distinction" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Average" fill="#065F46" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Overall School Index: <strong className="text-teal-700 dark:text-teal-400 font-semibold">84.8% (Exemplary A1)</strong></span>
            <span>Board Mock Readiness: <strong className="text-emerald-800 dark:text-emerald-300 font-semibold">98.5%</strong></span>
          </div>
        </Card>

        {/* 4. Admissions Funnel */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Admissions Pipeline Funnel</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                Prospective intake conversion from initial inquiry to enrollment
              </p>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              Session 2026–27
            </span>
          </CardHeader>

          <div className="h-60 w-full flex flex-col justify-center space-y-3 px-2">
            {ADMISSIONS_FUNNEL_DATA.map((item) => (
              <div key={item.stage} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{item.stage}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{item.count}</span>
                    <span className="text-[11px] text-slate-400 tabular-nums">({item.pct})</span>
                  </div>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: item.pct, backgroundColor: item.fill }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Total Enquiries: <strong className="text-slate-900 dark:text-white font-semibold">480</strong></span>
            <span>Target Capacity: <strong className="text-teal-700 dark:text-teal-400 font-semibold">180 Seats (91% Filled)</strong></span>
          </div>
        </Card>
      </div>
    </div>
  );
};
