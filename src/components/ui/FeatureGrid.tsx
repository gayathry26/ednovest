'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

export interface FeatureCardItem {
  id?: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
  badge?: string;
  roles?: string[];
  isPrimary?: boolean;
}

export interface FeatureGridProps {
  items: FeatureCardItem[];
  userRole?: string;
  columns?: 2 | 3 | 4 | 5;
  className?: string;
}

export const FeatureGrid: React.FC<FeatureGridProps> = ({
  items,
  userRole,
  columns = 4,
  className = '',
}) => {
  const visibleItems = items.filter(
    (item) => !item.roles || !userRole || item.roles.includes(userRole)
  );

  const colClasses = {
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  }[columns];

  return (
    <div className={`grid ${colClasses} gap-3 sm:gap-4 ${className}`}>
      {visibleItems.map((item, idx) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id || item.title || idx}
            href={item.href}
            className="group bg-white border border-[#EAEAEA] hover:border-[#FECACA] hover:shadow-xs p-4 rounded-xl transition-all flex flex-col justify-between min-h-[120px] relative overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#FFF1F1] border border-[#FECACA] text-[#990000] flex items-center justify-center shrink-0 transition-colors group-hover:bg-[#990000] group-hover:text-white">
                  <Icon className="w-4 h-4" />
                </div>
                {item.badge && (
                  <Badge variant="red" size="xs">
                    {item.badge}
                  </Badge>
                )}
              </div>
              <h4 className="text-xs sm:text-sm font-bold text-[#171717] group-hover:text-[#990000] transition-colors leading-tight">
                {item.title}
              </h4>
              <p className="text-[11px] text-[#525252] mt-1 line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="mt-3 pt-2 border-t border-[#EAEAEA] flex items-center justify-between text-[11px] font-semibold text-[#525252] group-hover:text-[#990000]">
              <span>Open Module</span>
              <ChevronRight className="w-3.5 h-3.5 transform group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        );
      })}
    </div>
  );
};
