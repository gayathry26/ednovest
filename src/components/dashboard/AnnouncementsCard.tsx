'use client';

import React from 'react';
import Link from 'next/link';
import { Megaphone, Bell } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { formatDate } from '@/lib/formatters';

export interface AnnouncementsCardProps {
  announcements: any[];
  className?: string;
}

function relativeTimeLabel(dateVal?: string | Date): string {
  if (!dateVal) return 'Today';
  const dt = new Date(dateVal);
  if (isNaN(dt.getTime())) return 'Recent';
  const diffHours = Math.floor((Date.now() - dt.getTime()) / 3600000);
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return `${diffDays}d ago`;
  return formatDate(dt, 'dd MMM');
}

export const AnnouncementsCard: React.FC<AnnouncementsCardProps> = ({
  announcements = [],
  className = '',
}) => {
  const items = announcements.slice(0, 3);

  return (
    <Card hoverEffect className={`p-6 flex flex-col justify-between gap-4 h-full min-h-[300px] ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight tracking-tight">
            Announcements
          </h3>
          <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">
            Latest school circulars
          </p>
        </div>
        <Link
          href="/dashboard/communication"
          className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B] transition-colors shrink-0"
        >
          View all
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 space-y-1.5">
          <div className="w-10 h-10 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </div>
          <p className="text-[13px] font-semibold text-[#14142B]">No announcements yet</p>
          <p className="text-[11px] text-[#8E93A6]">School notices will appear here.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#F0F2F7] flex-1 flex flex-col justify-center">
          {items.map((ann, idx) => (
            <Link
              key={ann.id}
              href="/dashboard/communication"
              className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3 hover:bg-[#FAFBFD] -mx-2 px-2 rounded-xl transition-colors group"
            >
              <div className="w-8 h-8 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center shrink-0 mt-0.5">
                <Megaphone className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-[#14142B] group-hover:text-[#F2545B] truncate transition-colors">
                    {ann.title}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8E93A6] shrink-0 tabular-nums">
                    {idx === 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F2545B]" title="Unread" />
                    )}
                    {relativeTimeLabel(ann.publishedAt || ann.createdAt)}
                  </span>
                </div>
                <p className="text-[12px] text-[#6B7280] line-clamp-1 mt-0.5">
                  {ann.content}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
};
