'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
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
    <div className={`grid ${colClasses} gap-4 sm:gap-4.5 ${className}`}>
      {visibleItems.map((item, idx) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id || item.title || idx}
            href={item.href}
            onClick={() => handleCardClick(item.href)}
            className="group bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700/70 hover-lift shadow-soft p-5 rounded-xl transition-all flex flex-col justify-between min-h-[160px] relative overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0 transition-all duration-200 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600">
                  <Icon className="w-5 h-5" />
                </div>
                {item.badge ? (
                  <Badge variant={item.badge.toLowerCase().includes('admin') ? 'amber' : 'indigo'} size="xs">
                    {item.badge}
                  </Badge>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Active</span>
                  </span>
                )}
              </div>
              <h4 className="text-[15px] font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-snug font-heading">
                {item.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              <span>Open Module</span>
              <ArrowRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        );
      })}
    </div>
  );
};
