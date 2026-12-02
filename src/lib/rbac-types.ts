import type { UserRole } from './auth';

export type RbacAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export';

export type NavSection =
  | 'CORE'
  | 'TEACHING'
  | 'ACADEMICS'
  | 'OPERATIONS'
  | 'CAMPUS'
  | 'PLATFORM'
  | 'ADMINISTRATION';

export interface RbacNavItem {
  id: string;
  labelKey: string;
  label: string;
  href: string;
  iconName: string;
  requiredPermission: string;
  anyPermissions?: string[];
  excludePermissions?: string[];
  description: string;
  subRoutes?: string[];
  section: NavSection;
  sortOrder: number;
}

export interface RbacDataScope {
  level: 'PLATFORM' | 'INSTITUTION' | 'ASSIGNED_CLASSES' | 'SELF';
  schoolId: string;
  academicYearId: string | null;
  academicYearName: string | null;
  teacherProfileId: string | null;
  studentProfileId: string | null;
  parentProfileId: string | null;
  assignedClassIds: string[];
  assignedSectionIds: string[];
  assignedSubjectIds: string[];
  advisorSectionIds: string[];
  departmentName: string | null;
}

export interface UserRbacContext {
  userId: string;
  primaryRole: UserRole;
  roles: string[]; // Effective role codes (primary + user_roles)
  roleLabels: string[];
  schoolId: string;
  isSuperAdmin: boolean;
  isSchoolAdmin: boolean;
  isTeacherLike: boolean;
  isClassAdvisor: boolean;
  permissions: string[]; // Sorted effective permission codes
  userOverrides: Array<{
    permissionCode: string;
    isAllowed: boolean;
    reason: string | null;
  }>;
  navigation: RbacNavItem[];
  dataScope: RbacDataScope;
  resolvedAt: string;
}

export const MATRIX_MODULES = [
  { key: 'students', label: 'Student Management', description: 'Student directory, profiles, enrollment & transfers' },
  { key: 'admissions', label: 'Admissions', description: 'Online applications, inquiries & seat conversion' },
  { key: 'attendance', label: 'Attendance', description: 'Daily student & class attendance registers' },
  { key: 'academics', label: 'Academics Config', description: 'Classes, sections, subjects & faculty allocations' },
  { key: 'timetable', label: 'Master Timetable', description: 'Class timetable matrix, substitutions & workload' },
  { key: 'exams', label: 'Examinations & Marks', description: 'Exam schedules, gradebook entry, approval & report cards' },
  { key: 'fees', label: 'Finance & Fees', description: 'Fee structures, collection, receipts & ledger' },
  { key: 'hr', label: 'Teachers & HR', description: 'Faculty directory, payroll, attendance & leave approvals' },
  { key: 'library', label: 'Library', description: 'Book catalog, issue/return & overdue fines' },
  { key: 'transport', label: 'Transport', description: 'Routes, buses, drivers & student transport passes' },
  { key: 'communication', label: 'Communication', description: 'Circulars, announcements, PTM & parent messaging' },
  { key: 'settings', label: 'Settings & Roles', description: 'School profile, RBAC matrix, security & audit logs' },
] as const;

export const MATRIX_ACTIONS: RbacAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'export'];

export const MATRIX_ROLES = [
  { code: 'SCHOOL_ADMIN', label: 'School Admin', description: 'Full institutional administration & RBAC management' },
  { code: 'PRINCIPAL', label: 'Principal', description: 'Academic oversight, exam approvals, monitoring & reports' },
  { code: 'TEACHER', label: 'Teacher', description: 'Assigned classes, timetable, attendance, lessons & marks' },
  { code: 'CLASS_TEACHER', label: 'Class Advisor', description: 'Teacher permissions plus advisor section management' },
  { code: 'ACCOUNTANT', label: 'Accountant', description: 'Fee collection, billing, inventory & financial reports' },
  { code: 'LIBRARIAN', label: 'Librarian', description: 'Library catalog, circulation & book inventory' },
] as const;

export const ALL_SYSTEM_ROLES = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', description: 'Unrestricted platform & multi-school administration' },
  { code: 'SCHOOL_ADMIN', name: 'School Admin', description: 'Full institutional administration, setup & role management' },
  { code: 'PRINCIPAL', name: 'Principal', description: 'Academic leadership, faculty monitoring, exam approvals & reports' },
  { code: 'VICE_PRINCIPAL', name: 'Vice Principal', description: 'Academic operations, discipline & timetable supervision' },
  { code: 'TEACHER', name: 'Teacher', description: 'Teaching workspace scoped to assigned classes, subjects & timetable' },
  { code: 'CLASS_TEACHER', name: 'Class Advisor', description: 'Teacher workspace plus class advisor student & leave oversight' },
  { code: 'ACCOUNTANT', name: 'Accountant', description: 'Fee management, receipts, day-book & financial reporting' },
  { code: 'LIBRARIAN', name: 'Librarian', description: 'Library catalog, issue/return circulation & inventory' },
  { code: 'TRANSPORT_MANAGER', name: 'Transport Manager', description: 'Fleet routes, vehicles, safety & transport passes' },
  { code: 'HR_MANAGER', name: 'HR Manager', description: 'Staff directory, payroll, attendance & leave approvals' },
  { code: 'COUNSELLOR', name: 'Counsellor', description: 'Student wellbeing, guidance & health coordination' },
  { code: 'NURSE', name: 'School Nurse', description: 'Health clinic records & campus medical care' },
  { code: 'RECEPTIONIST', name: 'Receptionist', description: 'Front desk, visitor passes & admission inquiries' },
  { code: 'TRANSPORT_STAFF', name: 'Transport Staff', description: 'Assigned bus routes & daily boarding status' },
  { code: 'PARENT', name: 'Parent', description: 'Parent portal for child attendance, marks, fees & notices' },
  { code: 'STUDENT', name: 'Student', description: 'Student portal for timetable, homework, LMS & results' },
] as const;

/**
 * Central permission-driven navigation catalog.
 * Every sidebar item is rendered strictly from effective user permissions (fail-closed).
 */
export const CENTRAL_NAVIGATION: RbacNavItem[] = [
  // CORE
  {
    id: 'dashboard',
    labelKey: 'nav.dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    iconName: 'LayoutGrid',
    requiredPermission: 'dashboard.view',
    description: 'Overview dashboard and daily schedule',
    subRoutes: ['/dashboard/command-centre'],
    section: 'CORE',
    sortOrder: 10,
  },
  {
    id: 'my-classes',
    labelKey: 'nav.myClasses',
    label: 'My Classes',
    href: '/dashboard/my-classes',
    iconName: 'GraduationCap',
    requiredPermission: 'my_classes.view',
    excludePermissions: ['academics.edit'],
    description: 'Assigned classes, sections, advisor duties & student rosters',
    subRoutes: ['/dashboard/my-classes'],
    section: 'CORE',
    sortOrder: 15,
  },
  {
    id: 'students',
    labelKey: 'nav.students',
    label: 'Students',
    href: '/dashboard/students',
    iconName: 'Users',
    requiredPermission: 'students.view',
    description: 'Student directory, profiles, enrollment & certificates',
    subRoutes: [
      '/dashboard/students',
      '/dashboard/admissions',
      '/dashboard/certificates',
      '/dashboard/id-cards',
      '/dashboard/lifecycle',
      '/dashboard/portfolio',
    ],
    section: 'CORE',
    sortOrder: 20,
  },
  {
    id: 'admissions-v2',
    labelKey: 'nav.admissionsV2',
    label: 'Admissions 2.0',
    href: '/dashboard/admissions-v2',
    iconName: 'UserPlus',
    requiredPermission: 'admissions.view',
    description: 'Online applications, merit list, RTE 25% quota & conversion',
    subRoutes: ['/dashboard/admissions-v2'],
    section: 'CORE',
    sortOrder: 30,
  },
  {
    id: 'attendance',
    labelKey: 'nav.attendance',
    label: 'Attendance',
    href: '/dashboard/attendance',
    iconName: 'CalendarCheck',
    requiredPermission: 'attendance.view',
    description: 'Classroom roll call register and attendance tracking',
    subRoutes: ['/dashboard/attendance'],
    section: 'CORE',
    sortOrder: 40,
  },
  {
    id: 'hr',
    labelKey: 'nav.hr',
    label: 'Teachers & HR',
    href: '/dashboard/hr',
    iconName: 'UsersRound',
    requiredPermission: 'hr.view',
    description: 'Faculty directory, designations, attendance & leave',
    subRoutes: ['/dashboard/hr'],
    section: 'CORE',
    sortOrder: 50,
  },

  // ACADEMICS / TEACHING
  {
    id: 'academics',
    labelKey: 'nav.academics_mod',
    label: 'Academics',
    href: '/dashboard/academics',
    iconName: 'BookOpen',
    requiredPermission: 'academics.view',
    description: 'Classes, sections, subjects, classrooms & faculty allocation',
    subRoutes: [
      '/dashboard/academics',
      '/dashboard/ai-learning',
      '/dashboard/academic-intelligence',
    ],
    section: 'ACADEMICS',
    sortOrder: 60,
  },
  {
    id: 'timetable',
    labelKey: 'nav.timetable',
    label: 'Timetable',
    href: '/dashboard/timetable',
    iconName: 'CalendarDays',
    requiredPermission: 'timetable.view',
    description: 'Master class timetable matrix, faculty view, substitutions & workload',
    subRoutes: ['/dashboard/timetable'],
    section: 'ACADEMICS',
    sortOrder: 70,
  },
  {
    id: 'my-timetable',
    labelKey: 'nav.myTimetable',
    label: 'My Timetable',
    href: '/dashboard/my-timetable',
    iconName: 'CalendarDays',
    requiredPermission: 'my_timetable.view',
    excludePermissions: ['timetable.edit'],
    description: 'Consolidated personal teaching timetable & substitute duties',
    subRoutes: ['/dashboard/my-timetable'],
    section: 'ACADEMICS',
    sortOrder: 75,
  },
  {
    id: 'my-subjects',
    labelKey: 'nav.mySubjects',
    label: 'My Subjects',
    href: '/dashboard/my-subjects',
    iconName: 'BookMarked',
    requiredPermission: 'my_subjects.view',
    excludePermissions: ['academics.edit'],
    description: 'Subjects assigned to you across classes and sections',
    subRoutes: ['/dashboard/my-subjects'],
    section: 'ACADEMICS',
    sortOrder: 78,
  },
  {
    id: 'assignments',
    labelKey: 'nav.assignments',
    label: 'Assignments',
    href: '/dashboard/homework',
    iconName: 'FileCheck2',
    requiredPermission: 'assignments.view',
    excludePermissions: ['academics.edit'],
    description: 'Homework, project submissions & class assignments',
    subRoutes: ['/dashboard/homework'],
    section: 'ACADEMICS',
    sortOrder: 80,
  },
  {
    id: 'study-materials',
    labelKey: 'nav.studyMaterials',
    label: 'Study Materials',
    href: '/dashboard/study-materials',
    iconName: 'FolderOpen',
    requiredPermission: 'study_materials.view',
    excludePermissions: ['academics.edit'],
    description: 'Notes, revision sheets, syllabus PDFs & learning resources',
    subRoutes: ['/dashboard/study-materials'],
    section: 'ACADEMICS',
    sortOrder: 82,
  },
  {
    id: 'lesson-plans',
    labelKey: 'nav.lessonPlans',
    label: 'Lesson Planning',
    href: '/dashboard/lesson-plans',
    iconName: 'Layers',
    requiredPermission: 'lesson_plans.view',
    excludePermissions: ['academics.edit'],
    description: 'Chapter-wise syllabus pacing & weekly lesson plans',
    subRoutes: ['/dashboard/lesson-plans'],
    section: 'ACADEMICS',
    sortOrder: 84,
  },
  {
    id: 'exams',
    labelKey: 'nav.exams',
    label: 'Examinations & Marks',
    href: '/dashboard/exams',
    iconName: 'ClipboardList',
    requiredPermission: 'exams.view',
    description: 'Assessment schedule, subject-wise marks entry & report cards',
    subRoutes: ['/dashboard/exams', '/dashboard/question-bank'],
    section: 'ACADEMICS',
    sortOrder: 90,
  },
  {
    id: 'lms',
    labelKey: 'nav.lms',
    label: 'LMS & Live Classes',
    href: '/dashboard/lms',
    iconName: 'MonitorPlay',
    requiredPermission: 'lms.view',
    description: 'Online courses, CBT exams & live virtual classes',
    subRoutes: ['/dashboard/lms'],
    section: 'ACADEMICS',
    sortOrder: 95,
  },

  // OPERATIONS
  {
    id: 'fees',
    labelKey: 'nav.fees',
    label: 'Finance & Fees',
    href: '/dashboard/fees',
    iconName: 'Wallet',
    requiredPermission: 'fees.view',
    description: 'Fee collection, receipts, dues ledger & accounting',
    subRoutes: ['/dashboard/fees', '/dashboard/finance'],
    section: 'OPERATIONS',
    sortOrder: 100,
  },
  {
    id: 'fees-v2',
    labelKey: 'nav.feesV2',
    label: 'Fees 2.0',
    href: '/dashboard/fees-v2',
    iconName: 'CreditCard',
    requiredPermission: 'fees.view',
    description: 'UPI/QR gateway, AutoPay mandates, cheques & day-book',
    subRoutes: ['/dashboard/fees-v2'],
    section: 'OPERATIONS',
    sortOrder: 110,
  },
  {
    id: 'transport',
    labelKey: 'nav.transport',
    label: 'Transport',
    href: '/dashboard/transport',
    iconName: 'Bus',
    requiredPermission: 'transport.view',
    description: 'Bus routes, stops, vehicle tracking & passes',
    subRoutes: ['/dashboard/transport'],
    section: 'OPERATIONS',
    sortOrder: 120,
  },
  {
    id: 'library',
    labelKey: 'nav.library',
    label: 'Library',
    href: '/dashboard/library',
    iconName: 'Library',
    requiredPermission: 'library.view',
    description: 'Book catalog, issue/returns & fine records',
    subRoutes: ['/dashboard/library'],
    section: 'OPERATIONS',
    sortOrder: 130,
  },
  {
    id: 'inventory',
    labelKey: 'nav.inventory',
    label: 'Inventory',
    href: '/dashboard/inventory',
    iconName: 'Package',
    requiredPermission: 'inventory.view',
    description: 'Supplies, purchase requisitions & campus assets',
    subRoutes: ['/dashboard/inventory'],
    section: 'OPERATIONS',
    sortOrder: 140,
  },

  // CAMPUS
  {
    id: 'hostel',
    labelKey: 'nav.hostel',
    label: 'Hostel',
    href: '/dashboard/hostel',
    iconName: 'Building2',
    requiredPermission: 'hostel.view',
    description: 'Residential wings, dorm rooms & bed allocation',
    subRoutes: ['/dashboard/hostel'],
    section: 'CAMPUS',
    sortOrder: 150,
  },
  {
    id: 'safety',
    labelKey: 'nav.safety',
    label: 'Campus Safety',
    href: '/dashboard/campus-safety',
    iconName: 'ShieldCheck',
    requiredPermission: 'safety.view',
    description: 'Gate security, visitor passes & clinic logs',
    subRoutes: ['/dashboard/campus-safety', '/dashboard/health'],
    section: 'CAMPUS',
    sortOrder: 160,
  },
  {
    id: 'discipline',
    labelKey: 'nav.discipline',
    label: 'Discipline',
    href: '/dashboard/discipline',
    iconName: 'AlertTriangle',
    requiredPermission: 'discipline.view',
    description: 'Student conduct incidents, counselling & merit adjustments',
    subRoutes: ['/dashboard/discipline'],
    section: 'CAMPUS',
    sortOrder: 170,
  },
  {
    id: 'alumni',
    labelKey: 'nav.alumni',
    label: 'Alumni',
    href: '/dashboard/alumni',
    iconName: 'Award',
    requiredPermission: 'alumni.view',
    description: 'Graduated student records & Alumni Directory',
    subRoutes: ['/dashboard/alumni'],
    section: 'CAMPUS',
    sortOrder: 180,
  },
  {
    id: 'communication',
    labelKey: 'nav.communication',
    label: 'Communication',
    href: '/dashboard/communication',
    iconName: 'MessageSquare',
    requiredPermission: 'communication.view',
    description: 'Circulars, parent notices, PTM & events',
    subRoutes: ['/dashboard/communication', '/dashboard/ptm', '/dashboard/events', '/dashboard/parent-portal'],
    section: 'CAMPUS',
    sortOrder: 190,
  },
  {
    id: 'parent-portal-v2',
    labelKey: 'nav.parentPortalV2',
    label: 'Parent Portal 2.0',
    href: '/dashboard/parent-portal-v2',
    iconName: 'UserCheck',
    requiredPermission: 'parent_portal.view',
    description: 'Multi-child switcher, online fees, documents & circular sign-offs',
    subRoutes: ['/dashboard/parent-portal-v2'],
    section: 'CAMPUS',
    sortOrder: 195,
  },
  {
    id: 'grievances',
    labelKey: 'nav.grievances',
    label: 'Grievances & Chat',
    href: '/dashboard/grievances',
    iconName: 'MessagesSquare',
    requiredPermission: 'grievances.view',
    description: 'Moderated parent-teacher chat, grievances & feedback',
    subRoutes: ['/dashboard/grievances'],
    section: 'CAMPUS',
    sortOrder: 200,
  },

  // PLATFORM
  {
    id: 'approvals',
    labelKey: 'nav.approvals',
    label: 'Approvals',
    href: '/dashboard/approvals',
    iconName: 'CheckSquare',
    requiredPermission: 'approvals.view',
    description: 'Multi-step approval workflows & inbox',
    subRoutes: ['/dashboard/approvals'],
    section: 'PLATFORM',
    sortOrder: 210,
  },
  {
    id: 'notifications',
    labelKey: 'nav.notifications',
    label: 'Notifications',
    href: '/dashboard/notifications',
    iconName: 'BellRing',
    requiredPermission: 'notifications.view',
    description: 'Bilingual templates, channels & delivery logs',
    subRoutes: ['/dashboard/notifications'],
    section: 'PLATFORM',
    sortOrder: 220,
  },
  {
    id: 'documents',
    labelKey: 'nav.documents',
    label: 'Documents',
    href: '/dashboard/documents',
    iconName: 'FileText',
    requiredPermission: 'documents.view',
    description: 'Board-wise letterheads, certificates, receipts & report cards',
    subRoutes: ['/dashboard/documents'],
    section: 'PLATFORM',
    sortOrder: 230,
  },
  {
    id: 'imports',
    labelKey: 'nav.imports',
    label: 'Import Wizard',
    href: '/dashboard/imports',
    iconName: 'Upload',
    requiredPermission: 'imports.view',
    description: 'CSV bulk import with validation & preview',
    subRoutes: ['/dashboard/imports'],
    section: 'PLATFORM',
    sortOrder: 240,
  },
  {
    id: 'reports',
    labelKey: 'nav.reports',
    label: 'Reports & Alerts',
    href: '/dashboard/reports',
    iconName: 'BarChart3',
    requiredPermission: 'reports.view',
    description: 'Custom report builder & rule-based management alerts',
    subRoutes: ['/dashboard/reports'],
    section: 'PLATFORM',
    sortOrder: 250,
  },

  // ADMINISTRATION
  {
    id: 'roles',
    labelKey: 'nav.roles',
    label: 'Roles & Permissions',
    href: '/dashboard/roles',
    iconName: 'KeyRound',
    requiredPermission: 'roles.view',
    description: 'Enterprise RBAC permission matrix, user overrides & audit trail',
    subRoutes: ['/dashboard/roles'],
    section: 'ADMINISTRATION',
    sortOrder: 260,
  },
  {
    id: 'security',
    labelKey: 'nav.security',
    label: 'Security & DPDP',
    href: '/dashboard/security',
    iconName: 'Lock',
    requiredPermission: 'security.view',
    description: 'DPDP consents, PII masking, retention, 2FA & sessions',
    subRoutes: ['/dashboard/security'],
    section: 'ADMINISTRATION',
    sortOrder: 270,
  },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    label: 'Settings',
    href: '/dashboard/settings',
    iconName: 'Settings',
    requiredPermission: 'settings.view',
    description: 'School profile, academic years, grading & audit logs',
    subRoutes: [
      '/dashboard/settings',
      '/dashboard/audit-logs',
      '/dashboard/onboarding',
      '/dashboard/platform-admin',
      '/dashboard/multi-campus',
    ],
    section: 'ADMINISTRATION',
    sortOrder: 280,
  },
];

export function hasRbacPermission(
  permissions: string[] | Set<string>,
  required: string | string[],
  mode: 'any' | 'all' = 'any'
): boolean {
  const permSet = permissions instanceof Set ? permissions : new Set(permissions);
  if (permSet.has('*')) return true;
  const list = Array.isArray(required) ? required : [required];
  if (list.length === 0) return true;
  return mode === 'all'
    ? list.every((p) => permSet.has(p))
    : list.some((p) => permSet.has(p));
}
