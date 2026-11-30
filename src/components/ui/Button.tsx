import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'success' | 'ghost' | 'teal' | 'pastel';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-xl transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer';

  const variants = {
    primary:
      'bg-[#4F46E5] hover:bg-[#4338CA] text-white focus:ring-indigo-500/30 shadow-xs active:scale-[0.99] dark:bg-indigo-600 dark:hover:bg-indigo-500',
    secondary:
      'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/60 focus:ring-indigo-500/30 shadow-xs active:scale-[0.99] dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60',
    outline:
      'border border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 focus:ring-indigo-500/20 shadow-xs active:scale-[0.99]',
    pastel:
      'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200/80 focus:ring-purple-500/30 shadow-xs active:scale-[0.99]',
    teal:
      'bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/80 focus:ring-teal-500/30 shadow-xs active:scale-[0.99]',
    success:
      'bg-emerald-600 hover:bg-emerald-700 text-white focus:ring-emerald-500/40 shadow-xs active:scale-[0.99]',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white focus:ring-rose-500/40 shadow-xs active:scale-[0.99]',
    ghost:
      'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white focus:ring-indigo-500/20',
  };

  const sizes = {
    xs: 'px-2.5 py-1 text-xs gap-1 rounded-lg',
    sm: 'px-3 py-1.5 text-xs font-medium gap-1.5 rounded-lg',
    md: 'px-4 py-2 text-sm font-medium gap-2 rounded-xl',
    lg: 'px-5 py-2.5 text-base font-medium gap-2.5 rounded-xl',
  };

  return (
    <button
      className={twMerge(clsx(baseStyles, variants[variant], sizes[size], className))}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <svg className="animate-spin -ml-0.5 mr-1.5 h-3.5 w-3.5 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      ) : (
        leftIcon
      )}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};
