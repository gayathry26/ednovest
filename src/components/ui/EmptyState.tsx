'use client';

import React from 'react';
import { Button } from './Button';
import { Illustration, IllustrationVariant } from './Illustration';

export interface EmptyStateProps {
  illustration?: IllustrationVariant;
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  illustration,
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 sm:p-12 bg-white rounded-[18px] shadow-[0_4px_20px_rgba(20,20,43,0.06)] ${className}`}
    >
      {illustration ? (
        <div className="mb-4">
          <Illustration variant={illustration} size={120} />
        </div>
      ) : icon ? (
        <div className="p-4 bg-[#FFF0F1] text-[#F2545B] rounded-2xl mb-3 flex items-center justify-center">
          {icon}
        </div>
      ) : (
        <div className="mb-4">
          <Illustration variant="no-search" size={110} />
        </div>
      )}

      <h3 className="text-base font-semibold text-[#14142B] mb-1.5">{title}</h3>
      <p className="text-sm text-[#6B7280] max-w-sm mb-5 leading-relaxed">{description}</p>

      <div className="flex items-center gap-2.5 flex-wrap justify-center">
        {secondaryActionLabel && onSecondaryAction && (
          <Button variant="outline" size="sm" onClick={onSecondaryAction}>
            {secondaryActionLabel}
          </Button>
        )}
        {actionLabel && onAction && (
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
};
