'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, ArrowUpRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/formatters';

export interface AssignmentStatsData {
  totalHomeworks: number;
  totalSubmissions: number;
  completedSubmissions: number;
  pendingSubmissions: number;
}

export interface AssignmentsStatusPanelProps {
  recentHomeworks?: any[];
  assignmentStats?: AssignmentStatsData;
}

export const AssignmentsStatusPanel: React.FC<AssignmentsStatusPanelProps> = ({
  recentHomeworks = [],
  assignmentStats,
}) => {
  const totalHomeworks = assignmentStats?.totalHomeworks ?? recentHomeworks.length;
  const totalSubmissions =
    assignmentStats?.totalSubmissions ??
    recentHomeworks.reduce((sum, hw) => sum + (hw.submissions?.length || 0), 0);
  const completedCount = assignmentStats?.completedSubmissions ?? totalSubmissions;
  const pendingCount = assignmentStats?.pendingSubmissions ?? Math.max(0, totalHomeworks - completedCount);
  const totalExpected = Math.max(completedCount + pendingCount, totalHomeworks, 1);
  const completionPct =
    totalHomeworks === 0 ? 0 : Math.min(100, Math.round((completedCount / totalExpected) * 100));

  const statusItems = recentHomeworks.slice(0, 3).map((hw) => {
    const subCount = hw.submissions?.length || 0;
    const isSubmitted = subCount > 0;
    return {
      id: hw.id,
      subject: hw.subject?.name || hw.title || 'Assignment',
      dueLabel: `Due ${formatDate(hw.dueDate, 'dd MMM')} · ${subCount} submitted`,
      status: isSubmitted ? 'Submitted' : 'Yet to submit',
    };
  });

  const stats = [
    { label: 'Total tasks', value: totalHomeworks, color: 'text-[#14142B]' },
    { label: 'Submissions', value: totalSubmissions, color: 'text-[#0891B2]' },
    { label: 'Active', value: recentHomeworks.length, color: 'text-[#7C3AED]' },
    { label: 'Completed', value: completedCount, color: 'text-[#16A34A]' },
    { label: 'Pending', value: pendingCount, color: 'text-[#F2545B]' },
    { label: 'Done rate', value: `${completionPct}%`, color: 'text-[#14142B]' },
  ];

  return (
    <div className="flex flex-col gap-6 h-full">
      <Card hoverEffect className="p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight tracking-tight">
              Assignments
            </h3>
            <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">
              Live homework &amp; submission metrics
            </p>
          </div>
          <Link
            href="/dashboard/homework"
            aria-label="Open assignments"
            className="w-8 h-8 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[#6B7280] hover:text-[#F2545B] flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {stats.map((s) => (
            <div
              key={s.label}
              className="px-3 py-2.5 rounded-2xl bg-[#F8F9FC] border border-[rgba(20,20,43,0.03)]"
            >
              <p className={`text-[18px] font-bold leading-tight tabular-nums ${s.color}`}>
                {s.value}
              </p>
              <p className="text-[11px] font-medium text-[#6B7280] truncate mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span className="text-[#6B7280]">
              <strong className="text-[#14142B] tabular-nums">{completedCount}</strong> of{' '}
              <strong className="text-[#14142B] tabular-nums">{totalExpected}</strong> completed
            </span>
            <span className="font-semibold text-[#16A34A] tabular-nums">{completionPct}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F2545B] to-[#22C55E] transition-all duration-500"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </Card>

      <Card hoverEffect className="p-6 flex flex-col justify-between gap-3 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight tracking-tight">
              Status
            </h3>
            <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">
              Recent submission updates
            </p>
          </div>
          <Link
            href="/dashboard/homework"
            className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors shrink-0"
          >
            View all
          </Link>
        </div>

        {statusItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-6 space-y-1.5">
            <div className="w-9 h-9 rounded-full bg-[#E7F8EE] text-[#16A34A] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-[13px] font-semibold text-[#14142B]">All caught up</p>
            <p className="text-[11px] text-[#8E93A6]">No homework tasks assigned yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F2F7]">
            {statusItems.map((item) => {
              const isSubmitted = item.status === 'Submitted';
              return (
                <Link
                  key={item.id}
                  href="/dashboard/homework"
                  className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3 hover:bg-[#FAFBFD] -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#14142B] truncate leading-snug">
                      {item.subject}
                    </p>
                    <p className="text-[11px] text-[#8E93A6] truncate mt-0.5">{item.dueLabel}</p>
                  </div>
                  <Badge variant={isSubmitted ? 'success' : 'pending'} size="xs">
                    {item.status}
                  </Badge>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
