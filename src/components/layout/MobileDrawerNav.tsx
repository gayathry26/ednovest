'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X, LogOut, LayoutGrid } from 'lucide-react';
import { SessionUser } from '@/lib/auth';
import { NavSection } from '@/lib/rbac-types';
import { useRbac } from '@/components/rbac/RbacProvider';
import { ICON_MAP } from './Sidebar';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { Avatar } from '@/components/ui/Avatar';

interface MobileDrawerNavProps {
  isOpen: boolean;
  onClose: () => void;
  user: SessionUser;
}

const SECTIONS: NavSection[] = [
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

export const MobileDrawerNav: React.FC<MobileDrawerNavProps> = ({ isOpen, onClose, user }) => {
  const pathname = usePathname();
  const { rbac } = useRbac();

  if (!isOpen) return null;

  const navItems = rbac?.navigation ?? [];
  const filteredCategories = SECTIONS.map((section) => ({
    category: section,
    items: navItems.filter((item) => item.section === section),
  })).filter((cat) => cat.items.length > 0);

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
              {rbac?.roleLabels?.[0] || user.role.replace(/_/g, ' ')}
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
                  const Icon = ICON_MAP[item.iconName] || LayoutGrid;
                  const isActive = pathname === item.href;

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onClose}
                      className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-sm transition-colors ${isActive
                        ? 'bg-[#F2545B] text-white font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                        : 'text-[#6B7280] hover:bg-[#F5F6FA] hover:text-[#14142B]'
                        }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#6B7280]'}`}
                        strokeWidth={1.75}
                      />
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
