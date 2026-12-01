'use client';

import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | 'slate'
    | 'coral'
    | 'cyan'
    | 'indigo'
    | 'blue'
    | 'lavender'
    | 'mint'
    | 'peach'
    | 'pink'
    | 'yellow'
    | 'green'
    | 'emerald'
    | 'teal'
    | 'amber'
    | 'rose'
    | 'red'
    | 'dark-red'
    | 'purple'
    | 'pending'
    | 'success'
    | 'danger'
    | 'info';
  size?: 'xs' | 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  className,
  variant = 'slate',
  size = 'sm',
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center font-semibold rounded-full leading-none shrink-0 transition-colors select-none';

  const variants: Record<string, string> = {
    slate: 'bg-[#F3F4F8] text-[#6B7280]',
    coral: 'bg-[#FFF0F1] text-[#F2545B]',
    pink: 'bg-[#FFD6DC]/60 text-[#BE123C]',
    cyan: 'bg-[#E6F8FA] text-[#0E7490]',
    info: 'bg-[#E6F8FA] text-[#0E7490]',
    blue: 'bg-[#E6F8FA] text-[#0E7490]',
    teal: 'bg-[#E6F8FA] text-[#0E7490]',
    lavender: 'bg-[#F3EEFE] text-[#6D28D9]',
    purple: 'bg-[#F3EEFE] text-[#6D28D9]',
    indigo: 'bg-[#F3EEFE] text-[#6D28D9]',
    mint: 'bg-[#DCFCE7] text-[#15803D]',
    green: 'bg-[#DCFCE7] text-[#15803D]',
    emerald: 'bg-[#DCFCE7] text-[#15803D]',
    success: 'bg-[#DCFCE7] text-[#15803D]',
    yellow: 'bg-[#FEF9C3] text-[#A16207]',
    amber: 'bg-[#FEF9C3] text-[#A16207]',
    pending: 'bg-[#FEF9C3] text-[#A16207]',
    peach: 'bg-[#FFF1EB] text-[#C2410C]',
    rose: 'bg-[#FFE4E6] text-[#E0434A]',
    red: 'bg-[#FFE4E6] text-[#E0434A]',
    danger: 'bg-[#FFE4E6] text-[#E0434A]',
    'dark-red': 'bg-[#F2545B] text-white',
  };

  const sizes = {
    xs: 'px-2.5 py-1 text-[11px]',
    sm: 'px-3 py-1 text-[11.5px]',
    md: 'px-3.5 py-1.5 text-xs',
  };

  return (
    <span
      suppressHydrationWarning
      className={twMerge(clsx(baseStyles, variants[variant] || variants.slate, sizes[size], className))}
      {...props}
    >
      {children}
    </span>
  );
};
