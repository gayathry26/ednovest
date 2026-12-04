'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutGrid,
  Users,
  CalendarCheck,
  CalendarDays,
  BookOpen,
  BookMarked,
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
  FileCheck2,
  FolderOpen,
  Layers,
  MonitorPlay,
  Lock,
  KeyRound,
  BarChart3,
  CreditCard,
  UserPlus,
  UserCheck,
  MessagesSquare,
  GraduationCap,
  AlertTriangle,
  Award,
} from 'lucide-react';
import { UserRole, SessionUser } from '@/lib/auth';
import { NavSection } from '@/lib/rbac-types';
import { useRbac } from '@/components/rbac/RbacProvider';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { Avatar } from '@/components/ui/Avatar';
import { useLanguage } from '@/lib/i18n/LanguageContext';

export const ICON_MAP: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  LayoutGrid,
  Users,
  CalendarCheck,
  CalendarDays,
  BookOpen,
  BookMarked,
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
  BellRing,
  CheckSquare,
  Upload,
  FileText,
  FileCheck2,
  FolderOpen,
  Layers,
  MonitorPlay,
  Lock,
  KeyRound,
  BarChart3,
  CreditCard,
  UserPlus,
  UserCheck,
  MessagesSquare,
  GraduationCap,
  AlertTriangle,
  Award,
};

const SECTION_KEYS: Record<NavSection, string> = {
  CORE: 'nav.core',
  'MY CHILDREN': 'nav.myChildren',
  TEACHING: 'nav.teaching',
  ACADEMICS: 'nav.academics',
  FINANCE: 'nav.finance',
  OPERATIONS: 'nav.operations',
  CAMPUS: 'nav.campus',
  TRANSPORT: 'nav.transport',
  PLATFORM: 'nav.foundation',
  ACCOUNT: 'nav.account',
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
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useLanguage();
  const { rbac } = useRbac();
  const currentView = searchParams?.get('view') || '';
  const currentTab = searchParams?.get('tab') || '';

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch (e) {
      console.error('Logout error:', e);
    }
  };

  // Fail-closed: render strictly from server-resolved RBAC navigation
  const authorizedModules = useMemo(() => {
    return rbac?.navigation ?? [];
  }, [rbac]);

  const sections: NavSection[] = [
    'CORE',
    'MY CHILDREN',
    'TEACHING',
    'ACADEMICS',
    'FINANCE',
    'OPERATIONS',
    'CAMPUS',
    'TRANSPORT',
    'PLATFORM',
    'ACCOUNT',
    'ADMINISTRATION',
  ];

  const roleBadgeText =
    rbac?.roleLabels && rbac.roleLabels.length > 0
      ? rbac.roleLabels[0]
      : currentRole.replace(/_/g, ' ');

  return (
    <aside
      data-testid="rbac-sidebar"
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

      {/* Permission-Driven Navigation Groups */}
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
                const Icon = ICON_MAP[item.iconName] || LayoutGrid;
                const displayLabel = t(item.labelKey, item.label);
                const [itemBasePath, itemQuery] = item.href.split('?');
                const itemParams = new URLSearchParams(itemQuery || '');
                const itemView = itemParams.get('view') || '';
                const itemTab = itemParams.get('tab') || '';
                const isActive = itemQuery
                  ? pathname === itemBasePath &&
                  ((itemView && currentView === itemView) || (itemTab && currentTab === itemTab))
                  : (pathname === itemBasePath && !currentView && !currentTab) ||
                  (itemBasePath !== '/dashboard' &&
                    itemBasePath !== '/dashboard/parent' &&
                    pathname.startsWith(itemBasePath + '/')) ||
                  Boolean(
                    !currentView &&
                    !currentTab &&
                    item.subRoutes &&
                    item.subRoutes.some(
                      (sub) => pathname === sub || pathname.startsWith(sub + '/')
                    )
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
                      className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-white' : 'text-[#6B7280]'
                        }`}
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
              <p className="text-[11px] text-[#6B7280] truncate leading-tight mt-0.5 uppercase tracking-wide">
                {roleBadgeText}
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
