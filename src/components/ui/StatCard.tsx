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
    | 'coral'
    | 'cyan'
    | 'yellow'
    | 'lavender'
    | 'mint'
    | 'peach'
    | 'pink'
    | 'indigo'
    | 'blue'
    | 'emerald'
    | 'teal'
    | 'amber'
    | 'sky'
    | 'violet'
    | 'danger'
    | 'slate'
    | string;
  sparkline?: number[];
  compact?: boolean;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  change,
  icon,
  trend,
  variant = 'coral',
  sparkline,
  compact = false,
  className,
}) => {
  const displaySubtitle = subtitle || (typeof change === 'string' ? change : undefined);
  const trendObj =
    typeof trend === 'object' && trend !== null && 'value' in trend
      ? trend
      : typeof change === 'object' && change !== null && 'value' in change
        ? change
        : null;

  const isCoralAccent = variant === 'coral' || variant === 'danger' || variant === 'indigo' || variant === 'emerald';

  const iconToneMap: Record<string, string> = {
    coral: 'bg-[#FFF0F1] text-[#F2545B]',
    danger: 'bg-[#FFF0F1] text-[#F2545B]',
    pink: 'bg-[#FFF0F2] text-[#F2545B]',
    cyan: 'bg-[#E6F8FA] text-[#0E7490]',
    blue: 'bg-[#E6F8FA] text-[#0E7490]',
    sky: 'bg-[#E6F8FA] text-[#0E7490]',
    teal: 'bg-[#E6F8FA] text-[#0E7490]',
    lavender: 'bg-[#F3EEFE] text-[#6D28D9]',
    violet: 'bg-[#F3EEFE] text-[#6D28D9]',
    indigo: 'bg-[#FFF0F1] text-[#F2545B]',
    mint: 'bg-[#E7F8EE] text-[#15803D]',
    emerald: 'bg-[#FFF0F1] text-[#F2545B]',
    peach: 'bg-[#FFF1EB] text-[#C2410C]',
    yellow: 'bg-[#FEF9C3] text-[#A16207]',
    amber: 'bg-[#FEF9C3] text-[#A16207]',
    slate: 'bg-[#F3F4F8] text-[#6B7280]',
  };

  const iconTone = iconToneMap[variant] || 'bg-[#FFF0F1] text-[#F2545B]';

  if (compact) {
    // Mini inline SVG sparkline when sparkline data is provided
    const renderSparkline = () => {
      if (!sparkline || sparkline.length < 2) return null;
      const min = Math.min(...sparkline);
      const max = Math.max(...sparkline);
      const range = Math.max(1, max - min);
      const w = 58;
      const h = 24;
      const points = sparkline
        .map((v, i) => {
          const x = (i / (sparkline.length - 1)) * w;
          const y = h - ((v - min) / range) * (h - 6) - 3;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
      return (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible" aria-hidden="true">
          <polyline
            fill="none"
            stroke="#F2545B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
        </svg>
      );
    };

    return (
      <Card
        hoverEffect
        className={twMerge(
          'flex items-center gap-4 px-6 py-4 min-h-[96px] rounded-[20px]',
          className
        )}
      >
        {icon && (
          <div className={clsx('w-12 h-12 rounded-2xl flex items-center justify-center shrink-0', iconTone)}>
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#6B7280] truncate">{title}</p>
          <div className="flex items-baseline gap-2 mt-0.5">
            <p className="text-[28px] leading-none font-bold text-[#F2545B] tabular-nums">
              {value}
            </p>
            {trendObj && (
              <span
                className={clsx(
                  'inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                  trendObj.isPositive ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FFE4E6] text-[#E0434A]'
                )}
              >
                {trendObj.value}
              </span>
            )}
          </div>
          {displaySubtitle && (
            <p className="text-[12px] text-[#8E93A6] truncate mt-1">{displaySubtitle}</p>
          )}
        </div>
        {renderSparkline()}
      </Card>
    );
  }

  return (
    <Card
      hoverEffect
      className={twMerge(
        'relative p-5 flex flex-col justify-between gap-3 rounded-[18px]',
        className
      )}
    >
      <div className="flex items-center gap-4">
        {icon && (
          <div
            className={clsx(
              'w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-150',
              iconTone
            )}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#6B7280] truncate">{title}</p>
          <p
            className={clsx(
              'text-[26px] leading-tight font-bold tracking-tight tabular-nums mt-0.5',
              isCoralAccent ? 'text-[#F2545B]' : 'text-[#14142B]'
            )}
          >
            {value}
          </p>
        </div>
      </div>

      {(displaySubtitle || trendObj) && (
        <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280] pt-2.5 border-t border-[#F2F3F8]">
          <span className="truncate">{displaySubtitle || 'Updated today'}</span>
          {trendObj && (
            <span
              className={clsx(
                'inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-[11px] shrink-0',
                trendObj.isPositive
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#FFE4E6] text-[#E0434A]'
              )}
            >
              {trendObj.isPositive ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              <span>{trendObj.value}</span>
            </span>
          )}
        </div>
      )}
    </Card>
  );
};
