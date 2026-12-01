'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Menu,
  ChevronDown,
  LogOut,
  Compass,
  Calendar,
  Wifi,
  WifiOff,
  Check,
  Settings,
  Languages,
} from 'lucide-react';
import { OmniSearch } from './OmniSearch';
import { NotificationCenter } from './NotificationCenter';
import { CreateMenuDropdown } from './CreateMenuDropdown';
import { ROLES_LIST } from './RoleSwitcher';
import { SessionUser } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { Avatar } from '@/components/ui/Avatar';
import { useLanguage } from '@/lib/i18n/LanguageContext';

interface HeaderProps {
  user: SessionUser;
  onOpenDrawer?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ user, onOpenDrawer }) => {
  const router = useRouter();
  const { locale, setLocale, t } = useLanguage();
  const [online, setOnline] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [rolesExpanded, setRolesExpanded] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleSwitchRole = async (roleId: string) => {
    setIsSwitching(true);
    setProfileOpen(false);
    try {
      const res = await fetch('/api/auth/switch-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: roleId }),
      });
      if (res.ok) {
        router.refresh();
        window.location.href = '/dashboard';
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSwitching(false);
    }
  };

  const activeRoleLabel =
    ROLES_LIST.find((r) => r.id === user.role)?.label || user.role.replace(/_/g, ' ');

  return (
    <header className="px-5 sm:px-7 pt-5 pb-3 flex items-center justify-between gap-4">
      {/* Left: Mobile Menu + Greeting "Welcome back <UserName>!" */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenDrawer}
          className="md:hidden p-2 rounded-xl bg-white text-[#14142B] hover:text-[#F2545B] shadow-2xs transition-colors cursor-pointer shrink-0"
          title="Open navigation menu"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" strokeWidth={1.75} />
        </button>

        <div className="md:hidden shrink-0">
          <EdvoNestLogo variant="icon-only" size="sm" />
        </div>

        <h2 className="text-[18px] sm:text-[21px] font-medium text-[#14142B] tracking-tight truncate">
          {t('greeting.welcomeBack', 'Welcome back')}{' '}
          <strong className="font-bold text-[#14142B]">{user.firstName}!</strong>
        </h2>
      </div>

      {/* Right: Clean uncluttered controls matching reference */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Language Toggle Pill (English / தமிழ்) */}
        <button
          type="button"
          onClick={() => setLocale(locale === 'en' ? 'ta' : 'en')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#FFF0F1] text-xs font-semibold text-[#14142B] hover:text-[#F2545B] shadow-[0_2px_10px_rgba(20,20,43,0.04)] transition-all cursor-pointer"
          title="Switch UI language (English / Tamil)"
          aria-label="Toggle language"
        >
          <Languages className="w-3.5 h-3.5 text-[#F2545B]" strokeWidth={1.75} />
          <span>{locale === 'en' ? 'தமிழ்' : 'EN'}</span>
        </button>

        {/* Subtle Session Pill on wide desktop */}
        <div className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-xs font-medium text-[#6B7280] shadow-[0_2px_10px_rgba(20,20,43,0.04)]">
          <Calendar className="w-3.5 h-3.5 text-[#F2545B]" strokeWidth={1.75} />
          <span>2026–27</span>
        </div>

        {/* Clean Ghost Quick Create Button */}
        <div className="hidden lg:block">
          <CreateMenuDropdown />
        </div>

        {/* Minimal Search Trigger Icon (opens Ctrl+K OmniSearch) */}
        <OmniSearch userRole={user.role} compact />

        {/* Bell Icon with small Coral Badge */}
        <NotificationCenter userRole={user.role} />

        {/* User Avatar + Name + Chevron Dropdown (Role Switch, Tour, Sync, Logout live here) */}
        <div className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full hover:bg-white transition-all cursor-pointer"
            title="Account & Role Menu"
          >
            <Avatar
              name={`${user.firstName} ${user.lastName}`}
              size="sm"
              shape="circle"
            />
            <span className="hidden sm:inline text-sm font-semibold text-[#14142B] max-w-[120px] truncate">
              {user.firstName}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#6B7280] transition-transform duration-150 ${profileOpen ? 'rotate-180 text-[#F2545B]' : ''
                }`}
              strokeWidth={1.75}
            />
          </button>

          {profileOpen && (
            <div
              className="fixed inset-0 z-40"
              onClick={() => {
                setProfileOpen(false);
                setRolesExpanded(false);
              }}
            />
          )}

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-[20px] shadow-[0_14px_40px_rgba(20,20,43,0.14)] p-2 z-50 animate-in fade-in-50 zoom-in-95 border border-[#F0F2F7]">
              {/* Profile Summary */}
              <div className="px-3 py-2.5 border-b border-[#F0F2F7] flex items-center gap-3">
                <Avatar name={`${user.firstName} ${user.lastName}`} size="md" shape="circle" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#14142B] truncate">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="text-xs text-[#6B7280] truncate">{activeRoleLabel}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${online ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FFE4E6] text-[#E0434A]'
                    }`}
                >
                  {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  {online ? 'Synced' : 'Offline'}
                </span>
              </div>

              {/* Switch Role Accordion */}
              <div className="py-1.5 border-b border-[#F0F2F7]">
                <button
                  type="button"
                  onClick={() => setRolesExpanded(!rolesExpanded)}
                  disabled={isSwitching}
                  className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs font-semibold text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
                >
                  <span>Switch Role View</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#6B7280] transition-transform ${rolesExpanded ? 'rotate-180 text-[#F2545B]' : ''
                      }`}
                  />
                </button>

                {rolesExpanded && (
                  <div className="mt-1 max-h-52 overflow-y-auto space-y-0.5 px-1">
                    {ROLES_LIST.map((role) => {
                      const isSelected = role.id === user.role;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => handleSwitchRole(role.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer ${isSelected
                            ? 'bg-[#FFF0F1] text-[#F2545B] font-semibold'
                            : 'text-[#6B7280] hover:bg-[#F5F6FA] hover:text-[#14142B]'
                            }`}
                        >
                          <span className="truncate">{role.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#F2545B] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Utility Actions */}
              <div className="py-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    window.dispatchEvent(new CustomEvent('start-walkthrough'));
                  }}
                  className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#F2545B]" strokeWidth={1.75} />
                  <span>Guided Tour</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    router.push('/dashboard/settings');
                  }}
                  className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#6B7280]" strokeWidth={1.75} />
                  <span>School Settings</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-[#F2545B] hover:bg-[#FFF0F1] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
