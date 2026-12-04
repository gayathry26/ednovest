'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronRight,
  Home,
  Star,
  Plus,
  CalendarCheck,
  DollarSign,
  MessageSquare,
  FileDown,
} from 'lucide-react';
import { UserRole } from '@/lib/auth';
import { triggerQuickAction } from './QuickActionLauncher';

const ROUTE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  academics: 'Academics',
  'academic-intelligence': 'Academic Analytics',
  'lesson-plans': 'Lesson Plans',
  'ai-learning': 'Study Assistant',
  'question-bank': 'Question Bank & Mocks',
  timetable: 'Class Timetable',
  homework: 'Homework & Assignments',
  attendance: 'Attendance',
  exams: 'Examinations & Marks',
  students: 'Student Directory',
  'student-accounts': 'Student Accounts',
  'report-cards': 'Report Cards',
  'my-classes': 'My Classes',
  'my-subjects': 'My Subjects',
  'my-timetable': 'My Timetable',
  'study-materials': 'Study Materials',
  unauthorized: 'Access Denied',
  admissions: 'Admissions CRM',
  portfolio: 'Student Portfolio',
  lifecycle: 'School Lifecycle & Sessions',
  certificates: 'Certificates & TC',
  'id-cards': 'ID Card Studio',
  fees: 'Fee Management & Invoices',
  finance: 'Financial Accounting & Ledger',
  inventory: 'Campus Inventory',
  hr: 'Teachers & HR',
  transport: 'School Transport',
  library: 'Digital Library',
  hostel: 'Hostel Management',
  health: 'Health Clinic',
  'campus-safety': 'Campus Safety & Visitors',
  communication: 'Announcements & Messages',
  'parent-portal': 'Parent Portal',
  events: 'School Events & Calendar',
  ptm: 'Parent-Teacher Meetings',
  settings: 'School Settings',
  'platform-admin': 'Platform Admin',
  'audit-logs': 'System Audit Trail',
  'command-centre': 'Principal Overview',
  reports: 'Reports & Alerts',
  notifications: 'Notification Engine',
  approvals: 'Approval Workflows',
  imports: 'CSV Import Wizard',
  documents: 'Document Templates',
  security: 'Security & DPDP Privacy',
  'ai-assistant': 'Help Assistant',
  'multi-campus': 'Multi-Campus Network',
  'fees-v2': 'Fees 2.0 (Gateway & Tally)',
  'admissions-v2': 'Admissions 2.0 & RTE Quota',
  'parent-portal-v2': 'Parent & Student Portal 2.0',
  grievances: 'Chat, Grievances & Surveys',
};

export interface BreadcrumbsProps {
  customItems?: { label: string; href?: string }[];
  className?: string;
  userRole?: UserRole;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  customItems,
  className = '',
  userRole = 'SCHOOL_ADMIN',
}) => {
  const pathname = usePathname();
  const [isPinned, setIsPinned] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('edvonest_pinned_nav');
      if (saved) {
        const list: string[] = JSON.parse(saved);
        setIsPinned(list.includes(pathname));
      }
    } catch {}
  }, [pathname]);

  const togglePinCurrentPage = () => {
    try {
      const saved = localStorage.getItem('edvonest_pinned_nav');
      let list: string[] = saved ? JSON.parse(saved) : [];
      if (list.includes(pathname)) {
        list = list.filter((p) => p !== pathname);
        setIsPinned(false);
      } else {
        list = [...list, pathname];
        setIsPinned(true);
      }
      localStorage.setItem('edvonest_pinned_nav', JSON.stringify(list));
      window.dispatchEvent(new Event('storage'));
    } catch {}
  };

  const getContextualAction = () => {
    // STRICT POLICY: Principal is completely view-only (zero contextual write buttons)
    if (userRole === 'PRINCIPAL') return null;

    if (
      pathname.startsWith('/dashboard/students') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'RECEPTIONIST'].includes(userRole)
    ) {
      return { label: 'Add Student', icon: Plus, onClick: () => triggerQuickAction('ADD_STUDENT') };
    }
    if (
      pathname.startsWith('/dashboard/attendance') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'].includes(userRole)
    ) {
      return { label: 'Quick Register', icon: CalendarCheck, onClick: () => triggerQuickAction('MARK_ATTENDANCE') };
    }
    if (
      pathname.startsWith('/dashboard/fees') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'].includes(userRole)
    ) {
      return { label: 'Record Payment', icon: DollarSign, onClick: () => triggerQuickAction('RECORD_PAYMENT') };
    }
    if (
      pathname.startsWith('/dashboard/homework') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'].includes(userRole)
    ) {
      return { label: 'Create Homework', icon: Plus, onClick: () => triggerQuickAction('CREATE_HOMEWORK') };
    }
    if (
      pathname.startsWith('/dashboard/exams') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'].includes(userRole)
    ) {
      return { label: 'Schedule Exam', icon: Plus, onClick: () => triggerQuickAction('CREATE_EXAM') };
    }
    if (
      pathname.startsWith('/dashboard/communication') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(userRole)
    ) {
      return { label: 'New Notice', icon: MessageSquare, onClick: () => triggerQuickAction('SEND_ANNOUNCEMENT') };
    }
    if (
      pathname.startsWith('/dashboard/reports') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'HR_MANAGER'].includes(userRole)
    ) {
      return { label: 'Generate Report', icon: FileDown, onClick: () => triggerQuickAction('GENERATE_REPORT') };
    }
    if (
      pathname.startsWith('/dashboard/hr') &&
      ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'HR_MANAGER'].includes(userRole)
    ) {
      return { label: 'Add Teacher', icon: Plus, onClick: () => triggerQuickAction('ADD_TEACHER') };
    }
    return null;
  };

  const contextualAction = getContextualAction();
  const segments = pathname.split('/').filter(Boolean);

  const items =
    customItems && customItems.length > 0
      ? customItems.map((c, idx) => ({
          href: c.href || '#',
          label: c.label,
          isLast: idx === customItems.length - 1,
        }))
      : segments.slice(1).map((seg, idx) => {
          const href = '/' + segments.slice(0, idx + 2).join('/');
          const label = ROUTE_LABELS[seg] || seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
          return {
            href,
            label,
            isLast: idx === segments.slice(1).length - 1,
          };
        });

  if (items.length === 0) return null;

  return (
    <div className={`flex items-center justify-between text-xs sm:text-[13px] py-1 gap-3 flex-wrap ${className}`}>
      <nav aria-label="Breadcrumb" className="flex items-center text-[#6B7280]">
        <ol className="flex items-center gap-2 flex-wrap">
          <li className="flex items-center gap-1.5">
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 text-[#6B7280] hover:text-[#F2545B] font-medium transition-colors"
            >
              <Home className="w-3.5 h-3.5 text-[#F2545B]" strokeWidth={1.75} />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
          </li>
          {items.map((b, index) => (
            <li key={`${b.href}-${index}`} className="flex items-center gap-2">
              <ChevronRight className="w-3.5 h-3.5 text-[#A0A4B0]" />
              {b.isLast || !b.href || b.href === '#' ? (
                <span className="font-semibold text-[#14142B] truncate max-w-[220px] sm:max-w-none">
                  {b.label}
                </span>
              ) : (
                <Link
                  href={b.href}
                  className="text-[#6B7280] hover:text-[#F2545B] font-medium transition-colors truncate max-w-[170px] sm:max-w-none"
                >
                  {b.label}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <div className="flex items-center gap-2">
        {contextualAction && (
          <button
            onClick={contextualAction.onClick}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#F2545B] hover:bg-[#E0434A] text-white rounded-full text-xs font-semibold transition-all shadow-[0_4px_12px_rgba(242,84,91,0.28)] cursor-pointer"
          >
            <contextualAction.icon className="w-3.5 h-3.5" />
            <span>{contextualAction.label}</span>
          </button>
        )}

        <button
          onClick={togglePinCurrentPage}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            isPinned
              ? 'bg-[#FEF9C3] text-[#A16207]'
              : 'bg-white text-[#6B7280] hover:text-[#F2545B] shadow-[0_2px_8px_rgba(20,20,43,0.04)]'
          }`}
          title={isPinned ? 'Unpin page' : 'Pin page'}
        >
          <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-[#CA8A04] text-[#CA8A04]' : 'text-[#A0A4B0]'}`} />
          <span className="hidden sm:inline">{isPinned ? 'Pinned' : 'Pin'}</span>
        </button>
      </div>
    </div>
  );
};
