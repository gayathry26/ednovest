import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className,
  hoverEffect = false,
  ...props
}) => {
  return (
    <div
      className={twMerge(
        clsx(
          'bg-white rounded-[20px] border border-[rgba(20,20,43,0.04)] shadow-[0_4px_24px_rgba(20,20,43,0.06)] p-6 transition-all duration-150',
          hoverEffect && 'hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgba(20,20,43,0.09)]',
          className
        )
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={twMerge(
        clsx('flex items-center justify-between pb-3.5 mb-4 border-b border-[#F0F2F7]', className)
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  children,
  className,
  ...props
}) => {
  return (
    <h3
      className={twMerge(
        clsx('text-[18px] font-semibold text-[#14142B] leading-snug tracking-tight', className)
      )}
      {...props}
    >
      {children}
    </h3>
  );
};
