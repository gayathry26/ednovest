'use client';

import React, { useState } from 'react';
import { MODULE_HUBS } from '@/lib/moduleHubs';
import { ModuleHubHeader } from './ModuleHubHeader';
import { FeatureGrid } from './FeatureGrid';
import { ChevronDown, ChevronUp, LayoutGrid } from 'lucide-react';
import { useRbac } from '@/components/rbac/RbacProvider';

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
  const { rbac } = useRbac();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const effectiveRole = rbac?.primaryRole || userRole;

  // Hide Admin Module Hub feature card grids for Principal, Faculty, Accountant, Parent & Student
  if (effectiveRole && !['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(effectiveRole)) {
    return null;
  }

  const config = MODULE_HUBS[moduleId];

  if (!config) return null;

  return (
    <div className="space-y-4 mb-6">
      <ModuleHubHeader
        icon={config.icon}
        title={config.title}
        description={config.description}
        badge={config.badge}
        actions={
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#6B7280] hover:text-[#F2545B] bg-white hover:bg-[#FFF0F1] rounded-full transition-all shadow-[0_2px_10px_rgba(20,20,43,0.05)] cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#F2545B]" />
            <span>{isOpen ? 'Hide Cards' : 'Show Modules'}</span>
            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        }
      />

      {isOpen && (
        <FeatureGrid
          items={config.items}
          userRole={userRole}
          columns={4}
          className="animate-in fade-in duration-150"
        />
      )}

      {/* Target anchor for smooth scrolling on card selection */}
      <div id="module-content-area" className="scroll-mt-6" />
    </div>
  );
};
