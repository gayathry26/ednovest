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
    <div className="bg-white border border-[#EAEAEA] p-4 sm:p-5 rounded-xl shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#FFF1F1] border border-[#FECACA] text-[#990000] flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-bold text-[#171717] tracking-tight">
              {title}
            </h1>
            {badge && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF1F1] text-[#990000] border border-[#FECACA]">
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-[#525252] mt-0.5 max-w-2xl font-normal leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};
