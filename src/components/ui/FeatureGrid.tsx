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

  const handleCardClick = (href: string) => {
    if (typeof window === 'undefined') return;
    const [targetPath, queryStr] = href.split('?');
    const currentPath = window.location.pathname;

    if (queryStr) {
      const params = new URLSearchParams(queryStr);
      const action = params.get('action');
      const tab = params.get('tab');
      const filter = params.get('filter');
      const view = params.get('view');
      const metric = params.get('metric');

      window.dispatchEvent(
        new CustomEvent('edvonest:module-action', {
          detail: { href, targetPath, action, tab, filter, view, metric },
        })
      );
    } else if (targetPath === currentPath || href === currentPath) {
      window.dispatchEvent(
        new CustomEvent('edvonest:module-action', {
          detail: { href, targetPath, action: 'default', tab: 'default', filter: 'ALL', view: 'default', metric: 'default' },
        })
      );
    }

    if (targetPath === currentPath || href.startsWith('?')) {
      const contentAnchor = document.getElementById('module-content-area');
      if (contentAnchor) {
        contentAnchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <div className={`grid ${colClasses} gap-4 sm:gap-5 ${className}`}>
      {visibleItems.map((item, idx) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id || item.title || idx}
            href={item.href}
            onClick={() => handleCardClick(item.href)}
            className="group bg-white border border-[#EAEAEA] hover:border-[#FECACA] hover:shadow-xs p-5 rounded-2xl transition-all flex flex-col justify-between min-h-[165px] relative overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-[#FFF1F1] border border-[#FECACA] text-[#990000] flex items-center justify-center shrink-0 transition-colors group-hover:bg-[#990000] group-hover:text-white">
                  <Icon className="w-[22px] h-[22px]" />
                </div>
                {item.badge && (
                  <Badge variant="red" size="sm">
                    {item.badge}
                  </Badge>
                )}
              </div>
              <h4 className="text-[16.5px] font-semibold text-[#171717] group-hover:text-[#990000] transition-colors leading-snug">
                {item.title}
              </h4>
              <p className="text-sm font-normal text-[#525252] mt-2 line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[#EAEAEA] flex items-center justify-between text-[13.5px] font-semibold text-[#525252] group-hover:text-[#990000]">
              <span>Open Module</span>
              <ChevronRight className="w-4 h-4 transform group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        );
      })}
    </div>
  );
};
