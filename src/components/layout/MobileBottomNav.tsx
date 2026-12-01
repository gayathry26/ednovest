'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutGrid,
  CalendarCheck,
  DollarSign,
  BookOpen,
  Award,
  HeartHandshake,
  GraduationCap,
  ShieldCheck,
  ClipboardList,
  Compass,
  Menu,
} from 'lucide-react';
import { UserRole } from '@/lib/auth';

interface MobileBottomNavProps {
  currentRole: UserRole;
  onOpenDrawer?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentRole, onOpenDrawer }) => {
  const pathname = usePathname();

  const getNavTabs = () => {
    switch (currentRole) {
      case 'PARENT':
        return [
          { label: 'Portal', href: '/dashboard/parent-portal', icon: HeartHandshake },
          { label: 'Fees', href: '/dashboard/fees', icon: DollarSign },
          { label: 'Attendance', href: '/dashboard/attendance', icon: CalendarCheck },
          { label: 'Homework', href: '/dashboard/homework', icon: BookOpen },
          { label: 'Results', href: '/dashboard/exams', icon: Award },
        ];
      case 'STUDENT':
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Timetable', href: '/dashboard/timetable', icon: CalendarCheck },
          { label: 'Homework', href: '/dashboard/homework', icon: BookOpen },
          { label: 'Exams', href: '/dashboard/exams', icon: Award },
          { label: 'Portfolio', href: '/dashboard/portfolio', icon: Compass },
        ];
      case 'TEACHER':
      case 'CLASS_TEACHER':
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Attendance', href: '/dashboard/attendance', icon: CalendarCheck },
          { label: 'Homework', href: '/dashboard/homework', icon: BookOpen },
          { label: 'Lessons', href: '/dashboard/lesson-plans', icon: ClipboardList },
          { label: 'Students', href: '/dashboard/students', icon: GraduationCap },
        ];
      default:
        return [
          { label: 'Home', href: '/dashboard', icon: LayoutGrid },
          { label: 'Fees', href: '/dashboard/fees', icon: DollarSign },
          { label: 'Attendance', href: '/dashboard/attendance', icon: CalendarCheck },
          { label: 'Safety', href: '/dashboard/campus-safety', icon: ShieldCheck },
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
