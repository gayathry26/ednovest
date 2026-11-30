'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Menu,
  Wifi,
  WifiOff,
  Compass,
  LogOut,
  User,
} from 'lucide-react';
import { OmniSearch } from './OmniSearch';
import { RoleSwitcher } from './RoleSwitcher';
import { NotificationCenter } from './NotificationCenter';
import { ThemeToggle } from './ThemeToggle';
import { CreateMenuDropdown } from './CreateMenuDropdown';
import { SessionUser } from '@/lib/auth';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';

interface HeaderProps {
  user: SessionUser;
  onOpenDrawer?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ user, onOpenDrawer }) => {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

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

  return (
    <header className="h-16 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 shadow-2xs">
      {/* 1. Left items: Mobile Hamburger Drawer Button + Session Badge */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Mobile Hamburger Drawer Trigger */}
        <button
          onClick={onOpenDrawer}
          className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:text-emerald-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title="Open Menu Drawer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile brand icon when sidebar is hidden */}
        <div className="md:hidden flex items-center">
          <EdvoNestLogo variant="icon-only" size="sm" />
        </div>

        {/* Active Academic Session Badge */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300">
          <Calendar className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          <span className="text-slate-500">Session:</span>
          <span className="font-semibold text-emerald-900 dark:text-emerald-200">2026–2027 (CBSE)</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        </div>
      </div>

      {/* 2. Centre: Global Search (Ctrl+K Command Palette) */}
      <div className="flex-1 max-w-md mx-3 hidden sm:flex justify-center">
        <OmniSearch userRole={user.role} />
      </div>

      {/* 3. Right items: + Create Dropdown, Tour, Sync status, Role, Notifications, Theme toggle, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Consolidated Primary "+ Create" Dropdown (Replaces duplicate quick action triggers) */}
        <CreateMenuDropdown />

        {/* Role Walkthrough Trigger */}
        <button
          onClick={() => window.dispatchEvent(new CustomEvent('start-walkthrough'))}
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
          title="Restart guided tour for your role"
        >
          <Compass className="w-3.5 h-3.5 text-amber-600" />
          <span>Tour</span>
        </button>

        {/* Real-time Network Indicator */}
        <div
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
            online
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
              : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}
          title={online ? 'Connected to Institutional Cloud OS' : 'Offline mode active (Local Queue)'}
        >
          {online ? <Wifi className="w-3 h-3 text-emerald-600" /> : <WifiOff className="w-3 h-3 text-rose-600" />}
          <span>{online ? 'Synced' : 'Offline'}</span>
        </div>

        {/* Role Switcher */}
        <RoleSwitcher currentRole={user.role} />

        {/* Notification Center */}
        <NotificationCenter userRole={user.role} />

        {/* Theme Toggle (Light / Dark) */}
        <ThemeToggle />

        {/* User Mini Profile Avatar Menu */}
        <div className="relative pl-2 sm:pl-3 border-l border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2 cursor-pointer rounded-lg hover:opacity-90 transition-opacity"
            title="User Profile Menu"
          >
            <div className="w-8 h-8 rounded-full bg-[#065F46] text-white flex items-center justify-center text-xs font-bold shadow-xs">
              {user.firstName[0]}
              {user.lastName[0]}
            </div>

            <div className="hidden md:block text-left text-xs leading-tight">
              <span className="font-semibold text-slate-900 dark:text-white block truncate max-w-[110px]">
                {user.firstName} {user.lastName}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate max-w-[110px]">
                {user.role.replace(/_/g, ' ')}
              </span>
            </div>
          </button>

          {profileOpen && (
            <div
              className="fixed inset-0 z-40"
              onClick={() => setProfileOpen(false)}
            />
          )}

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-[#082820] rounded-xl shadow-xl border border-slate-200 dark:border-[#0F3A2E] p-1.5 z-50 animate-in fade-in-50 zoom-in-95">
              <div className="p-2 border-b border-slate-100 dark:border-[#0F3A2E] mb-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {user.role.replace(/_/g, ' ')}
                </span>
              </div>

              <button
                onClick={() => {
                  setProfileOpen(false);
                  router.push('/dashboard/settings');
                }}
                className="w-full text-left px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>My Profile & Settings</span>
              </button>

              <button
                onClick={handleLogout}
                className="w-full text-left px-2.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
