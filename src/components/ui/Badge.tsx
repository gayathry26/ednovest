import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'slate' | 'green' | 'emerald' | 'teal' | 'blue' | 'amber' | 'rose' | 'indigo' | 'purple' | 'red' | 'dark-red';
  size?: 'xs' | 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  className,
  variant = 'slate',
  size = 'sm',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center font-semibold rounded-full border leading-none';

  const variants = {
    slate: 'bg-[#F5F5F5] text-[#171717] border-[#EAEAEA]',
    red: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]',
    'dark-red': 'bg-[#990000] text-white border-[#800000]',
    green: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]',
    emerald: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]',
    teal: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]', // Redirected from teal to brand red
    blue: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]', // Redirected from blue to brand red
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]',
    indigo: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]', // Redirected to brand red
    purple: 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]', // Redirected to brand red
  };

  const sizes = {
    xs: 'px-2.5 py-0.5 text-xs font-semibold',
    sm: 'px-3 py-1 text-[12.5px] font-semibold',
    md: 'px-3.5 py-1.5 text-[13px] font-semibold',
  };

  return (
    <span
      suppressHydrationWarning
      className={twMerge(clsx(baseStyles, variants[variant], sizes[size], className))}
      {...props}
    >
      {children}
    </span>
  );
};
