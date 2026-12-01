'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { PASTEL_TILE_CLASSES } from '@/lib/designSystem';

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
    <div className={`grid ${colClasses} gap-5 ${className}`}>
      {visibleItems.map((item, idx) => {
        const Icon = item.icon;
        const pastel = PASTEL_TILE_CLASSES[idx % PASTEL_TILE_CLASSES.length];

        return (
          <Link
            key={item.id || item.title || idx}
            href={item.href}
            onClick={() => handleCardClick(item.href)}
            className="group bg-white rounded-[18px] shadow-[0_4px_20px_rgba(20,20,43,0.06)] hover-lift p-5 flex flex-col justify-between min-h-[168px] relative overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3.5">
                <div
                  className={`w-11 h-11 rounded-2xl ${pastel.bg} ${pastel.text} flex items-center justify-center shrink-0 transition-all duration-150 ${pastel.hoverBg}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                {item.badge ? (
                  <Badge
                    variant={item.badge.toLowerCase().includes('admin') ? 'yellow' : 'cyan'}
                    size="xs"
                  >
                    {item.badge}
                  </Badge>
                ) : (
                  <Badge variant="mint" size="xs">
                    Active
                  </Badge>
                )}
              </div>
              <h4 className="text-[15px] font-semibold text-[#14142B] group-hover:text-[#F2545B] transition-colors leading-snug">
                {item.title}
              </h4>
              <p className="text-[13px] text-[#6B7280] mt-1.5 line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[#F2F3F8] flex items-center justify-between text-xs font-semibold text-[#F2545B]">
              <span>Open Module</span>
              <ArrowRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        );
      })}
    </div>
  );
};
