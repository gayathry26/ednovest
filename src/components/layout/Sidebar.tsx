'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
  ChevronRight,
  ChevronDown,
  Sparkles,
  Zap,
  Search,
} from 'lucide-react';
import { UserRole } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { canAccessModule, AppModule } from '@/lib/permissions';
import { triggerQuickAction } from './QuickActionLauncher';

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
}

// 15 Core Primary Modules as specified in EdvoNest ERP Design Directive
const PRIMARY_MODULES: NavModuleItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    module: 'DASHBOARD',
    description: 'Role-tailored KPI analytics, attendance ratios, and alerts',
    subRoutes: ['/dashboard/command-centre'],
  },
  {
    id: 'students',
    label: 'Students (SIS)',
    href: '/dashboard/students',
    icon: Users,
    module: 'STUDENTS',
    description: 'Student profiles, admission CRM, document vault & TCs',
    subRoutes: [
      '/dashboard/students',
      '/dashboard/admissions',
      '/dashboard/certificates',
      '/dashboard/id-cards',
      '/dashboard/lifecycle',
      '/dashboard/portfolio',
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    href: '/dashboard/attendance',
    icon: CalendarCheck,
    module: 'ATTENDANCE',
    description: 'Mobile-first class register, absentee tracking & offline sync',
    subRoutes: ['/dashboard/attendance'],
  },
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
  },
  {
    id: 'exams',
    label: 'Examinations',
    href: '/dashboard/exams',
    icon: ClipboardList,
    module: 'EXAMINATIONS',
    description: 'Exam scheduling, marks entry, grading & report cards',
    subRoutes: ['/dashboard/exams', '/dashboard/question-bank'],
  },
  {
    id: 'fees',
    label: 'Finance & Fees',
    href: '/dashboard/fees',
    icon: Wallet,
    module: 'FEES_FINANCE',
    description: 'Fee collection, POS receipts, dues ledger & accounting',
    subRoutes: ['/dashboard/fees', '/dashboard/finance'],
  },
  {
    id: 'hr',
    label: 'Staff & HR',
    href: '/dashboard/hr',
    icon: UsersRound,
    module: 'HR_MANAGEMENT',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'HR_MANAGER'],
    description: 'Faculty directory, payroll processing, and leave tracking',
    subRoutes: ['/dashboard/hr'],
  },
  {
    id: 'transport',
    label: 'Transport',
    href: '/dashboard/transport',
    icon: Bus,
    module: 'TRANSPORT',
    description: 'GPS bus tracking, route stops, driver manifests & passes',
    subRoutes: ['/dashboard/transport'],
  },
  {
    id: 'library',
    label: 'Library',
    href: '/dashboard/library',
    icon: Library,
    module: 'LIBRARY',
    description: 'Book catalog, ISBN lookup, issue/returns & fine audits',
    subRoutes: ['/dashboard/library'],
  },
  {
    id: 'hostel',
    label: 'Hostel',
    href: '/dashboard/hostel',
    icon: Building2,
    module: 'HOSTEL',
    description: 'Buildings, dorm rooms, bed allocation & roll calls',
    subRoutes: ['/dashboard/hostel'],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    href: '/dashboard/inventory',
    icon: Package,
    module: 'INVENTORY',
    description: 'Asset catalog, purchase requests, vendors & stock levels',
    subRoutes: ['/dashboard/inventory'],
  },
  {
    id: 'safety',
    label: 'Campus Safety',
    href: '/dashboard/campus-safety',
    icon: ShieldCheck,
    module: 'CAMPUS_SAFETY',
    description: 'Visitor badges, digital gate passes & health clinic logs',
    subRoutes: ['/dashboard/campus-safety', '/dashboard/health'],
  },
  {
    id: 'communication',
    label: 'Communication',
    href: '/dashboard/communication',
    icon: MessageSquare,
    module: 'COMMUNICATION',
    description: 'Circulars, parent broadcasts, PTM scheduling & consents',
    subRoutes: ['/dashboard/communication', '/dashboard/ptm', '/dashboard/events'],
  },
  {
    id: 'ai',
    label: 'AI Intelligence',
    href: '/dashboard/academic-intelligence',
    icon: BrainCircuit,
    module: 'ACADEMIC_INTELLIGENCE',
    badge: 'AI',
    description: 'Risk detection, exam predictions & automated paper mocks',
    subRoutes: [
      '/dashboard/academic-intelligence',
      '/dashboard/question-bank',
      '/dashboard/ai-learning',
      '/dashboard/ai-assistant',
    ],
  },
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
  },
];

export interface SidebarProps {
  currentRole: UserRole;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRole,
  isCollapsed = true,
  onToggleCollapse,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');

  // Handle Logout cleanly
  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch (e) {
      console.error('Logout error:', e);
    }
  };

  // Filter modules based on user's authorized role and permissions
  const authorizedModules = useMemo(() => {
    return PRIMARY_MODULES.filter((item) => {
      if (item.roles && !item.roles.includes(currentRole)) return false;
      if (item.module && !canAccessModule(currentRole, item.module)) return false;
      if (filterQuery.trim()) {
        const q = filterQuery.toLowerCase();
        return (
          item.label.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [currentRole, filterQuery]);

  // Determine active state: exact match or child route match
  const isModuleActive = (item: NavModuleItem) => {
    if (pathname === item.href) return true;
    if (item.href !== '/dashboard' && pathname.startsWith(item.href)) return true;
    if (item.subRoutes && item.subRoutes.some((sub) => pathname.startsWith(sub))) return true;
    return false;
  };

  return (
    <aside
      className={`bg-white border-r border-[#EAEAEA] h-screen flex flex-col fixed left-0 top-0 z-30 select-none transition-all duration-200 ${
        isCollapsed ? 'w-[68px]' : 'w-64'
      }`}
    >
      {/* 1. TOP BRAND HEADER */}
      <div
        className={`h-16 border-b border-[#EAEAEA] flex items-center shrink-0 ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <Link
          href="/dashboard"
          className="flex items-center gap-2 group cursor-pointer"
          title="EdvoNest Home"
        >
          <EdvoNestLogo variant={isCollapsed ? 'icon-only' : 'full'} size="sm" showTagline={!isCollapsed} />
        </Link>

        {onToggleCollapse && !isCollapsed && (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 text-[#525252] hover:text-[#990000] hover:bg-[#FFF1F1] rounded-lg transition-colors cursor-pointer"
            title="Collapse sidebar to icon-only rail"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 2. EXPAND / COLLAPSE RAIL BUTTON (WHEN COLLAPSED) */}
      {isCollapsed && onToggleCollapse && (
        <div className="pt-2 px-2 flex justify-center shrink-0">
          <button
            onClick={onToggleCollapse}
            className="w-10 h-8 flex items-center justify-center rounded-lg text-[#525252] hover:text-[#990000] hover:bg-[#FFF1F1] transition-colors cursor-pointer"
            title="Expand Sidebar"
            aria-label="Expand Sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search Input when Expanded */}
      {!isCollapsed && (
        <div className="p-3 border-b border-[#EAEAEA] bg-[#F5F5F5] shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#525252]" />
            <input
              type="text"
              placeholder="Search features..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#EAEAEA] rounded-lg text-[#171717] placeholder:text-[#525252] focus:outline-none focus:border-[#990000]"
            />
          </div>
        </div>
      )}

      {/* 3. NAVIGATION ITEMS */}
      <div className={`flex-1 overflow-y-auto space-y-1 ${isCollapsed ? 'px-2 py-2' : 'px-3 py-3'}`}>
        {authorizedModules.map((item) => {
          const Icon = item.icon;
          const isActive = isModuleActive(item);

          if (isCollapsed) {
            return (
              <div
                key={item.id}
                className="relative flex justify-center"
                onMouseEnter={() => setHoveredItem(item.id)}
                onMouseLeave={() => setHoveredItem(null)}
              >
                <Link
                  href={item.href}
                  className={`w-11 h-11 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
                    isActive
                      ? 'bg-[#FFF1F1] text-[#990000] font-bold border border-[#FECACA] shadow-2xs'
                      : 'text-[#525252] hover:bg-[#FFF1F1] hover:text-[#990000]'
                  }`}
                  aria-label={item.label}
                >
                  {/* Active Indicator Bar on Left */}
                  {isActive && (
                    <span className="absolute -left-2 top-2.5 bottom-2.5 w-1 rounded-r-md bg-[#990000]" />
                  )}

                  <Icon className={`w-5 h-5 shrink-0 transition-transform ${isActive ? 'text-[#990000] scale-105' : 'text-[#525252] group-hover:text-[#990000]'}`} />

                  {item.badge && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#990000]" />
                  )}
                </Link>

                {/* CampusCorpo Rich Hover Tooltip */}
                {hoveredItem === item.id && (
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 w-52 p-2.5 bg-[#171717] text-white rounded-xl shadow-xl z-50 pointer-events-none animate-in fade-in zoom-in-95">
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-bold text-xs">{item.label}</span>
                      {item.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 bg-[#990000] text-white rounded">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-300 leading-snug">
                      {item.description}
                    </p>
                  </div>
                )}
              </div>
            );
          }

          // Expanded Menu Item
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all group ${
                isActive
                  ? 'bg-[#FFF1F1] text-[#990000] border border-[#FECACA] font-bold shadow-2xs'
                  : 'text-[#171717] hover:bg-[#FFF1F1] hover:text-[#990000]'
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#990000]' : 'text-[#525252] group-hover:text-[#990000]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </div>

              {item.badge && (
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                    isActive
                      ? 'bg-[#990000] text-white border-transparent'
                      : 'bg-[#FFF1F1] text-[#990000] border-[#FECACA]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* 4. BOTTOM FOOTER CONTROLS & LOGOUT */}
      <div
        className={`border-t border-[#EAEAEA] bg-white p-2 shrink-0 flex flex-col gap-1 ${
          isCollapsed ? 'items-center' : ''
        }`}
      >
        {/* Quick Action Button when Expanded */}
        {!isCollapsed && (
          <button
            onClick={() => triggerQuickAction('LAUNCHER')}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFF1F1] text-[#990000] hover:bg-[#990000] hover:text-white transition-all text-xs font-bold border border-[#FECACA] cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-[#990000]" />
              <span>Quick Actions</span>
            </div>
            <kbd className="text-[10px] bg-white text-[#990000] px-1.5 py-0.5 rounded border border-[#FECACA] font-mono">
              ⚡
            </kbd>
          </button>
        )}

        {/* User Role Pill when Expanded */}
        {!isCollapsed && (
          <div className="px-3 py-2 rounded-xl bg-[#F5F5F5] text-[11px] font-medium text-[#525252] flex items-center justify-between">
            <span className="truncate">{currentRole.replace(/_/g, ' ')}</span>
            <span className="w-2 h-2 rounded-full bg-[#990000]" />
          </div>
        )}

        {/* Logout Button */}
        <button
          onClick={handleLogout}
          className={`flex items-center rounded-xl text-[#525252] hover:text-[#990000] hover:bg-[#FFF1F1] transition-all cursor-pointer ${
            isCollapsed
              ? 'w-11 h-11 justify-center'
              : 'w-full px-3 py-2 text-xs font-bold justify-between'
          }`}
          title="Sign out of EdvoNest"
          aria-label="Sign out"
        >
          <div className="flex items-center gap-2">
            <LogOut className="w-4 h-4 shrink-0 text-[#525252] hover:text-[#990000]" />
            {!isCollapsed && <span>Sign Out</span>}
          </div>
        </button>
      </div>
    </aside>
  );
};
