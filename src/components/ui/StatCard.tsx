'use client';

import React from 'react';
import { Card } from './Card';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  change?: string | { value: string; isPositive: boolean };
  trend?:
    | {
        value: string;
        isPositive: boolean;
      }
    | 'up'
    | 'down'
    | 'neutral'
    | string;
  variant?:
    | 'indigo'
    | 'blue'
    | 'lavender'
    | 'mint'
    | 'peach'
    | 'yellow'
    | 'emerald'
    | 'teal'
    | 'amber'
    | 'sky'
    | 'violet'
    | 'danger'
    | 'slate'
    | string;
  sparkline?: number[];
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  change,
  icon,
  trend,
  variant = 'indigo',
  sparkline,
  className,
}) => {
  const displaySubtitle = subtitle || (typeof change === 'string' ? change : undefined);
  const trendObj =
    typeof trend === 'object' && trend !== null && 'value' in trend
      ? trend
      : typeof change === 'object' && change !== null && 'value' in change
        ? change
        : null;

  const isUp = trendObj ? trendObj.isPositive : trend === 'up';
  const isDown = trendObj ? !trendObj.isPositive : trend === 'down';

  // Professional Soft Pastel Tint Icon Chips matching Design System
  const iconVariants: Record<string, { bg: string; text: string; border: string }> = {
    indigo: {
      bg: 'bg-indigo-50 dark:bg-indigo-950/40',
      text: 'text-[#4F46E5] dark:text-indigo-400',
      border: 'border-indigo-100 dark:border-indigo-800/50',
    },
    blue: {
      bg: 'bg-sky-50 dark:bg-sky-950/40',
      text: 'text-sky-700 dark:text-sky-300',
      border: 'border-sky-100 dark:border-sky-800/50',
    },
    lavender: {
      bg: 'bg-purple-50 dark:bg-purple-950/40',
      text: 'text-purple-700 dark:text-purple-300',
      border: 'border-purple-100 dark:border-purple-800/50',
    },
    mint: {
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      text: 'text-emerald-700 dark:text-emerald-300',
      border: 'border-emerald-100 dark:border-emerald-800/50',
    },
    peach: {
      bg: 'bg-orange-50 dark:bg-orange-950/40',
      text: 'text-orange-700 dark:text-orange-300',
      border: 'border-orange-100 dark:border-orange-800/50',
    },
    yellow: {
      bg: 'bg-amber-50 dark:bg-amber-950/40',
      text: 'text-amber-800 dark:text-amber-300',
      border: 'border-amber-100 dark:border-amber-800/50',
    },
    emerald: {
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      text: 'text-emerald-700 dark:text-emerald-300',
      border: 'border-emerald-100 dark:border-emerald-800/50',
    },
    teal: {
      bg: 'bg-teal-50 dark:bg-teal-950/40',
      text: 'text-teal-700 dark:text-teal-300',
      border: 'border-teal-100 dark:border-teal-800/50',
    },
    amber: {
      bg: 'bg-amber-50 dark:bg-amber-950/40',
      text: 'text-amber-700 dark:text-amber-300',
      border: 'border-amber-100 dark:border-amber-800/50',
    },
    sky: {
      bg: 'bg-sky-50 dark:bg-sky-950/40',
      text: 'text-sky-700 dark:text-sky-300',
      border: 'border-sky-100 dark:border-sky-800/50',
    },
    violet: {
      bg: 'bg-purple-50 dark:bg-purple-950/40',
      text: 'text-purple-700 dark:text-purple-300',
      border: 'border-purple-100 dark:border-purple-800/50',
    },
    danger: {
      bg: 'bg-rose-50 dark:bg-rose-950/40',
      text: 'text-rose-600 dark:text-rose-400',
      border: 'border-rose-100 dark:border-rose-900/50',
    },
    slate: {
      bg: 'bg-slate-100 dark:bg-slate-800',
      text: 'text-slate-600 dark:text-slate-400',
      border: 'border-slate-200 dark:border-slate-700',
    },
  };

  const currentTheme = iconVariants[variant] || iconVariants.indigo;

  // Render SVG mini sparkline
  const renderSparkline = () => {
    const points = sparkline && sparkline.length >= 4
      ? sparkline
      : isDown
        ? [28, 24, 26, 18, 16, 20, 12, 10]
        : [10, 14, 12, 19, 17, 23, 26, 30];

    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const width = 80;
    const height = 28;

    const pathD = points
      .map((val, idx) => {
        const x = (idx / (points.length - 1)) * width;
        const y = height - ((val - min) / range) * (height - 6) - 3;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

    const strokeColor = isDown ? '#DC2626' : '#10B981';

    return (
      <svg width={width} height={height} className="overflow-visible shrink-0 opacity-80">
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  return (
    <Card hoverEffect className={twMerge('relative p-5 flex flex-col justify-between h-[152px] rounded-2xl border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-md transition-all', className)}>
      {/* Top Header: Label & Icon Chip */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
          {title}
        </span>

        {icon && (
          <div
            className={clsx(
              'w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 transition-transform group-hover:scale-105',
              currentTheme.bg,
              currentTheme.text,
              currentTheme.border
            )}
          >
            {icon}
          </div>
        )}
      </div>

      {/* Middle Value: Big 30-32px bold tabular numbers */}
      <div className="flex items-baseline justify-between gap-2 mt-1">
        <div className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
          {value}
        </div>
        {renderSparkline()}
      </div>

      {/* Bottom Metadata & Trend indicator */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/80">
        <span className="truncate">{displaySubtitle || 'Updated real-time'}</span>

        {trendObj && (
          <span
            className={clsx(
              'inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-xs shrink-0',
              trendObj.isPositive
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800/50'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-100 dark:border-rose-900/50'
            )}
          >
            {trendObj.isPositive ? (
              <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400" />
            )}
            <span>{trendObj.value}</span>
          </span>
        )}
      </div>
    </Card>
  );
};
