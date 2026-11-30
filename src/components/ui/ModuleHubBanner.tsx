'use client';

import React, { useState } from 'react';
import { MODULE_HUBS } from '@/lib/moduleHubs';
import { ModuleHubHeader } from './ModuleHubHeader';
import { FeatureGrid } from './FeatureGrid';
import { ChevronDown, ChevronUp, LayoutGrid } from 'lucide-react';

export interface ModuleHubBannerProps {
  moduleId: keyof typeof MODULE_HUBS;
  userRole?: string;
  defaultOpen?: boolean;
}

export const ModuleHubBanner: React.FC<ModuleHubBannerProps> = ({
  moduleId,
  userRole,
  defaultOpen = true,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const config = MODULE_HUBS[moduleId];

  if (!config) return null;

  return (
    <div className="space-y-3 mb-6">
      <ModuleHubHeader
        icon={config.icon}
        title={config.title}
        description={config.description}
        badge={config.badge}
        actions={
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors border border-slate-200 dark:border-emerald-950/60 cursor-pointer shadow-2xs"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>{isOpen ? 'Hide Cards' : 'Feature Cards'}</span>
            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        }
      />

      {isOpen && (
        <FeatureGrid
          items={config.items}
          userRole={userRole}
          columns={4}
          className="animate-in fade-in duration-200"
        />
      )}

      {/* Target anchor for smooth scrolling on card selection */}
      <div id="module-content-area" className="scroll-mt-6" />
    </div>
  );
};
