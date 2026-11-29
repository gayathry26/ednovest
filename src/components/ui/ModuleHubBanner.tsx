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
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#525252] hover:text-[#990000] hover:bg-[#FFF1F1] rounded-lg transition-colors border border-[#EAEAEA] cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#990000]" />
            <span>{isOpen ? 'Hide Feature Cards' : 'Feature Navigation'}</span>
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
    </div>
  );
};
