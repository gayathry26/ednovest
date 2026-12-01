import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'success' | 'ghost' | 'teal' | 'soft';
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
    'inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B]/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer';

  const variants = {
    primary:
      'bg-[#F2545B] hover:bg-[#E0434A] text-white shadow-[0_4px_14px_rgba(242,84,91,0.28)] active:scale-[0.98]',
    secondary:
      'bg-[#14142B] hover:bg-[#232346] text-white shadow-xs active:scale-[0.98]',
    soft:
      'bg-[#FFF0F1] hover:bg-[#FFE0E3] text-[#F2545B] active:scale-[0.98]',
    teal:
      'bg-[#E6F8FA] hover:bg-[#D1F2F6] text-[#0E7490] active:scale-[0.98]',
    success:
      'bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-xs active:scale-[0.98]',
    outline:
      'border border-[#E2E5EE] text-[#14142B] bg-white hover:bg-[#F5F6FA] hover:border-[#D5D9E5]',
    danger:
      'bg-[#E0434A] hover:bg-[#C83239] text-white shadow-xs active:scale-[0.98]',
    ghost:
      'text-[#6B7280] hover:bg-[#F5F6FA] hover:text-[#14142B]',
  };

  const sizes = {
    xs: 'px-2.5 py-1 text-xs gap-1 rounded-lg',
    sm: 'px-3.5 py-1.5 text-xs gap-1.5 rounded-xl',
    md: 'px-4 py-2 text-sm gap-2 rounded-xl',
    lg: 'px-5 py-2.5 text-sm gap-2 rounded-xl',
  };

  return (
    <button
      className={twMerge(clsx(baseStyles, variants[variant] || variants.primary, sizes[size], className))}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin mr-1" />
      ) : (
        leftIcon
      )}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};
