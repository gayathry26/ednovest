'use client';

import React, { useState } from 'react';
import { Bell, Check, Clock, AlertTriangle, FileText, DollarSign, Calendar } from 'lucide-react';
import { formatDate } from '@/lib/formatters';
import { Illustration } from '@/components/ui/Illustration';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string | Date;
}

export const NotificationCenter: React.FC<{ initialNotifications?: NotificationItem[]; userRole?: string }> = ({
  initialNotifications = [],
  userRole,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'FEE':
        return <DollarSign className="w-3.5 h-3.5 text-[#990000]" />;
      case 'ATTENDANCE':
        return <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />;
      case 'EXAM':
        return <Calendar className="w-3.5 h-3.5 text-[#D97706]" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-[#35B84A]" />;
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-[#737373] hover:text-[#990000] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#DC2626] rounded-full ring-2 ring-white" />
        )}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-[#E5E5E5] p-0 z-50 animate-in fade-in-50 zoom-in-95 overflow-hidden">
          <div className="p-3.5 border-b border-[#E5E5E5] flex items-center justify-between bg-[#F5F5F5]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#171717] tracking-tight">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 bg-[#FEE2E2] text-[#DC2626] text-xs font-bold rounded-full">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-[#990000] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E5E5E5]">
            {notifications.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center justify-center">
                <Illustration variant="no-notifications" size={88} />
                <p className="text-sm font-bold text-[#171717] mt-2">All Caught Up</p>
                <p className="text-xs text-[#737373] mt-0.5">No unread alerts or notifications right now.</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 hover:bg-[#F5F5F5] transition-colors flex items-start gap-3 ${!n.isRead ? 'bg-[#FEF2F2]/30' : ''
                    }`}
                >
                  <div className="p-2 bg-[#F1F5F7] rounded-lg shrink-0 mt-0.5">
                    {getTypeIcon(n.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#171717] leading-tight">
                      {n.title}
                    </p>
                    <p className="text-xs sm:text-[13px] text-[#525252] mt-1 leading-relaxed">
                      {n.message}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-[#737373] mt-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C00000]" />
                      <span>{formatDate(n.createdAt, 'dd MMM, hh:mm a')}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
