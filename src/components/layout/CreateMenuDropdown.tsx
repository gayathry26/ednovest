'use client';

import React, { useMemo, useState } from 'react';
import {
  Plus,
  ChevronDown,
  UserPlus,
  Receipt,
  CalendarCheck,
  ClipboardList,
  BookMarked,
  UsersRound,
  Megaphone,
} from 'lucide-react';
import { triggerQuickAction, QuickActionKey } from './QuickActionLauncher';
import { useRbac } from '@/components/rbac/RbacProvider';

interface ActionItem {
  key: QuickActionKey;
  label: string;
  desc: string;
  requiredPermission: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CREATE_ACTIONS: ActionItem[] = [
  {
    key: 'ADD_STUDENT',
    label: 'Enroll New Student',
    desc: 'Admission & profile setup',
    requiredPermission: 'students.create',
    icon: UserPlus,
  },
  {
    key: 'RECORD_PAYMENT',
    label: 'Collect Student Fee',
    desc: 'Receipt & dues clearance',
    requiredPermission: 'fees.create',
    icon: Receipt,
  },
  {
    key: 'MARK_ATTENDANCE',
    label: 'Mark Attendance',
    desc: 'Classroom daily roll call',
    requiredPermission: 'attendance.create',
    icon: CalendarCheck,
  },
  {
    key: 'CREATE_EXAM',
    label: 'Create Assessment',
    desc: 'Schedules & mark entries',
    requiredPermission: 'exams.create',
    icon: ClipboardList,
  },
  {
    key: 'ADD_TEACHER',
    label: 'Add Teacher / Staff',
    desc: 'Faculty & designations',
    requiredPermission: 'hr.create',
    icon: UsersRound,
  },
  {
    key: 'CREATE_HOMEWORK',
    label: 'Assign Homework',
    desc: 'Class tasks & submissions',
    requiredPermission: 'assignments.create',
    icon: BookMarked,
  },
  {
    key: 'SEND_ANNOUNCEMENT',
    label: 'Publish Notice',
    desc: 'Parent & staff circulars',
    requiredPermission: 'communication.create',
    icon: Megaphone,
  },
];

export const CreateMenuDropdown: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { can } = useRbac();

  const allowedActions = useMemo(
    () => CREATE_ACTIONS.filter((item) => can(item.requiredPermission)),
    [can]
  );

  // Hide the "+ Create" menu entirely if user has no create actions
  if (allowedActions.length === 0) return null;

  const handleSelect = (key: QuickActionKey) => {
    setIsOpen(false);
    triggerQuickAction(key);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Create new record"
        className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#F2545B] hover:bg-[#E0434A] text-white rounded-full text-[13px] font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] transition-all duration-150 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B] focus-visible:ring-offset-2"
        title="Create new record"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" />
        <span>Create</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-white/80 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
      )}

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white rounded-[20px] shadow-[0_14px_40px_rgba(20,20,43,0.14)] border border-[#F0F2F7] p-2 z-50 animate-in fade-in-50 zoom-in-95">
          <div className="px-3 py-1.5 border-b border-[#F0F2F7] mb-1">
            <span className="text-[11px] font-semibold text-[#A0A4B0] uppercase tracking-wider">
              Quick Actions
            </span>
          </div>

          <div className="space-y-0.5">
            {allowedActions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={() => handleSelect(item.key)}
                  className="w-full text-left p-2 rounded-xl flex items-center gap-3 hover:bg-[#F5F6FA] transition-colors cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center shrink-0 group-hover:bg-[#F2545B] group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#14142B] group-hover:text-[#F2545B] truncate">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-[#6B7280] truncate">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
