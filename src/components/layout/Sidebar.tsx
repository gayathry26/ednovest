'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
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
  BrainCircuit,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { UserRole, SessionUser } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { canAccessModule, AppModule } from '@/lib/permissions';

export interface NavModuleItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  module?: AppModule;
  roles?: UserRole[];
  badge?: string;
  description: string;
  subRoutes?: string[];
  section: 'Core' | 'Academics' | 'Operations' | 'Campus' | 'Intelligence' | 'Administration';
}

const PRIMARY_MODULES: NavModuleItem[] = [
  // 1. Core
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    module: 'DASHBOARD',
    description: 'Executive analytics and institutional health metrics',
    subRoutes: ['/dashboard/command-centre'],
    section: 'Core',
  },
  {
    id: 'students',
    label: 'Students (SIS)',
    href: '/dashboard/students',
    icon: Users,
    module: 'STUDENTS',
    description: 'Student directory, admissions, digital profiles and TCs',
    subRoutes: [
      '/dashboard/students',
      '/dashboard/admissions',
      '/dashboard/certificates',
      '/dashboard/id-cards',
      '/dashboard/lifecycle',
      '/dashboard/portfolio',
    ],
    section: 'Core',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    href: '/dashboard/attendance',
    icon: CalendarCheck,
    module: 'ATTENDANCE',
    description: 'Classroom roll call register, absentee tracking & logs',
    subRoutes: ['/dashboard/attendance'],
    section: 'Core',
  },
  {
    id: 'hr',
    label: 'Staff & HR',
    href: '/dashboard/hr',
    icon: UsersRound,
    module: 'HR_MANAGEMENT',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'HR_MANAGER'],
    description: 'Faculty directory, designations, attendance and leave',
    subRoutes: ['/dashboard/hr'],
    section: 'Core',
  },

  // 2. Academics
  {
    id: 'academics',
    label: 'Academics',
    href: '/dashboard/academics',
    icon: BookOpen,
    module: 'ACADEMICS',
    description: 'Classes, sections, timetable, syllabus pacing & homework',
    subRoutes: [
      '/dashboard/academics',
      '/dashboard/timetable',
      '/dashboard/lesson-plans',
      '/dashboard/homework',
      '/dashboard/ai-learning',
    ],
    section: 'Academics',
  },
  {
    id: 'exams',
    label: 'Examinations',
    href: '/dashboard/exams',
    icon: ClipboardList,
    module: 'EXAMINATIONS',
    description: 'Assessment schedule, mark entry register and report cards',
    subRoutes: ['/dashboard/exams', '/dashboard/question-bank'],
    section: 'Academics',
  },

  // 3. Operations
  {
    id: 'fees',
    label: 'Finance & Fees',
    href: '/dashboard/fees',
    icon: Wallet,
    module: 'FEES_FINANCE',
    description: 'Fee collection, POS receipts, dues ledger & accounting',
    subRoutes: ['/dashboard/fees', '/dashboard/finance'],
    section: 'Operations',
  },
  {
    id: 'transport',
    label: 'Transport',
    href: '/dashboard/transport',
    icon: Bus,
    module: 'TRANSPORT',
    description: 'GPS fleet tracking, bus routes, stops & bus passes',
    subRoutes: ['/dashboard/transport'],
    section: 'Operations',
  },
  {
    id: 'library',
    label: 'Library',
    href: '/dashboard/library',
    icon: Library,
    module: 'LIBRARY',
    description: 'Book catalog, ISBN lookup, issue/returns & fine audits',
    subRoutes: ['/dashboard/library'],
    section: 'Operations',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    href: '/dashboard/inventory',
    icon: Package,
    module: 'INVENTORY',
    description: 'Supplies, consumables, purchase requisitions & assets',
    subRoutes: ['/dashboard/inventory'],
    section: 'Operations',
  },

  // 4. Campus
  {
    id: 'hostel',
    label: 'Hostel',
    href: '/dashboard/hostel',
    icon: Building2,
    module: 'HOSTEL',
    description: 'Residential wings, dorm rooms, bed allocation & roll calls',
    subRoutes: ['/dashboard/hostel'],
    section: 'Campus',
  },
  {
    id: 'safety',
    label: 'Campus Safety',
    href: '/dashboard/campus-safety',
    icon: ShieldCheck,
    module: 'CAMPUS_SAFETY',
    description: 'Gate security, visitor badge generation & health logs',
    subRoutes: ['/dashboard/campus-safety', '/dashboard/health'],
    section: 'Campus',
  },
  {
    id: 'communication',
    label: 'Communication',
    href: '/dashboard/communication',
    icon: MessageSquare,
    module: 'COMMUNICATION',
    description: 'Circulars, parent broadcasts, PTM scheduling & alerts',
    subRoutes: ['/dashboard/communication', '/dashboard/ptm', '/dashboard/events'],
    section: 'Campus',
  },

  // 5. Intelligence
  {
    id: 'ai',
    label: 'AI Intelligence',
    href: '/dashboard/academic-intelligence',
    icon: BrainCircuit,
    module: 'ACADEMIC_INTELLIGENCE',
    badge: 'AI',
    description: 'Risk detection, exam predictions & question generator',
    subRoutes: [
      '/dashboard/academic-intelligence',
      '/dashboard/question-bank',
      '/dashboard/ai-learning',
      '/dashboard/ai-assistant',
    ],
    section: 'Intelligence',
  },

  // 6. Administration
  {
    id: 'settings',
    label: 'Settings',
    href: '/dashboard/settings',
    icon: Settings,
    module: 'SETTINGS',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'],
    description: 'School profile, academic years, user roles & audit logs',
    subRoutes: [
      '/dashboard/settings',
      '/dashboard/audit-logs',
      '/dashboard/reports',
      '/dashboard/onboarding',
      '/dashboard/platform-admin',
      '/dashboard/components-showcase',
      '/dashboard/multi-campus',
    ],
    section: 'Administration',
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
  user,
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

  // Filter modules based on user permissions
  const authorizedModules = useMemo(() => {
    return PRIMARY_MODULES.filter((item) => {
      if (item.roles && !item.roles.includes(currentRole)) return false;
      if (item.module && !canAccessModule(currentRole, item.module)) return false;
      return true;
    });
  }, [currentRole]);

  // Group modules by section
  const sections: Array<'Core' | 'Academics' | 'Operations' | 'Campus' | 'Intelligence' | 'Administration'> = [
    'Core',
    'Academics',
    'Operations',
    'Campus',
    'Intelligence',
    'Administration',
  ];

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-30 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 transition-all duration-300 select-none shadow-2xs ${
        isCollapsed ? 'w-[72px]' : 'w-[260px]'
      }`}
    >
      {/* 1. Header with Logo & Collapse Toggle */}
      <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          {isCollapsed ? (
            <EdvoNestLogo variant="icon-only" size="sm" />
          ) : (
            <div className="flex items-center gap-2">
              <EdvoNestLogo variant="icon-only" size="sm" />
              <div className="flex flex-col">
                <span className="text-base font-bold text-slate-900 dark:text-white tracking-tight font-heading leading-none">
                  Edvo<span className="text-[#4F46E5] dark:text-indigo-400">Nest</span>
                </span>
                <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase mt-0.5">
                  School ERP
                </span>
              </div>
            </div>
          )}
        </Link>

        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={isCollapsed ? 'Expand sidebar (260px)' : 'Collapse sidebar (72px)'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* 2. Navigation Link Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {sections.map((sectionName) => {
          const sectionItems = authorizedModules.filter((m) => m.section === sectionName);
          if (sectionItems.length === 0) return null;

          return (
            <div key={sectionName} className="space-y-1">
              {!isCollapsed && (
                <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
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
                      className={`w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all relative group ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-indigo-400 font-semibold shadow-2xs before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3.5px] before:bg-[#4F46E5] before:rounded-r'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${isActive ? 'text-[#4F46E5] dark:text-indigo-400' : 'text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'}`} />
                    </Link>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all group relative ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-indigo-400 font-semibold shadow-2xs before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3.5px] before:bg-[#4F46E5] before:rounded-r'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 truncate">
                      <Icon
                        className={`w-4.5 h-4.5 shrink-0 transition-colors ${
                          isActive ? 'text-[#4F46E5] dark:text-indigo-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-100/70 text-[#4F46E5] border border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/50">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* 3. Sticky Bottom Area: Profile & Logout */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 shrink-0 space-y-2">
        {!isCollapsed && user && (
          <div className="flex items-center gap-3 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
            <div className="w-8 h-8 rounded-full bg-[#4F46E5] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
              {user.firstName[0]}
              {user.lastName[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {currentRole.replace(/_/g, ' ')}
              </p>
            </div>
          </div>
        )}

        {/* Sign Out Button */}
        <button
          onClick={handleLogout}
          className={`flex items-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer ${
            isCollapsed
              ? 'w-11 h-11 mx-auto justify-center'
              : 'w-full px-3 py-2 text-xs font-medium justify-between'
          }`}
          title="Sign out of EdvoNest"
          aria-label="Sign out"
        >
          <div className="flex items-center gap-2.5">
            <LogOut className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>Sign Out</span>}
          </div>
        </button>
      </div>
    </aside>
  );
};
