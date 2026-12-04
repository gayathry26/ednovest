'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { SessionUser } from '@/lib/auth';
import { UserRbacContext } from '@/lib/rbac-types';
import { matchRoutePermissionRule } from '@/lib/rbac-routes';
import { RbacProvider, useRbac } from '@/components/rbac/RbacProvider';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Breadcrumbs } from './Breadcrumbs';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileDrawerNav } from './MobileDrawerNav';
import { QuickActionLauncher } from './QuickActionLauncher';
import { UserWalkthrough } from '@/components/onboarding/UserWalkthrough';
import { ToastContainer } from '@/components/ui/Toast';
import { LanguageProvider } from '@/lib/i18n/LanguageContext';

interface DashboardShellProps {
  user: SessionUser;
  initialRbac: UserRbacContext;
  children: React.ReactNode;
}

const ShellContent: React.FC<{ user: SessionUser; children: React.ReactNode }> = ({
  user,
  children,
}) => {
  const pathname = usePathname();
  const { rbac, can } = useRbac();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('edvonest_sidebar_collapsed');
      if (saved !== null) {
        setIsSidebarCollapsed(JSON.parse(saved));
      } else {
        setIsSidebarCollapsed(window.innerWidth < 1180);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleToggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('edvonest_sidebar_collapsed', JSON.stringify(next));
      } catch { }
      return next;
    });
  };

  const isDashboardHome = pathname === '/dashboard' || pathname === '/dashboard/parent';

  // Fail-closed route guard on direct URL access
  const routeRule = matchRoutePermissionRule(pathname);
  const isRouteDenied = Boolean(
    routeRule && (!rbac || !can(routeRule.required, routeRule.mode || 'any'))
  );

  return (
    <div className="min-h-screen bg-white text-[#14142B] flex flex-col md:flex-row antialiased">
      {/* Desktop Fixed Left White Sidebar (~230px) */}
      <div className="hidden md:block">
        <Sidebar
          user={user}
          currentRole={user.role}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
        />
      </div>

      {/* Mobile Slide-out Drawer */}
      <MobileDrawerNav
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        user={user}
      />

      {/* Right Main Canvas sitting inside a large rounded cool-grey container */}
      <div
        className={`flex-1 ml-0 transition-all duration-200 flex flex-col min-h-screen p-0 md:p-3.5 md:pl-0 ${isSidebarCollapsed ? 'md:ml-[76px]' : 'md:ml-[230px]'
          }`}
      >
        <div className="flex-1 bg-[#F5F6FA] md:rounded-[28px] flex flex-col min-h-full overflow-x-clip">
          <Header user={user} onOpenDrawer={() => setIsDrawerOpen(true)} />

          <main className="flex-1 px-4 sm:px-6 lg:px-8 pb-24 md:pb-8 pt-2 max-w-[1440px] w-full mx-auto space-y-6">
            {!isDashboardHome && <Breadcrumbs userRole={user.role} />}
            {rbac?.isPrincipalReadOnly && !isRouteDenied && (
              <div
                data-testid="principal-readonly-banner"
                className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white border border-[#ECEEF4] text-xs shadow-2xs"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#F2545B] font-bold uppercase tracking-wider text-[10.5px]">
                    View-Only Executive Mode
                  </span>
                  <span className="text-[#6B7280] font-medium">
                    Principal oversight access across all school reports and records. Modifications are restricted to Administrators.
                  </span>
                </div>
              </div>
            )}
            {isRouteDenied && routeRule ? (
              <AccessDenied
                title={routeRule.title}
                message={routeRule.message}
                requiredPermission={routeRule.required}
                currentRole={rbac?.roleLabels?.join(', ') || user.role}
              />
            ) : (
              children
            )}
          </main>
        </div>
      </div>

      {/* Global Quick Action Launcher Modal Engine (Staff/Admin only — never rendered for Parent) */}
      {!rbac?.isParent && <QuickActionLauncher currentRole={user.role} />}

      {/* Role-Specific Lightweight Walkthrough Companion */}
      <UserWalkthrough userRole={user.role} />

      {/* Global Notification Toast Container */}
      <ToastContainer />

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentRole={user.role}
        onOpenDrawer={() => setIsDrawerOpen(true)}
      />
    </div>
  );
};

export const DashboardShell: React.FC<DashboardShellProps> = ({
  user,
  initialRbac,
  children,
}) => {
  return (
    <RbacProvider initialRbac={initialRbac}>
      <LanguageProvider>
        <ShellContent user={user}>{children}</ShellContent>
      </LanguageProvider>
    </RbacProvider>
  );
};
