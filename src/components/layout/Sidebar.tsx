'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutGrid,
  Users,
  CalendarCheck,
  CalendarDays,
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
  BellRing,
  CheckSquare,
  Upload,
  FileText,
  Lock,
  BarChart3,
  CreditCard,
  UserPlus,
  UserCheck,
  MessagesSquare,
  GraduationCap,
  AlertTriangle,
} from 'lucide-react';
import { UserRole, SessionUser } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { Avatar } from '@/components/ui/Avatar';
import { canAccessModule, AppModule } from '@/lib/permissions';
import { useLanguage } from '@/lib/i18n/LanguageContext';

export interface NavModuleItem {
  id: string;
  labelKey: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  module?: AppModule;
  roles?: UserRole[];
  description: string;
  subRoutes?: string[];
  section: 'CORE' | 'ACADEMICS' | 'OPERATIONS' | 'CAMPUS' | 'PLATFORM' | 'ADMINISTRATION';
}

const PRIMARY_MODULES: NavModuleItem[] = [
  // 1. CORE
  {
    id: 'dashboard',
    labelKey: 'nav.dashboard',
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
    labelKey: 'nav.students',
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
    id: 'admissions-v2',
    labelKey: 'nav.admissionsV2',
    label: 'Admissions 2.0',
    href: '/dashboard/admissions-v2',
    icon: UserPlus,
    module: 'ADMISSIONS',
    description: 'Online applications, merit list, RTE 25% quota & 1-click convert',
    subRoutes: ['/dashboard/admissions-v2'],
    section: 'CORE',
  },
  {
    id: 'attendance',
    labelKey: 'nav.attendance',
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
    labelKey: 'nav.hr',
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
    labelKey: 'nav.academics_mod',
    label: 'Academics',
    href: '/dashboard/academics',
    icon: BookOpen,
    module: 'ACADEMICS',
    description: 'Classes, sections, subjects, classrooms, syllabus & homework',
    subRoutes: [
      '/dashboard/academics',
      '/dashboard/lesson-plans',
      '/dashboard/homework',
      '/dashboard/ai-learning',
      '/dashboard/academic-intelligence',
    ],
    section: 'ACADEMICS',
  },
  {
    id: 'timetable',
    labelKey: 'nav.timetable',
    label: 'Timetable',
    href: '/dashboard/timetable',
    icon: CalendarDays,
    module: 'ACADEMICS',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'],
    description: 'Master class timetable matrix, daily substitutions & teacher workload',
    subRoutes: ['/dashboard/timetable'],
    section: 'ACADEMICS',
  },
  {
    id: 'my-timetable',
    labelKey: 'nav.myTimetable',
    label: 'My Timetable',
    href: '/dashboard/my-timetable',
    icon: CalendarDays,
    module: 'ACADEMICS',
    roles: ['TEACHER', 'CLASS_TEACHER'],
    description: 'Consolidated personal teaching timetable & substitute duties',
    subRoutes: ['/dashboard/my-timetable'],
    section: 'ACADEMICS',
  },
  {
    id: 'exams',
    labelKey: 'nav.exams',
    label: 'Examinations',
    href: '/dashboard/exams',
    icon: ClipboardList,
    module: 'EXAMINATIONS',
    description: 'Assessment schedule, mark entry, rankings & report cards',
    subRoutes: ['/dashboard/exams', '/dashboard/question-bank'],
    section: 'ACADEMICS',
  },
  {
    id: 'lms',
    labelKey: 'nav.lms',
    label: 'LMS & Live Classes',
    href: '/dashboard/lms',
    icon: BookOpen,
    module: 'ACADEMICS',
    description: 'Online courses, CBT exams, live classes & skill programs',
    subRoutes: ['/dashboard/lms'],
    section: 'ACADEMICS',
  },

  // 3. OPERATIONS
  {
    id: 'fees',
    labelKey: 'nav.fees',
    label: 'Finance & Fees',
    href: '/dashboard/fees',
    icon: Wallet,
    module: 'FEES_FINANCE',
    description: 'Fee collection, receipts, dues ledger & accounting',
    subRoutes: ['/dashboard/fees', '/dashboard/finance'],
    section: 'OPERATIONS',
  },
  {
    id: 'fees-v2',
    labelKey: 'nav.feesV2',
    label: 'Fees 2.0',
    href: '/dashboard/fees-v2',
    icon: CreditCard,
    module: 'FEES_FINANCE',
    description: 'UPI/QR gateway, AutoPay mandates, cheques, day-book & Tally CSV',
    subRoutes: ['/dashboard/fees-v2'],
    section: 'OPERATIONS',
  },
  {
    id: 'transport',
    labelKey: 'nav.transport',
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
    labelKey: 'nav.library',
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
    labelKey: 'nav.inventory',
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
    labelKey: 'nav.hostel',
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
    labelKey: 'nav.safety',
    label: 'Campus Safety',
    href: '/dashboard/campus-safety',
    icon: ShieldCheck,
    module: 'CAMPUS_SAFETY',
    description: 'Gate security, visitor passes & clinic logs',
    subRoutes: ['/dashboard/campus-safety', '/dashboard/health'],
    section: 'CAMPUS',
  },
  {
    id: 'discipline',
    labelKey: 'nav.discipline',
    label: 'Discipline',
    href: '/dashboard/discipline',
    icon: AlertTriangle,
    module: 'STUDENTS',
    description: 'Student conduct incidents, counselling & merit adjustments',
    subRoutes: ['/dashboard/discipline'],
    section: 'CAMPUS',
  },
  {
    id: 'alumni',
    labelKey: 'nav.alumni',
    label: 'Alumni',
    href: '/dashboard/alumni',
    icon: GraduationCap,
    module: 'LIFECYCLE',
    description: 'Graduated student records & Alumni Directory',
    subRoutes: ['/dashboard/alumni'],
    section: 'CAMPUS',
  },
  {
    id: 'communication',
    labelKey: 'nav.communication',
    label: 'Communication',
    href: '/dashboard/communication',
    icon: MessageSquare,
    module: 'COMMUNICATION',
    description: 'Circulars, parent notices, PTM & events',
    subRoutes: ['/dashboard/communication', '/dashboard/ptm', '/dashboard/events', '/dashboard/parent-portal'],
    section: 'CAMPUS',
  },
  {
    id: 'parent-portal-v2',
    labelKey: 'nav.parentPortalV2',
    label: 'Parent Portal 2.0',
    href: '/dashboard/parent-portal-v2',
    icon: UserCheck,
    module: 'PARENT_PORTAL',
    description: 'Multi-child switcher, online fees, documents, polls & circular sign-offs',
    subRoutes: ['/dashboard/parent-portal-v2'],
    section: 'CAMPUS',
  },
  {
    id: 'grievances',
    labelKey: 'nav.grievances',
    label: 'Grievances & Chat',
    href: '/dashboard/grievances',
    icon: MessagesSquare,
    module: 'COMMUNICATION',
    description: 'Moderated parent-teacher chat, anonymous grievances & surveys',
    subRoutes: ['/dashboard/grievances'],
    section: 'CAMPUS',
  },

  // 5. PLATFORM (Phase A Foundation)
  {
    id: 'approvals',
    labelKey: 'nav.approvals',
    label: 'Approvals',
    href: '/dashboard/approvals',
    icon: CheckSquare,
    module: 'APPROVALS',
    description: 'Multi-step approval workflows & inbox',
    subRoutes: ['/dashboard/approvals'],
    section: 'PLATFORM',
  },
  {
    id: 'notifications',
    labelKey: 'nav.notifications',
    label: 'Notifications',
    href: '/dashboard/notifications',
    icon: BellRing,
    module: 'NOTIFICATIONS_ENGINE',
    description: 'Bilingual templates, channels, quiet hours & delivery logs',
    subRoutes: ['/dashboard/notifications'],
    section: 'PLATFORM',
  },
  {
    id: 'documents',
    labelKey: 'nav.documents',
    label: 'Documents',
    href: '/dashboard/documents',
    icon: FileText,
    module: 'DOCUMENT_TEMPLATES',
    description: 'Board-wise letterheads, certificates, receipts & report cards',
    subRoutes: ['/dashboard/documents'],
    section: 'PLATFORM',
  },
  {
    id: 'imports',
    labelKey: 'nav.imports',
    label: 'Import Wizard',
    href: '/dashboard/imports',
    icon: Upload,
    module: 'IMPORT_WIZARD',
    description: 'CSV bulk import with validation & preview for all masters',
    subRoutes: ['/dashboard/imports'],
    section: 'PLATFORM',
  },
  {
    id: 'reports',
    labelKey: 'nav.reports',
    label: 'Reports & Alerts',
    href: '/dashboard/reports',
    icon: BarChart3,
    module: 'REPORTS',
    description: 'Custom report builder & rule-based management alerts',
    subRoutes: ['/dashboard/reports'],
    section: 'PLATFORM',
  },

  // 6. ADMINISTRATION
  {
    id: 'security',
    labelKey: 'nav.security',
    label: 'Security & DPDP',
    href: '/dashboard/security',
    icon: Lock,
    module: 'SECURITY_PRIVACY',
    description: 'DPDP consents, PII masking, retention, 2FA & sessions',
    subRoutes: ['/dashboard/security'],
    section: 'ADMINISTRATION',
  },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    label: 'Settings',
    href: '/dashboard/settings',
    icon: Settings,
    module: 'SETTINGS',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'],
    description: 'School profile, academic years, roles & audit logs',
    subRoutes: [
      '/dashboard/settings',
      '/dashboard/audit-logs',
      '/dashboard/onboarding',
      '/dashboard/platform-admin',
      '/dashboard/components-showcase',
      '/dashboard/multi-campus',
    ],
    section: 'ADMINISTRATION',
  },
];

const SECTION_KEYS: Record<NavModuleItem['section'], string> = {
  CORE: 'nav.core',
  ACADEMICS: 'nav.academics',
  OPERATIONS: 'nav.operations',
  CAMPUS: 'nav.campus',
  PLATFORM: 'nav.foundation',
  ADMINISTRATION: 'nav.administration',
};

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
  const { t } = useLanguage();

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

  const sections: Array<NavModuleItem['section']> = [
    'CORE',
    'ACADEMICS',
    'OPERATIONS',
    'CAMPUS',
    'PLATFORM',
    'ADMINISTRATION',
  ];

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-30 flex flex-col bg-white transition-all duration-200 select-none ${isCollapsed ? 'w-[76px]' : 'w-[230px]'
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

      {/* Navigation Groups (scrollable, never cut off) */}
      <nav
        className="flex-1 min-h-0 overflow-y-auto px-3 py-2 pb-4 space-y-5"
        aria-label="Main navigation"
      >
        {sections.map((sectionName) => {
          const sectionItems = authorizedModules.filter((m) => m.section === sectionName);
          if (sectionItems.length === 0) return null;

          return (
            <div key={sectionName} className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 pb-1 text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
                  {t(SECTION_KEYS[sectionName], sectionName)}
                </div>
              )}

              {sectionItems.map((item) => {
                const Icon = item.icon;
                const displayLabel = t(item.labelKey, item.label);
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(item.href + '/')) ||
                  Boolean(
                    item.subRoutes &&
                    item.subRoutes.some((sub) => pathname === sub || pathname.startsWith(sub + '/'))
                  );

                if (isCollapsed) {
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      title={displayLabel}
                      aria-label={displayLabel}
                      className={`w-11 h-11 mx-auto flex items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B] ${isActive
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
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-[13.5px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B] ${isActive
                      ? 'bg-[#F2545B] text-white font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                      : 'text-[#6B7280] font-medium hover:text-[#14142B] hover:bg-[#F5F6FA]'
                      }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-white' : 'text-[#6B7280]'}`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{displayLabel}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Fixed, Non-Overlapping Footer (Mini Profile + Sign Out) */}
      <div className="p-3 border-t border-[#F0F2F7] bg-white shrink-0 space-y-1.5">
        {!isCollapsed && user && (
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-2xl bg-[#F5F6FA]">
            <Avatar
              name={`${user.firstName} ${user.lastName}`}
              size="sm"
              shape="circle"
              className="shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-[#14142B] truncate leading-tight">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-[11px] text-[#6B7280] truncate leading-tight mt-0.5">
                {currentRole.replace(/_/g, ' ')}
              </p>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className={`flex items-center rounded-full text-[#6B7280] hover:text-[#F2545B] hover:bg-[#FFF0F1] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B] ${isCollapsed
            ? 'w-11 h-11 mx-auto justify-center'
            : 'w-full px-3.5 py-2 text-[13px] font-semibold gap-2.5'
            }`}
          title={t('nav.signOut', 'Sign Out')}
          aria-label="Sign out"
        >
          <LogOut className="w-[17px] h-[17px] shrink-0" strokeWidth={1.75} />
          {!isCollapsed && <span>{t('nav.signOut', 'Sign Out')}</span>}
        </button>
      </div>
    </aside>
  );
};
