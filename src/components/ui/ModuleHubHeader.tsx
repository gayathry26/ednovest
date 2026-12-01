'use client';

import React from 'react';

export interface ModuleHubHeaderProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  badge?: string;
  actions?: React.ReactNode;
}

export const ModuleHubHeader: React.FC<ModuleHubHeaderProps> = ({
  icon: Icon,
  title,
  description,
  badge,
  actions,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center shrink-0">
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#14142B] tracking-tight">
              {title}
            </h1>
            {badge && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#E6F8FA] text-[#0E7490]">
                {badge}
              </span>
            )}
          </div>
          <p className="text-sm text-[#6B7280] mt-1 max-w-3xl leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};
