import {
  LayoutDashboard, Users, Wallet, GraduationCap, UserCog, CalendarCheck, CalendarClock,
  BookOpen, ClipboardList, FileBadge, Receipt, Bus, Megaphone, ShieldCheck, Baby, User, FileSearch,
} from 'lucide-react';

const ALL = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'MD', 'ACCOUNTANT', 'FACULTY', 'PARENT', 'STUDENT'];
const ADMINS = ['SUPER_ADMIN', 'SCHOOL_ADMIN'];
const OVERSIGHT = [...ADMINS, 'PRINCIPAL'];

/**
 * Single source of truth for sidebar and route guards.
 * Note: the backend enforces the same rules independently — this only controls UI visibility.
 */
export const NAV = [
  { section: 'CORE', path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ALL.filter((r) => r !== 'PARENT' && r !== 'STUDENT') },

  { section: 'STUDENTS', path: '/students', label: 'Students (SIS)', icon: Users, roles: [...OVERSIGHT, 'FACULTY'] },
  { section: 'STUDENTS', path: '/student-accounts', label: 'Student Accounts', icon: Wallet, roles: [...OVERSIGHT, 'ACCOUNTANT', 'MD'] },

  { section: 'ACADEMICS', path: '/academics', label: 'Academics', icon: GraduationCap, roles: [...OVERSIGHT] },
  { section: 'ACADEMICS', path: '/faculty', label: 'Faculty & Allocation', icon: UserCog, roles: [...OVERSIGHT] },
  { section: 'ACADEMICS', path: '/attendance', label: 'Attendance', icon: CalendarCheck, roles: [...OVERSIGHT, 'FACULTY'] },
  { section: 'ACADEMICS', path: '/timetable', label: 'Timetable', icon: CalendarClock, roles: [...OVERSIGHT, 'FACULTY'] },
  { section: 'ACADEMICS', path: '/homework', label: 'Homework', icon: BookOpen, roles: [...OVERSIGHT, 'FACULTY'] },
  { section: 'ACADEMICS', path: '/examinations', label: 'Exams & Marks', icon: ClipboardList, roles: [...OVERSIGHT, 'FACULTY'] },
  { section: 'ACADEMICS', path: '/report-cards', label: 'Report Cards', icon: FileBadge, roles: [...OVERSIGHT, 'FACULTY'] },

  { section: 'FINANCE', path: '/fees', label: 'Finance & Fees', icon: Receipt, roles: [...OVERSIGHT, 'ACCOUNTANT', 'MD'] },
  { section: 'FINANCE', path: '/finance-audit', label: 'Finance Audit Logs', icon: FileSearch, roles: [...ADMINS, 'MD'] },

  { section: 'CAMPUS', path: '/transport', label: 'Transport', icon: Bus, roles: [...OVERSIGHT] },
  { section: 'CAMPUS', path: '/communication', label: 'Communication', icon: Megaphone, roles: [...OVERSIGHT, 'ACCOUNTANT', 'FACULTY'] },

  { section: 'PLATFORM', path: '/settings', label: 'RBAC & Settings', icon: ShieldCheck, roles: [...OVERSIGHT] },

  { section: 'PARENT PORTAL', path: '/parent', label: 'Parent Portal', icon: Baby, roles: ['PARENT'] },
  { section: 'STUDENT PORTAL', path: '/student', label: 'My Portal', icon: User, roles: ['STUDENT'] },
];

export function homePathFor(role) {
  if (role === 'PARENT') return '/parent';
  if (role === 'STUDENT') return '/student';
  return '/dashboard';
}

export function canAccess(role, path) {
  const item = NAV.find((n) => path === n.path || path.startsWith(`${n.path}/`));
  return item ? item.roles.includes(role) : false;
}

export function canWrite(role, module) {
  if (ADMINS.includes(role)) return true;
  if (role === 'PRINCIPAL' || role === 'MD') return false;
  const writes = {
    ACCOUNTANT: ['fees_operations', 'student_accounts'],
    FACULTY: ['attendance', 'homework', 'marks', 'communication'],
  };
  return (writes[role] || []).includes(module);
}
