'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  X,
  LayoutGrid,
  GraduationCap,
  BookOpen,
  CalendarCheck,
  DollarSign,
  Users,
  MessageSquare,
  Bus,
  Library,
  Award,
  BarChart3,
  Settings,
  ShieldCheck,
  RefreshCw,
  LogOut,
  HeartPulse,
  Building2,
  Package,
  HeartHandshake,
  Shield,
  Receipt,
  UserPlus,
  ClipboardList,
  Compass,
} from 'lucide-react';
import { UserRole, SessionUser } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { Avatar } from '@/components/ui/Avatar';
import { canAccessModule, AppModule } from '@/lib/permissions';

interface MobileDrawerNavProps {
  isOpen: boolean;
  onClose: () => void;
  user: SessionUser;
}

interface DrawerCategory {
  category: string;
  items: Array<{
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    roles?: UserRole[];
    module?: AppModule;
  }>;
}

const DRAWER_CATEGORIES: DrawerCategory[] = [
  {
    category: 'CORE',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutGrid, module: 'DASHBOARD' },
      { label: 'Students', href: '/dashboard/students', icon: GraduationCap, module: 'STUDENTS' },
      { label: 'Attendance', href: '/dashboard/attendance', icon: CalendarCheck, module: 'ATTENDANCE' },
      { label: 'Teachers & HR', href: '/dashboard/hr', icon: Users, module: 'HR_MANAGEMENT' },
    ],
  },
  {
    category: 'ACADEMICS',
    items: [
      { label: 'Academics', href: '/dashboard/academics', icon: BookOpen, module: 'ACADEMICS' },
      { label: 'Class Timetable', href: '/dashboard/timetable', icon: CalendarCheck, module: 'ACADEMICS' },
      { label: 'Lesson Plans', href: '/dashboard/lesson-plans', icon: ClipboardList, module: 'LESSON_PLANS' },
      { label: 'Homework & Assignments', href: '/dashboard/homework', icon: BookOpen, module: 'ACADEMICS' },
      { label: 'Examinations', href: '/dashboard/exams', icon: Award, module: 'EXAMINATIONS' },
      { label: 'Admissions', href: '/dashboard/admissions', icon: UserPlus, module: 'ADMISSIONS' },
      { label: 'Certificates & TC', href: '/dashboard/certificates', icon: Award, module: 'CERTIFICATES' },
      { label: 'Lifecycle & Promotion', href: '/dashboard/lifecycle', icon: RefreshCw, module: 'LIFECYCLE' },
    ],
  },
  {
    category: 'OPERATIONS',
    items: [
      { label: 'Finance & Fees', href: '/dashboard/fees', icon: DollarSign, module: 'FEES_FINANCE' },
      { label: 'Expenses & Ledger', href: '/dashboard/finance', icon: Receipt, module: 'FEES_FINANCE', roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT', 'PRINCIPAL'] },
      { label: 'Transport', href: '/dashboard/transport', icon: Bus, module: 'TRANSPORT' },
      { label: 'Library', href: '/dashboard/library', icon: Library, module: 'LIBRARY' },
      { label: 'Inventory', href: '/dashboard/inventory', icon: Package, module: 'INVENTORY' },
    ],
  },
  {
    category: 'CAMPUS',
    items: [
      { label: 'Hostel', href: '/dashboard/hostel', icon: Building2, module: 'HOSTEL' },
      { label: 'Campus Safety', href: '/dashboard/campus-safety', icon: Shield, module: 'CAMPUS_SAFETY' },
      { label: 'Health Clinic', href: '/dashboard/health', icon: HeartPulse, module: 'HEALTH_CLINIC' },
      { label: 'Communication', href: '/dashboard/communication', icon: MessageSquare, module: 'COMMUNICATION' },
      { label: 'Events & Calendar', href: '/dashboard/events', icon: CalendarCheck, module: 'EVENTS' },
      { label: 'Parent Portal', href: '/dashboard/parent-portal', icon: HeartHandshake, module: 'PARENT_PORTAL', roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PARENT'] },
    ],
  },
  {
    category: 'ADMINISTRATION',
    items: [
      { label: 'School Settings', href: '/dashboard/settings', icon: Settings, module: 'SETTINGS' },
      { label: 'Reports', href: '/dashboard/reports', icon: BarChart3, module: 'REPORTS' },
      { label: 'Audit Logs', href: '/dashboard/audit-logs', icon: ShieldCheck, module: 'AUDIT_LOGS' },
      { label: 'Principal Overview', href: '/dashboard/command-centre', icon: Compass, module: 'COMMAND_CENTRE' },
    ],
  },
];

export const MobileDrawerNav: React.FC<MobileDrawerNavProps> = ({ isOpen, onClose, user }) => {
  const pathname = usePathname();

  if (!isOpen) return null;

  const filteredCategories = DRAWER_CATEGORIES.map((cat) => {
    const visibleItems = cat.items.filter((item) => {
      if (item.roles && !item.roles.includes(user.role)) return false;
      if (item.module && !canAccessModule(user.role, item.module)) return false;
      return true;
    });
    return { category: cat.category, items: visibleItems };
  }).filter((cat) => cat.items.length > 0);

  return (
    <div className="fixed inset-0 z-50 md:hidden flex animate-in fade-in duration-150">
      <div className="fixed inset-0 bg-[#14142B]/40 backdrop-blur-[2px]" onClick={onClose} />

      <div className="relative w-4/5 max-w-xs bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
        <div className="px-5 py-4 border-b border-[#F0F2F7] flex items-center justify-between">
          <EdvoNestLogo variant="full" size="sm" showTagline={false} />
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 bg-[#F5F6FA] border-b border-[#ECEEF4] flex items-center gap-3">
          <Avatar name={`${user.firstName} ${user.lastName}`} size="md" shape="circle" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#14142B] leading-tight truncate">
              {user.firstName} {user.lastName}
            </p>
            <span className="text-xs text-[#6B7280] font-medium">
              {user.role.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
          {filteredCategories.map((group) => (
            <div key={group.category} className="space-y-1">
              <p className="px-3 text-[10.5px] font-semibold uppercase tracking-wider text-[#A0A4B0]">
                {group.category}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-sm transition-colors ${
                        isActive
                          ? 'bg-[#F2545B] text-white font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                          : 'text-[#6B7280] hover:bg-[#F5F6FA] hover:text-[#14142B]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#6B7280]'}`} strokeWidth={1.75} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="p-3.5 border-t border-[#F0F2F7]">
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-[#F2545B] bg-[#FFF0F1] rounded-full hover:bg-[#FFE0E3] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
