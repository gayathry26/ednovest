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
  KeyRound,
} from 'lucide-react';
import { OmniSearch } from './OmniSearch';
import { NotificationCenter } from './NotificationCenter';
import { CreateMenuDropdown } from './CreateMenuDropdown';
import { ROLES_LIST } from './RoleSwitcher';
import { SessionUser } from '@/lib/auth';
import { useRbac } from '@/components/rbac/RbacProvider';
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
  const { rbac, can } = useRbac();
  const [online, setOnline] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [rolesExpanded, setRolesExpanded] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [dateSubtitle, setDateSubtitle] = useState('');

  useEffect(() => {
    setOnline(navigator.onLine);
    setDateSubtitle(
      new Date().toLocaleDateString(locale === 'ta' ? 'ta-IN' : 'en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    );
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [locale]);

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
    <header className="h-[72px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 max-w-[1440px] w-full mx-auto shrink-0">
      {/* Left: Mobile Menu + Page Greeting + Date Subtitle */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenDrawer}
          className="md:hidden p-2 rounded-xl bg-white text-[#14142B] hover:text-[#F2545B] shadow-2xs transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B]"
          title="Open navigation menu"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" strokeWidth={1.75} />
        </button>

        <div className="md:hidden shrink-0">
          <EdvoNestLogo variant="icon-only" size="sm" />
        </div>

        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-[24px] leading-tight font-medium text-[#14142B] tracking-tight truncate">
            {t('greeting.welcomeBack', 'Welcome back')}{' '}
            <strong className="font-bold text-[#14142B]">{user.firstName}!</strong>
          </h1>
          <p className="text-[12px] text-[#6B7280] font-medium truncate mt-0.5">
            {dateSubtitle || 'Academic Session 2026–27'}
          </p>
        </div>
      </div>

      {/* Right: Uncluttered 4-item toolbar (Create + Search + Bell + Avatar Dropdown) */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Primary Coral Create Button */}
        <div className="hidden sm:block">
          <CreateMenuDropdown />
        </div>

        {/* Search Trigger Icon (opens Ctrl+K OmniSearch) */}
        <OmniSearch userRole={user.role} compact />

        {/* Notification Bell with Badge */}
        <NotificationCenter userRole={user.role} />

        {/* Single Avatar Dropdown (Language, Session, Role Switch, Settings, Sign Out) */}
        <div className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            aria-label="Open account menu"
            aria-expanded={profileOpen}
            className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-white/80 hover:bg-white border border-[rgba(20,20,43,0.05)] shadow-[0_2px_10px_rgba(20,20,43,0.04)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B]"
            title="Account, Language & Session"
          >
            <Avatar name={`${user.firstName} ${user.lastName}`} size="sm" shape="circle" />
            <span className="hidden sm:inline text-[13px] font-semibold text-[#14142B] max-w-[110px] truncate">
              {user.firstName}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#6B7280] transition-transform duration-150 ${
                profileOpen ? 'rotate-180 text-[#F2545B]' : ''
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
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-[20px] shadow-[0_14px_40px_rgba(20,20,43,0.14)] p-2 z-50 border border-[rgba(20,20,43,0.06)]">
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
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                    online ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FFE4E6] text-[#E0434A]'
                  }`}
                >
                  {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  {online ? 'Synced' : 'Offline'}
                </span>
              </div>

              {/* Compact Session + Language Preferences */}
              <div className="px-3 py-2.5 border-b border-[#F0F2F7] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-medium">
                    <Calendar className="w-3.5 h-3.5 text-[#F2545B]" />
                    Academic Session
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F5F6FA] text-[#14142B] font-semibold text-[11px]">
                    2026–27
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-medium">
                    <Languages className="w-3.5 h-3.5 text-[#F2545B]" />
                    Language
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-full bg-[#F5F6FA]">
                    <button
                      type="button"
                      onClick={() => setLocale('en')}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                        locale === 'en' ? 'bg-[#14142B] text-white' : 'text-[#6B7280] hover:text-[#14142B]'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocale('ta')}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                        locale === 'ta' ? 'bg-[#14142B] text-white' : 'text-[#6B7280] hover:text-[#14142B]'
                      }`}
                    >
                      தமிழ்
                    </button>
                  </div>
                </div>
              </div>

              {/* Switch Role Accordion (Administrators only — prevents privilege escalation) */}
              {rbac?.isSchoolAdmin && (
                <div className="py-1.5 border-b border-[#F0F2F7]">
                  <button
                    type="button"
                    onClick={() => setRolesExpanded(!rolesExpanded)}
                    disabled={isSwitching}
                    className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs font-semibold text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
                  >
                    <span>Switch Role View</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#6B7280] transition-transform ${
                        rolesExpanded ? 'rotate-180 text-[#F2545B]' : ''
                      }`}
                    />
                  </button>

                  {rolesExpanded && (
                    <div className="mt-1 max-h-48 overflow-y-auto space-y-0.5 px-1">
                      {ROLES_LIST.filter((r) => rbac.isSuperAdmin || r.id !== 'SUPER_ADMIN').map((role) => {
                        const isSelected = role.id === user.role;
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => handleSwitchRole(role.id)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer ${
                              isSelected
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
              )}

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

                {can('roles.view') && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      router.push('/dashboard/roles');
                    }}
                    className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-[#6B7280]" strokeWidth={1.75} />
                    <span>Roles & Permissions</span>
                  </button>
                )}

                {can('settings.view') && (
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
                )}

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
