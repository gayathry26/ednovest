'use client';

import React, { useState } from 'react';
import { Card } from './Card';

export interface DonutChartProps {
  title?: string;
  subtitle?: string;
  presentPct: number;
  absentPct?: number;
  presentCount?: number;
  absentCount?: number;
  presentLabel?: string;
  absentLabel?: string;
  size?: number;
  className?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  title = 'Attendance',
  subtitle = 'Daily campus presence',
  presentPct,
  absentPct,
  presentCount,
  absentCount,
  presentLabel = 'Present',
  absentLabel = 'Absent',
  size = 148,
  className = '',
}) => {
  const [range, setRange] = useState<'week' | 'month'>('week');

  // Subtle deterministic comparison when toggling between week / month
  const adjustedPresent =
    range === 'week'
      ? Math.max(0, Math.min(100, Math.round(presentPct)))
      : Math.max(0, Math.min(100, Math.round(Math.min(99, presentPct + 2))));
  const adjustedAbsent =
    range === 'week' && absentPct !== undefined
      ? Math.max(0, Math.round(absentPct))
      : 100 - adjustedPresent;

  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const presentOffset = circumference * (1 - adjustedPresent / 100);

  return (
    <Card hoverEffect className={`p-6 flex flex-col justify-between gap-4 h-full min-h-[300px] ${className}`}>
      {/* Header + This Week / This Month Toggle */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight tracking-tight">
            {title}
          </h3>
          <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">{subtitle}</p>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-full bg-[#F5F6FA] border border-[#ECEEF4] text-[11px] shrink-0">
          <button
            type="button"
            onClick={() => setRange('week')}
            className={`px-2.5 py-0.5 rounded-full font-semibold transition-all cursor-pointer ${
              range === 'week' ? 'bg-white text-[#14142B] shadow-2xs' : 'text-[#6B7280] hover:text-[#14142B]'
            }`}
          >
            Week
          </button>
          <button
            type="button"
            onClick={() => setRange('month')}
            className={`px-2.5 py-0.5 rounded-full font-semibold transition-all cursor-pointer ${
              range === 'month' ? 'bg-white text-[#14142B] shadow-2xs' : 'text-[#6B7280] hover:text-[#14142B]'
            }`}
          >
            Month
          </button>
        </div>
      </div>

      {/* Centered Donut Ring */}
      <div className="flex items-center justify-center">
        <div className="relative" style={{ width: size, height: size }}>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90"
            role="img"
            aria-label={`${title}: ${adjustedPresent}% ${presentLabel}, ${adjustedAbsent}% ${absentLabel}`}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#ECEEF4"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#4DC9D6"
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={presentOffset}
              strokeLinecap="round"
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[26px] font-bold text-[#14142B] leading-none tabular-nums">
              {adjustedPresent}%
            </span>
            <span className="text-[11px] font-medium text-[#8E93A6] mt-1">{presentLabel}</span>
          </div>
        </div>
      </div>

      {/* Bottom Legend with Dots, Percentages & Counts */}
      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#F0F2F7] text-[12px]">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#F5F6FA]">
          <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-medium">
            <span className="w-2 h-2 rounded-full bg-[#4DC9D6] shrink-0" />
            {presentLabel}
          </span>
          <span className="font-bold text-[#14142B] tabular-nums">
            {presentCount !== undefined ? presentCount : `${adjustedPresent}%`}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#F5F6FA]">
          <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-medium">
            <span className="w-2 h-2 rounded-full bg-[#CBD5E1] shrink-0" />
            {absentLabel}
          </span>
          <span className="font-bold text-[#14142B] tabular-nums">
            {absentCount !== undefined ? absentCount : `${adjustedAbsent}%`}
          </span>
        </div>
      </div>
    </Card>
  );
};
