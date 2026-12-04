'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutGrid,
  CalendarCheck,
  CalendarDays,
  DollarSign,
  BookOpen,
  Award,
  HeartHandshake,
  GraduationCap,
  Library,
  Menu,
} from 'lucide-react';
import { UserRole } from '@/lib/auth';
import { useRbac } from '@/components/rbac/RbacProvider';

interface MobileBottomNavProps {
  currentRole: UserRole;
  onOpenDrawer?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentRole, onOpenDrawer }) => {
  const pathname = usePathname();
  const { can } = useRbac();

  const getNavTabs = () => {
    switch (currentRole) {
      case 'PARENT':
        return [
          { label: 'Portal', href: '/dashboard/parent', icon: HeartHandshake },
          { label: 'Attendance', href: '/dashboard/parent?view=attendance', icon: CalendarCheck },
          { label: 'Fees', href: '/dashboard/parent?view=fees', icon: DollarSign },
          { label: 'Reports', href: '/dashboard/parent?view=report-cards', icon: Award },
          { label: 'Menu', href: '#menu', icon: Menu, isAction: true },
        ];
      case 'STUDENT':
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Timetable', href: '/dashboard/my-timetable', icon: CalendarDays },
          { label: 'Homework', href: '/dashboard/homework', icon: BookOpen },
          { label: 'Exams', href: '/dashboard/exams', icon: Award },
          { label: 'Menu', href: '#menu', icon: Menu, isAction: true },
        ];
      case 'TEACHER':
      case 'CLASS_TEACHER':
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Classes', href: '/dashboard/my-classes', icon: GraduationCap },
          { label: 'Timetable', href: '/dashboard/my-timetable', icon: CalendarDays },
          { label: 'Attendance', href: '/dashboard/attendance', icon: CalendarCheck },
          { label: 'Menu', href: '#menu', icon: Menu, isAction: true },
        ];
      case 'LIBRARIAN':
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Library', href: '/dashboard/library', icon: Library },
          { label: 'Menu', href: '#menu', icon: Menu, isAction: true },
        ];
      case 'ACCOUNTANT':
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Accounts', href: '/dashboard/student-accounts', icon: GraduationCap },
          { label: 'Fees', href: '/dashboard/fees', icon: DollarSign },
          { label: 'Fees 2.0', href: '/dashboard/fees-v2', icon: DollarSign },
          { label: 'Menu', href: '#menu', icon: Menu, isAction: true },
        ];
      default:
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          ...(can('fees.view') ? [{ label: 'Fees', href: '/dashboard/fees', icon: DollarSign }] : []),
          ...(can('attendance.view') ? [{ label: 'Attendance', href: '/dashboard/attendance', icon: CalendarCheck }] : []),
          ...(can('exams.view') ? [{ label: 'Exams', href: '/dashboard/exams', icon: Award }] : []),
          { label: 'Menu', href: '#menu', icon: Menu, isAction: true },
        ];
    }
  };

  const tabs = getNavTabs();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#ECEEF4] md:hidden shadow-[0_-4px_20px_rgba(20,20,43,0.06)]">
      <div className="flex items-center justify-around h-16 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = pathname === tab.href;

          if (tab.isAction) {
            return (
              <button
                key={tab.label}
                onClick={onOpenDrawer}
                className="flex flex-col items-center justify-center flex-1 py-1 text-[#6B7280] hover:text-[#F2545B] transition-colors cursor-pointer"
              >
                <Icon className="w-5 h-5" strokeWidth={1.75} />
                <span className="text-[11px] font-semibold mt-0.5">{tab.label}</span>
              </button>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors ${
                isActive ? 'text-[#F2545B] font-bold' : 'text-[#6B7280] hover:text-[#14142B]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className={`text-[11px] mt-0.5 ${isActive ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
