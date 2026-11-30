'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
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

// Cycling pastel palette for feature cards
const PASTEL_STYLES = [
  {
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    text: 'text-[#4F46E5] dark:text-indigo-400',
    border: 'border-indigo-100 dark:border-indigo-900/50',
    hoverBg: 'group-hover:bg-[#4F46E5] group-hover:text-white group-hover:border-[#4F46E5]',
  },
  {
    bg: 'bg-sky-50 dark:bg-sky-950/40',
    text: 'text-sky-700 dark:text-sky-300',
    border: 'border-sky-100 dark:border-sky-900/50',
    hoverBg: 'group-hover:bg-sky-600 group-hover:text-white group-hover:border-sky-600',
  },
  {
    bg: 'bg-purple-50 dark:bg-purple-950/40',
    text: 'text-purple-700 dark:text-purple-300',
    border: 'border-purple-100 dark:border-purple-900/50',
    hoverBg: 'group-hover:bg-purple-600 group-hover:text-white group-hover:border-purple-600',
  },
  {
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-100 dark:border-emerald-900/50',
    hoverBg: 'group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600',
  },
  {
    bg: 'bg-orange-50 dark:bg-orange-950/40',
    text: 'text-orange-700 dark:text-orange-300',
    border: 'border-orange-100 dark:border-orange-900/50',
    hoverBg: 'group-hover:bg-orange-600 group-hover:text-white group-hover:border-orange-600',
  },
  {
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-100 dark:border-amber-900/50',
    hoverBg: 'group-hover:bg-amber-600 group-hover:text-white group-hover:border-amber-600',
  },
];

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
        const pastel = PASTEL_STYLES[idx % PASTEL_STYLES.length];

        return (
          <Link
            key={item.id || item.title || idx}
            href={item.href}
            onClick={() => handleCardClick(item.href)}
            className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-600/70 shadow-2xs hover:shadow-md p-5 rounded-2xl transition-all flex flex-col justify-between min-h-[168px] relative overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div
                  className={`w-10 h-10 rounded-xl ${pastel.bg} border ${pastel.border} ${pastel.text} flex items-center justify-center shrink-0 transition-all duration-200 ${pastel.hoverBg}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                {item.badge ? (
                  <Badge variant={item.badge.toLowerCase().includes('admin') ? 'yellow' : 'indigo'} size="xs">
                    {item.badge}
                  </Badge>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Active</span>
                  </span>
                )}
              </div>
              <h4 className="text-[16px] font-semibold text-slate-900 dark:text-white group-hover:text-[#4F46E5] dark:group-hover:text-indigo-400 transition-colors leading-snug font-heading">
                {item.title}
              </h4>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-[#4F46E5] dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
              <span>Open Module</span>
              <ArrowRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        );
      })}
    </div>
  );
};
