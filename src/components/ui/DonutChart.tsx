'use client';

import React from 'react';
import { Card } from './Card';

export interface DonutChartProps {
  title?: string;
  presentPct: number;
  absentPct?: number;
  presentLabel?: string;
  absentLabel?: string;
  size?: number;
  className?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  title = 'Attendance',
  presentPct,
  absentPct,
  presentLabel = 'Present',
  absentLabel = 'Absent',
  size = 136,
  className = '',
}) => {
  const clampedPresent = Math.max(0, Math.min(100, Math.round(presentPct)));
  const computedAbsent =
    absentPct !== undefined ? Math.max(0, Math.round(absentPct)) : 100 - clampedPresent;

  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const presentOffset = circumference * (1 - clampedPresent / 100);

  return (
    <Card className={`p-5 flex flex-col justify-between ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-bold text-[#14142B]">{title}</h3>
        <div className="space-y-1 text-[11px] font-medium text-[#6B7280]">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#7AD7E2] shrink-0" />
            <span>
              {presentLabel} <strong className="text-[#14142B] font-semibold">{clampedPresent}%</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#D8DCE6] shrink-0" />
            <span>
              {absentLabel} <strong className="text-[#14142B] font-semibold">{computedAbsent}%</strong>
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center pt-3 pb-1">
        <div className="relative" style={{ width: size, height: size }}>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90"
          >
            {/* Light Grey Track */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#E5E7EB"
              strokeWidth={strokeWidth}
            />
            {/* Cyan Progress Arc with Rounded Ends */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#7AD7E2"
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={presentOffset}
              strokeLinecap="round"
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xl font-bold text-[#14142B] tabular-nums">
              {clampedPresent}%
            </span>
            <span className="text-[10.5px] font-medium text-[#A0A4B0]">
              {presentLabel}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
};
