import React from 'react';
import { Card } from './Card';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { clsx } from 'clsx';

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
  variant?: 'blue' | 'teal' | 'green' | 'amber' | 'rose' | 'slate' | 'emerald' | 'indigo' | 'purple' | string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  change,
  icon,
  trend,
  variant = 'blue',
}) => {
  const displaySubtitle = subtitle || (typeof change === 'string' ? change : undefined);
  const trendObj =
    typeof trend === 'object' && trend !== null && 'value' in trend
      ? trend
      : typeof change === 'object' && change !== null && 'value' in change
        ? change
        : null;
  const iconVariants: Record<string, string> = {
    red: 'bg-[#FFF1F1] text-[#990000]',
    'dark-red': 'bg-[#FFF1F1] text-[#800000]',
    blue: 'bg-[#FFF1F1] text-[#990000]',
    teal: 'bg-[#FFF1F1] text-[#C00000]',
    green: 'bg-[#FFF1F1] text-[#990000]',
    emerald: 'bg-[#FFF1F1] text-[#990000]',
    indigo: 'bg-[#FFF1F1] text-[#990000]',
    amber: 'bg-[#FEF3C7] text-[#D97706]',
    rose: 'bg-[#FFF1F1] text-[#DC2626]',
    slate: 'bg-[#F5F5F5] text-[#737373]',
  };

  return (
    <Card hoverEffect className="relative overflow-hidden p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm sm:text-[14.5px] font-semibold text-[#525252] tracking-normal">{title}</p>
          <p className="text-[28px] sm:text-3xl font-black text-[#171717] tracking-tight leading-none my-1.5">{value}</p>
          {displaySubtitle && <p className="text-[13px] text-[#737373] leading-normal">{displaySubtitle}</p>}
        </div>
        <div className={clsx('w-12 h-12 rounded-xl shrink-0 flex items-center justify-center [&_svg]:w-6 [&_svg]:h-6', iconVariants[variant] || iconVariants.blue)}>
          {icon}
        </div>
      </div>

      {trendObj && (
        <div className="mt-3.5 pt-3 border-t border-[#EAEAEA] flex items-center gap-1.5 text-[13px] font-medium">
          {trendObj.isPositive ? (
            <span className="flex items-center text-[#990000] font-bold">
              <ArrowUpRight className="w-4 h-4 mr-0.5" />
              {trendObj.value}
            </span>
          ) : (
            <span className="flex items-center text-[#DC2626] font-bold">
              <ArrowDownRight className="w-4 h-4 mr-0.5" />
              {trendObj.value}
            </span>
          )}
          <span className="text-[#737373] font-normal">vs previous month</span>
        </div>
      )}
    </Card>
  );
};
