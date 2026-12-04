'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  Search,
  X,
  Loader2,
  ArrowRight,
  BookOpen,
  GraduationCap,
  DollarSign,
  Users,
  CalendarCheck,
  ClipboardList,
  FileCheck2,
  Bus,
  Library,
  UserPlus,
  MessageSquare,
  CornerDownLeft,
  Clock,
  Star,
  Zap,
  FileDown,
  Layers,
} from 'lucide-react';
import { UserRole } from '@/lib/auth';
import { triggerQuickAction, QuickActionKey } from './QuickActionLauncher';

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  url: string;
  quickActionKey?: QuickActionKey;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface RecentPage {
  title: string;
  url: string;
  category: string;
  timestamp: number;
}

interface OmniSearchProps {
  userRole?: UserRole;
  compact?: boolean;
}

const DEFAULT_ACTIONS: Array<{
  id: string;
  title: string;
  subtitle: string;
  url: string;
  category: string;
  roles: UserRole[];
  quickActionKey?: QuickActionKey;
  icon: React.ComponentType<{ className?: string }>;
}> = [
    {
      id: 'act-student-accounts',
      title: 'Student Accounts',
      subtitle: 'Student fee balances, due dates, concessions & receipts',
      url: '/dashboard/student-accounts',
      category: 'Finance',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'],
      icon: Users,
    },
    {
      id: 'act-attendance',
      title: 'Mark Class Attendance',
      subtitle: 'Daily classroom register & roll call',
      url: '/dashboard/attendance',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'],
      quickActionKey: 'MARK_ATTENDANCE',
      icon: CalendarCheck,
    },
    {
      id: 'act-fees',
      title: 'Collect Student Fee',
      subtitle: 'Fee counter instant payment receipt',
      url: '/dashboard/fees',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'],
      quickActionKey: 'RECORD_PAYMENT',
      icon: DollarSign,
    },
    {
      id: 'act-fee-reports',
      title: 'Fee Reports & Analytics',
      subtitle: 'Collections, pending dues & reconciliation reports',
      url: '/dashboard/fees?tab=analytics',
      category: 'Finance',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'],
      icon: FileDown,
    },
    {
      id: 'act-student',
      title: 'Register New Student',
      subtitle: 'Admission enrollment form',
      url: '/dashboard/students',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'RECEPTIONIST'],
      quickActionKey: 'ADD_STUDENT',
      icon: UserPlus,
    },
    {
      id: 'act-homework',
      title: 'Assign Homework',
      subtitle: 'Publish class section assignment',
      url: '/dashboard/homework',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'],
      quickActionKey: 'CREATE_HOMEWORK',
      icon: ClipboardList,
    },
    {
      id: 'act-exam',
      title: 'Schedule Examination',
      subtitle: 'Create test paper or term exam',
      url: '/dashboard/exams',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'],
      quickActionKey: 'CREATE_EXAM',
      icon: FileCheck2,
    },
    {
      id: 'act-announcement',
      title: 'Publish Announcement',
      subtitle: 'Dispatch circular to parents & staff',
      url: '/dashboard/communication',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
      quickActionKey: 'SEND_ANNOUNCEMENT',
      icon: MessageSquare,
    },
    {
      id: 'act-report',
      title: 'Generate School Report',
      subtitle: 'Fees, exams & attendance summary',
      url: '/dashboard/reports',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'HR_MANAGER'],
      icon: FileDown,
    },
    {
      id: 'act-teacher',
      title: 'Add Faculty Member',
      subtitle: 'Onboard teaching faculty or staff',
      url: '/dashboard/hr',
      category: 'Quick Action',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'HR_MANAGER'],
      quickActionKey: 'ADD_TEACHER',
      icon: Users,
    },
    {
      id: 'act-transport',
      title: 'School Bus Routes',
      subtitle: 'Vehicle routes and stops',
      url: '/dashboard/transport',
      category: 'Campus',
      roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'TRANSPORT_MANAGER', 'PARENT', 'STUDENT'],
      icon: Bus,
    },
  ];

export const OmniSearch: React.FC<OmniSearchProps> = ({ userRole = 'SCHOOL_ADMIN', compact = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'ACTIONS' | 'RECENT' | 'MODULES' | 'STUDENTS'>('ALL');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentPages, setRecentPages] = useState<RecentPage[]>([]);
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);

  const router = useRouter();
  const pathname = usePathname();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const storedRecent = localStorage.getItem('edvonest_recent_pages');
      if (storedRecent) setRecentPages(JSON.parse(storedRecent));
      const storedPinned = localStorage.getItem('edvonest_pinned_nav');
      if (storedPinned) setPinnedHrefs(JSON.parse(storedPinned));
    } catch { }
  }, [isOpen]);

  useEffect(() => {
    if (!pathname || pathname === '/login') return;
    try {
      const routeNameMap: Record<string, { title: string; category: string }> = {
        '/dashboard': { title: 'Dashboard', category: 'Dashboard' },
        '/dashboard/attendance': { title: 'Attendance Register', category: 'Academics' },
        '/dashboard/homework': { title: 'Homework & Assignments', category: 'Academics' },
        '/dashboard/exams': { title: 'Examinations & Marks', category: 'Academics' },
        '/dashboard/timetable': { title: 'Class Timetable', category: 'Academics' },
        '/dashboard/fees': { title: 'Fee Management', category: 'Finance' },
        '/dashboard/finance': { title: 'Accounting & Ledger', category: 'Finance' },
        '/dashboard/students': { title: 'Student Directory', category: 'Students' },
        '/dashboard/admissions': { title: 'Admissions CRM', category: 'Students' },
        '/dashboard/hr': { title: 'Teachers & HR', category: 'Staff' },
        '/dashboard/transport': { title: 'School Transport', category: 'Campus' },
        '/dashboard/library': { title: 'Digital Library', category: 'Campus' },
        '/dashboard/hostel': { title: 'Hostel Management', category: 'Campus' },
        '/dashboard/campus-safety': { title: 'Campus Safety', category: 'Campus' },
        '/dashboard/communication': { title: 'Communication', category: 'Overview' },
        '/dashboard/settings': { title: 'School Settings', category: 'Administration' },
      };

      const matched = routeNameMap[pathname] || {
        title: pathname.split('/').pop()?.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) || 'Page',
        category: 'Module',
      };

      const currentStored = localStorage.getItem('edvonest_recent_pages');
      let currentList: RecentPage[] = currentStored ? JSON.parse(currentStored) : [];
      currentList = [
        { title: matched.title, url: pathname, category: matched.category, timestamp: Date.now() },
        ...currentList.filter((p) => p.url !== pathname),
      ].slice(0, 8);

      localStorage.setItem('edvonest_recent_pages', JSON.stringify(currentList));
      setRecentPages(currentList);
    } catch { }
  }, [pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!query || query.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setResults(data.results || []);
        setSelectedIndex(0);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const roleAuthorizedActions = useMemo(
    () => DEFAULT_ACTIONS.filter((action) => action.roles.includes(userRole)),
    [userRole]
  );

  const handleSelect = (item: SearchResultItem | RecentPage | (typeof DEFAULT_ACTIONS)[0]) => {
    setIsOpen(false);
    setQuery('');
    if ('quickActionKey' in item && item.quickActionKey) {
      triggerQuickAction(item.quickActionKey);
    } else {
      router.push(item.url);
    }
  };

  const displayItems = useMemo(() => {
    if (query.length >= 2) {
      if (activeTab === 'ALL') return results;
      if (activeTab === 'MODULES') return results.filter((r) => r.category === 'ERP Modules');
      if (activeTab === 'STUDENTS') return results.filter((r) => r.category === 'Students');
      if (activeTab === 'ACTIONS')
        return roleAuthorizedActions.filter(
          (a) =>
            a.title.toLowerCase().includes(query.toLowerCase()) ||
            a.subtitle.toLowerCase().includes(query.toLowerCase())
        );
      return results;
    }

    if (activeTab === 'ACTIONS') return roleAuthorizedActions;
    if (activeTab === 'RECENT')
      return recentPages.map((p) => ({
        id: p.url,
        title: p.title,
        subtitle: `Visited recently • ${p.category}`,
        category: 'Recent',
        url: p.url,
        icon: Clock,
      }));
    if (activeTab === 'MODULES')
      return [
        { id: 'mod-attendance', title: 'Attendance Register', subtitle: 'Classroom & staff attendance', category: 'ERP Modules', url: '/dashboard/attendance', icon: CalendarCheck },
        { id: 'mod-fees', title: 'Fee Management', subtitle: 'Fee collection & receipts', category: 'ERP Modules', url: '/dashboard/fees', icon: DollarSign },
        { id: 'mod-students', title: 'Student Directory', subtitle: 'Profiles & enrollment records', category: 'ERP Modules', url: '/dashboard/students', icon: GraduationCap },
        { id: 'mod-exams', title: 'Examinations & Marks', subtitle: 'Report cards & grading', category: 'ERP Modules', url: '/dashboard/exams', icon: FileCheck2 },
        { id: 'mod-homework', title: 'Homework & Assignments', subtitle: 'Homework tasks & submissions', category: 'ERP Modules', url: '/dashboard/homework', icon: ClipboardList },
        { id: 'mod-transport', title: 'School Transport', subtitle: 'Vehicle routes & stops', category: 'ERP Modules', url: '/dashboard/transport', icon: Bus },
      ];

    return [
      ...roleAuthorizedActions.slice(0, 5),
      ...recentPages.slice(0, 3).map((p) => ({
        id: `rec-${p.url}`,
        title: p.title,
        subtitle: `Recently Visited • ${p.category}`,
        category: 'Recent',
        url: p.url,
        icon: Clock,
      })),
    ];
  }, [query, activeTab, results, roleAuthorizedActions, recentPages]);

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (displayItems.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + (displayItems.length || 1)) % (displayItems.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (displayItems[selectedIndex]) {
        handleSelect(displayItems[selectedIndex]);
      }
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'ERP Modules':
        return <Layers className="w-4 h-4 text-[#F2545B]" />;
      case 'Students':
        return <GraduationCap className="w-4 h-4 text-[#F2545B]" />;
      case 'Teachers & Staff':
        return <Users className="w-4 h-4 text-[#0E7490]" />;
      case 'Classes & Wings':
        return <BookOpen className="w-4 h-4 text-[#6D28D9]" />;
      case 'Library Books':
        return <Library className="w-4 h-4 text-[#15803D]" />;
      case 'Fee Invoices':
        return <DollarSign className="w-4 h-4 text-[#CA8A04]" />;
      case 'Quick Action':
        return <Zap className="w-4 h-4 text-[#F2545B]" />;
      case 'Campus':
        return <Bus className="w-4 h-4 text-[#0E7490]" />;
      case 'Recent':
        return <Clock className="w-4 h-4 text-[#A0A4B0]" />;
      default:
        return <ArrowRight className="w-4 h-4 text-[#F2545B]" />;
    }
  };

  return (
    <>
      {compact ? (
        <button
          onClick={() => setIsOpen(true)}
          className="p-2 text-[#14142B] hover:text-[#F2545B] hover:bg-white rounded-full transition-colors cursor-pointer"
          aria-label="Search (Ctrl+K)"
          title="Search (Ctrl+K)"
        >
          <Search className="w-5 h-5" strokeWidth={1.75} />
        </button>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#ECEEF4] hover:border-[#F2545B]/40 rounded-full text-xs text-[#6B7280] transition-all w-60 sm:w-72 justify-between select-none cursor-pointer shadow-2xs group"
          aria-label="Search or Quick Command"
        >
          <span className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#A0A4B0] group-hover:text-[#F2545B] transition-colors" />
            <span className="group-hover:text-[#14142B] transition-colors font-medium">Search...</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] bg-[#F5F6FA] rounded text-[#6B7280] font-mono font-semibold">
            Ctrl K
          </kbd>
        </button>
      )}

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-16 p-3 sm:p-4 bg-[#14142B]/40 backdrop-blur-[2px] animate-in fade-in duration-150"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Global Search"
        >
          <div
            className="w-full max-w-2xl bg-white rounded-[20px] shadow-[0_20px_50px_rgba(20,20,43,0.18)] overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-[#F0F2F7] flex items-center gap-3">
              <Search className="w-5 h-5 text-[#F2545B] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search students, teachers, classes, modules, or actions..."
                className="w-full text-sm bg-transparent border-none text-[#14142B] placeholder:text-[#A0A4B0] focus:outline-none"
              />
              {loading && <Loader2 className="w-4 h-4 animate-spin text-[#F2545B] shrink-0" />}
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="p-1 text-[#A0A4B0] hover:text-[#14142B] rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <kbd className="hidden sm:inline-block px-2 py-0.5 text-xs bg-[#F5F6FA] rounded-lg text-[#6B7280] font-mono">
                ESC
              </kbd>
            </div>

            <div className="flex items-center gap-1.5 px-4 py-2.5 bg-[#FAFBFD] border-b border-[#F0F2F7] text-xs overflow-x-auto">
              {(['ALL', 'ACTIONS', 'RECENT', 'MODULES', 'STUDENTS'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setSelectedIndex(0);
                  }}
                  className={`px-3 py-1.5 rounded-full font-semibold transition-all whitespace-nowrap cursor-pointer text-xs ${activeTab === tab
                    ? 'bg-[#F2545B] text-white'
                    : 'text-[#6B7280] hover:bg-white hover:text-[#14142B]'
                    }`}
                >
                  {tab === 'ALL' && 'All Results'}
                  {tab === 'ACTIONS' && 'Quick Actions'}
                  {tab === 'RECENT' && 'Recent'}
                  {tab === 'MODULES' && 'Modules'}
                  {tab === 'STUDENTS' && 'Students'}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto p-2.5 max-h-[58vh] space-y-1">
              {query.length >= 2 && displayItems.length === 0 && !loading && (
                <div className="p-8 text-center text-sm text-[#6B7280] space-y-1.5">
                  <p className="font-semibold text-[#14142B]">No matches found for &ldquo;{query}&rdquo;</p>
                  <p className="text-xs">Try searching by student name, admission number, or module keyword.</p>
                </div>
              )}

              {displayItems.map((item, idx) => {
                const isSelected = selectedIndex === idx;
                const isPinned = pinnedHrefs.includes(item.url);
                const CustomIcon = 'icon' in item && item.icon ? item.icon : null;

                return (
                  <button
                    key={`${('id' in item && item.id) ? item.id : item.url}-${idx}`}
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`w-full text-left p-2.5 rounded-xl flex items-center justify-between transition-all group cursor-pointer ${isSelected ? 'bg-[#FFF0F1] text-[#F2545B]' : 'hover:bg-[#F5F6FA]'
                      }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-xl shrink-0 ${isSelected ? 'bg-white text-[#F2545B] shadow-2xs' : 'bg-[#F5F6FA] text-[#6B7280]'
                          }`}
                      >
                        {CustomIcon ? <CustomIcon className="w-4 h-4" /> : getCategoryIcon(item.category)}
                      </div>
                      <div className="truncate">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#14142B] truncate">{item.title}</p>
                          {isPinned && <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B] shrink-0" />}
                        </div>
                        <p className="text-xs text-[#6B7280] truncate mt-0.5">{item.subtitle}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="text-[11px] bg-[#F5F6FA] text-[#6B7280] px-2.5 py-0.5 rounded-full font-semibold">
                        {item.category}
                      </span>
                      {isSelected ? (
                        <CornerDownLeft className="w-4 h-4 text-[#F2545B]" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-[#A0A4B0] group-hover:text-[#F2545B] transition-colors" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
