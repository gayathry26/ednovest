'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutGrid,
  Users,
  CalendarCheck,
  BookOpen,
  ClipboardList,
  Wallet,
  UsersRound,
  Bus,
  Library,
  Building2,
  Package,
  ShieldCheck,
  MessageSquare,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
} from 'lucide-react';
import { UserRole, SessionUser } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { canAccessModule, AppModule } from '@/lib/permissions';

export interface NavModuleItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  module?: AppModule;
  roles?: UserRole[];
  description: string;
  subRoutes?: string[];
  section: 'CORE' | 'ACADEMICS' | 'OPERATIONS' | 'CAMPUS' | 'ADMINISTRATION';
}

const PRIMARY_MODULES: NavModuleItem[] = [
  // 1. CORE
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutGrid,
    module: 'DASHBOARD',
    description: 'Overview dashboard and daily schedule',
    subRoutes: ['/dashboard/command-centre'],
    section: 'CORE',
  },
  {
    id: 'students',
    label: 'Students',
    href: '/dashboard/students',
    icon: Users,
    module: 'STUDENTS',
    description: 'Student directory, admissions, profiles and TCs',
    subRoutes: [
      '/dashboard/students',
      '/dashboard/admissions',
      '/dashboard/certificates',
      '/dashboard/id-cards',
      '/dashboard/lifecycle',
      '/dashboard/portfolio',
    ],
    section: 'CORE',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    href: '/dashboard/attendance',
    icon: CalendarCheck,
    module: 'ATTENDANCE',
    description: 'Classroom roll call register and tracking',
    subRoutes: ['/dashboard/attendance'],
    section: 'CORE',
  },
  {
    id: 'hr',
    label: 'Teachers & HR',
    href: '/dashboard/hr',
    icon: UsersRound,
    module: 'HR_MANAGEMENT',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'HR_MANAGER'],
    description: 'Faculty directory, designations, attendance and leave',
    subRoutes: ['/dashboard/hr'],
    section: 'CORE',
  },

  // 2. ACADEMICS
  {
    id: 'academics',
    label: 'Academics',
    href: '/dashboard/academics',
    icon: BookOpen,
    module: 'ACADEMICS',
    description: 'Classes, sections, timetable, syllabus & homework',
    subRoutes: [
      '/dashboard/academics',
      '/dashboard/timetable',
      '/dashboard/lesson-plans',
      '/dashboard/homework',
      '/dashboard/ai-learning',
      '/dashboard/academic-intelligence',
    ],
    section: 'ACADEMICS',
  },
  {
    id: 'exams',
    label: 'Examinations',
    href: '/dashboard/exams',
    icon: ClipboardList,
    module: 'EXAMINATIONS',
    description: 'Assessment schedule, mark entry and report cards',
    subRoutes: ['/dashboard/exams', '/dashboard/question-bank'],
    section: 'ACADEMICS',
  },

  // 3. OPERATIONS
  {
    id: 'fees',
    label: 'Finance & Fees',
    href: '/dashboard/fees',
    icon: Wallet,
    module: 'FEES_FINANCE',
    description: 'Fee collection, receipts, dues ledger & accounting',
    subRoutes: ['/dashboard/fees', '/dashboard/finance'],
    section: 'OPERATIONS',
  },
  {
    id: 'transport',
    label: 'Transport',
    href: '/dashboard/transport',
    icon: Bus,
    module: 'TRANSPORT',
    description: 'Bus routes, stops, vehicle tracking & passes',
    subRoutes: ['/dashboard/transport'],
    section: 'OPERATIONS',
  },
  {
    id: 'library',
    label: 'Library',
    href: '/dashboard/library',
    icon: Library,
    module: 'LIBRARY',
    description: 'Book catalog, issue/returns & fine records',
    subRoutes: ['/dashboard/library'],
    section: 'OPERATIONS',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    href: '/dashboard/inventory',
    icon: Package,
    module: 'INVENTORY',
    description: 'Supplies, purchase requisitions & campus assets',
    subRoutes: ['/dashboard/inventory'],
    section: 'OPERATIONS',
  },

  // 4. CAMPUS
  {
    id: 'hostel',
    label: 'Hostel',
    href: '/dashboard/hostel',
    icon: Building2,
    module: 'HOSTEL',
    description: 'Residential wings, dorm rooms & bed allocation',
    subRoutes: ['/dashboard/hostel'],
    section: 'CAMPUS',
  },
  {
    id: 'safety',
    label: 'Campus Safety',
    href: '/dashboard/campus-safety',
    icon: ShieldCheck,
    module: 'CAMPUS_SAFETY',
    description: 'Gate security, visitor passes & clinic logs',
    subRoutes: ['/dashboard/campus-safety', '/dashboard/health'],
    section: 'CAMPUS',
  },
  {
    id: 'communication',
    label: 'Communication',
    href: '/dashboard/communication',
    icon: MessageSquare,
    module: 'COMMUNICATION',
    description: 'Circulars, parent notices, PTM & events',
    subRoutes: ['/dashboard/communication', '/dashboard/ptm', '/dashboard/events', '/dashboard/parent-portal'],
    section: 'CAMPUS',
  },

  // 5. ADMINISTRATION
  {
    id: 'settings',
    label: 'Settings',
    href: '/dashboard/settings',
    icon: Settings,
    module: 'SETTINGS',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'],
    description: 'School profile, academic years, roles & reports',
    subRoutes: [
      '/dashboard/settings',
      '/dashboard/audit-logs',
      '/dashboard/reports',
      '/dashboard/onboarding',
      '/dashboard/platform-admin',
      '/dashboard/components-showcase',
      '/dashboard/multi-campus',
    ],
    section: 'ADMINISTRATION',
  },
];

export interface SidebarProps {
  currentRole: UserRole;
  user?: SessionUser;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRole,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch (e) {
      console.error('Logout error:', e);
    }
  };

  const authorizedModules = useMemo(() => {
    return PRIMARY_MODULES.filter((item) => {
      if (item.roles && !item.roles.includes(currentRole)) return false;
      if (item.module && !canAccessModule(currentRole, item.module)) return false;
      return true;
    });
  }, [currentRole]);

  const sections: Array<'CORE' | 'ACADEMICS' | 'OPERATIONS' | 'CAMPUS' | 'ADMINISTRATION'> = [
    'CORE',
    'ACADEMICS',
    'OPERATIONS',
    'CAMPUS',
    'ADMINISTRATION',
  ];

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-30 flex flex-col bg-white transition-all duration-200 select-none ${
        isCollapsed ? 'w-[76px]' : 'w-[230px]'
      }`}
    >
      {/* School Logo Header */}
      <div className="h-[72px] px-5 flex items-center justify-between shrink-0">
        <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          {isCollapsed ? (
            <EdvoNestLogo variant="icon-only" size="sm" />
          ) : (
            <EdvoNestLogo variant="full" size="sm" showTagline={false} />
          )}
        </Link>

        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-xl text-[#A0A4B0] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3.5 py-2 space-y-5" aria-label="Main navigation">
        {sections.map((sectionName) => {
          const sectionItems = authorizedModules.filter((m) => m.section === sectionName);
          if (sectionItems.length === 0) return null;

          return (
            <div key={sectionName} className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 pb-1 text-[10.5px] font-semibold text-[#A0A4B0] uppercase tracking-wider">
                  {sectionName}
                </div>
              )}

              {sectionItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(item.href)) ||
                  Boolean(item.subRoutes && item.subRoutes.some((sub) => pathname.startsWith(sub)));

                if (isCollapsed) {
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      title={item.label}
                      className={`w-11 h-11 mx-auto flex items-center justify-center rounded-full transition-all duration-150 ${
                        isActive
                          ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                          : 'text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA]'
                      }`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </Link>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-[14px] transition-all duration-150 ${
                      isActive
                        ? 'bg-[#F2545B] text-white font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                        : 'text-[#6B7280] font-medium hover:text-[#14142B] hover:bg-[#F5F6FA]'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-[#6B7280]'}`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Subtle Bottom Logout */}
      <div className="p-3.5 shrink-0">
        <button
          onClick={handleLogout}
          className={`flex items-center rounded-full text-[#6B7280] hover:text-[#F2545B] hover:bg-[#FFF0F1] transition-colors cursor-pointer ${
            isCollapsed
              ? 'w-11 h-11 mx-auto justify-center'
              : 'w-full px-4 py-2.5 text-[13.5px] font-medium gap-3'
          }`}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
};
