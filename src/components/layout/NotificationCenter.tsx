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

const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'Morning Attendance Verified',
    message: 'All homeroom teachers submitted today’s classroom attendance register.',
    type: 'EXAM',
    isRead: false,
    createdAt: new Date(),
  },
  {
    id: 'n-2',
    title: 'Fee Receipt Counter Active',
    message: 'Term 2 tuition fee reconciliation is synced with the school ledger.',
    type: 'FEE',
    isRead: false,
    createdAt: new Date(),
  },
];

export const NotificationCenter: React.FC<{ initialNotifications?: NotificationItem[]; userRole?: string }> = ({
  initialNotifications,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    initialNotifications && initialNotifications.length > 0 ? initialNotifications : DEFAULT_NOTIFICATIONS
  );

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'FEE':
        return <DollarSign className="w-4 h-4 text-[#15803D]" />;
      case 'ATTENDANCE':
        return <AlertTriangle className="w-4 h-4 text-[#F2545B]" />;
      case 'EXAM':
        return <Calendar className="w-4 h-4 text-[#0E7490]" />;
      default:
        return <FileText className="w-4 h-4 text-[#6D28D9]" />;
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-[#14142B] hover:text-[#F2545B] hover:bg-white rounded-full transition-colors cursor-pointer"
        title="Notifications"
        aria-label="View notifications"
      >
        <Bell className="w-5 h-5" strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-[#F2545B] text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-[#F5F6FA]">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-[20px] shadow-[0_14px_40px_rgba(20,20,43,0.14)] border border-[#F0F2F7] overflow-hidden z-50 animate-in fade-in-50 zoom-in-95">
          <div className="px-4 py-3.5 border-b border-[#F0F2F7] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#14142B]">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 bg-[#FFF0F1] text-[#F2545B] text-[11px] font-semibold rounded-full">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-[#F2545B] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#F3F4F8]">
            {notifications.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center justify-center">
                <Illustration variant="no-notifications" size={76} />
                <p className="text-sm font-semibold text-[#14142B] mt-2">All Caught Up</p>
                <p className="text-xs text-[#6B7280] mt-0.5">No unread notifications right now.</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 hover:bg-[#FAFBFD] transition-colors flex items-start gap-3 ${
                    !n.isRead ? 'bg-[#FFF0F1]/35' : ''
                  }`}
                >
                  <div className="p-2 bg-[#F5F6FA] rounded-xl shrink-0 mt-0.5">
                    {getTypeIcon(n.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#14142B] leading-tight">
                      {n.title}
                    </p>
                    <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                      {n.message}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#A0A4B0] mt-1.5">
                      <Clock className="w-3 h-3" />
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
