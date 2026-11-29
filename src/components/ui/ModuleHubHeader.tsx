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
    <div className="bg-white border border-[#EAEAEA] p-5 sm:p-6 rounded-2xl shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-xl bg-[#FFF1F1] border border-[#FECACA] text-[#990000] flex items-center justify-center shrink-0">
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#171717] tracking-tight leading-snug">
              {title}
            </h1>
            {badge && (
              <span className="px-2.5 py-0.5 rounded-full text-[12.5px] font-semibold bg-[#FFF1F1] text-[#990000] border border-[#FECACA]">
                {badge}
              </span>
            )}
          </div>
          <p className="text-[14.5px] text-[#525252] mt-1 max-w-3xl font-normal leading-relaxed">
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
