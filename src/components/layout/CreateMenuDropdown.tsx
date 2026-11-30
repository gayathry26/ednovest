'use client';

import React, { useState } from 'react';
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

interface ActionItem {
  key: QuickActionKey;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CREATE_ACTIONS: ActionItem[] = [
  { key: 'ADD_STUDENT', label: 'Enroll New Student', desc: 'Admission & profile setup', icon: UserPlus },
  { key: 'RECORD_PAYMENT', label: 'Collect Student Fee', desc: 'POS receipt & dues clearance', icon: Receipt },
  { key: 'MARK_ATTENDANCE', label: 'Mark Attendance', desc: 'Classroom daily roll call', icon: CalendarCheck },
  { key: 'CREATE_EXAM', label: 'Create Assessment', desc: 'Schedules & mark entries', icon: ClipboardList },
  { key: 'ADD_TEACHER', label: 'Onboard Staff Member', desc: 'Faculty & designations', icon: UsersRound },
  { key: 'CREATE_HOMEWORK', label: 'Assign Homework', desc: 'Class tasks & submissions', icon: BookMarked },
  { key: 'SEND_ANNOUNCEMENT', label: 'Broadcast Circular', desc: 'Parent & staff alerts', icon: Megaphone },
];

export const CreateMenuDropdown: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  const handleSelect = (key: QuickActionKey) => {
    setIsOpen(false);
    triggerQuickAction(key);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#065F46] hover:bg-[#044E39] text-white rounded-lg text-xs font-semibold shadow-xs hover:shadow-sm transition-all cursor-pointer active:scale-[0.99]"
        title="Create new record"
      >
        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
        <span>Create</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-[#111827] rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 p-1.5 z-50 animate-in fade-in-50 zoom-in-95">
          <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 mb-1">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-heading">
              Quick Actions
            </span>
          </div>

          <div className="space-y-0.5">
            {CREATE_ACTIONS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={() => handleSelect(item.key)}
                  className="w-full text-left p-2 rounded-lg flex items-center gap-2.5 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-colors cursor-pointer group"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-center shrink-0 group-hover:bg-[#065F46] group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 truncate">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.desc}
                    </p>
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
