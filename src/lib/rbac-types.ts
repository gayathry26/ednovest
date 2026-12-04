import type { UserRole } from './auth';

export type RbacAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export';

export type NavSection =
  | 'CORE'
  | 'MY CHILDREN'
  | 'TEACHING'
  | 'ACADEMICS'
  | 'FINANCE'
  | 'OPERATIONS'
  | 'CAMPUS'
  | 'TRANSPORT'
  | 'PLATFORM'
  | 'ACCOUNT'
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
  roles: string[];
  roleLabels: string[];
  schoolId: string;
  isSuperAdmin: boolean;
  isSchoolAdmin: boolean;
  isPrincipalReadOnly: boolean;
  isAccountant: boolean;
  isParent: boolean;
  isTeacherLike: boolean;
  isClassAdvisor: boolean;
  permissions: string[];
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
  { key: 'students', label: 'Student Management', description: 'Student directory, profiles, enrollment & accounts' },
  { key: 'admissions', label: 'Admissions', description: 'Online applications, inquiries & seat conversion' },
  { key: 'attendance', label: 'Attendance', description: 'Daily student & class attendance registers' },
  { key: 'academics', label: 'Academics Config', description: 'Classes, sections, subjects & faculty allocations' },
  { key: 'timetable', label: 'Master Timetable', description: 'Class timetable matrix, substitutions & workload' },
  { key: 'exams', label: 'Examinations & Marks', description: 'Exam schedules, gradebook entry & report cards' },
  { key: 'fees', label: 'Finance & Fees', description: 'Fee structures, collection, receipts & ledger' },
  { key: 'hr', label: 'Teachers & HR', description: 'Faculty directory, payroll, attendance & leaves' },
  { key: 'library', label: 'Library', description: 'Book catalog, issue/return & overdue fines' },
  { key: 'transport', label: 'Transport', description: 'Routes, buses, drivers & student transport passes' },
  { key: 'communication', label: 'Communication', description: 'Circulars, announcements, PTM & messaging' },
  { key: 'settings', label: 'Settings & Roles', description: 'School profile, RBAC matrix, security & audit logs' },
] as const;

export const MATRIX_ACTIONS: RbacAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'export'];

export const MATRIX_ROLES = [
  { code: 'SCHOOL_ADMIN', label: 'Admin', description: 'Full institutional CRUD, faculty allocations & RBAC management' },
  { code: 'PRINCIPAL', label: 'Principal (View Only)', description: 'School-wide read-only oversight across all operational modules' },
  { code: 'ACCOUNTANT', label: 'Accountant', description: 'Student accounts, fee collection, receipts & financial reports only' },
  { code: 'TEACHER', label: 'Faculty', description: 'Strictly assigned classes, students, subjects, attendance & marks' },
  { code: 'CLASS_TEACHER', label: 'Class Advisor (Faculty)', description: 'Faculty scope plus class advisor section oversight' },
  { code: 'LIBRARIAN', label: 'Librarian', description: 'Library catalog & circulation' },
] as const;

export const ALL_SYSTEM_ROLES = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', description: 'Unrestricted platform & institutional administration' },
  { code: 'SCHOOL_ADMIN', name: 'Admin', description: 'Complete school ERP administration, faculty allocations & settings' },
  { code: 'PRINCIPAL', name: 'Principal', description: 'Complete school-wide view-only access (zero write permissions)' },
  { code: 'VICE_PRINCIPAL', name: 'Vice Principal', description: 'Academic supervision and oversight' },
  { code: 'ACCOUNTANT', name: 'Accountant', description: 'Student accounts, Finance & Fees, Fees 2.0, Receipts & Fee Reports only' },
  { code: 'TEACHER', name: 'Faculty', description: 'Assigned classes, students, subjects, attendance, marks & assignments only' },
  { code: 'CLASS_TEACHER', name: 'Class Advisor', description: 'Faculty workspace for allocated classroom & subjects' },
  { code: 'LIBRARIAN', name: 'Librarian', description: 'Library catalog & circulation' },
  { code: 'TRANSPORT_MANAGER', name: 'Transport Manager', description: 'Fleet routes, vehicles & transport passes' },
  { code: 'HR_MANAGER', name: 'HR Manager', description: 'Staff directory, payroll & leave workflows' },
  { code: 'COUNSELLOR', name: 'Counsellor', description: 'Student wellbeing & guidance' },
  { code: 'NURSE', name: 'School Nurse', description: 'Health clinic records' },
  { code: 'RECEPTIONIST', name: 'Receptionist', description: 'Front desk & inquiries' },
  { code: 'TRANSPORT_STAFF', name: 'Transport Staff', description: 'Assigned bus routes' },
  { code: 'PARENT', name: 'Parent', description: 'Parent portal for child attendance, report cards & fees' },
  { code: 'STUDENT', name: 'Student', description: 'Student portal for timetable, homework & results' },
] as const;

// -------------------------------------------------------------
// ROLE-SPECIFIC SIDEBAR NAVIGATION DEFINITIONS
// -------------------------------------------------------------

/**
 * Principal Sidebar — strictly the 12 viewable school modules (read-only mode).
 */
export const PRINCIPAL_NAVIGATION: RbacNavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', label: 'Dashboard', href: '/dashboard', iconName: 'LayoutGrid', requiredPermission: 'dashboard.view', description: 'School-wide read-only statistics', section: 'CORE', sortOrder: 10 },
  { id: 'students', labelKey: 'nav.students', label: 'Students', href: '/dashboard/students', iconName: 'Users', requiredPermission: 'students.view', description: 'Read-only student directory & profiles', subRoutes: ['/dashboard/students'], section: 'CORE', sortOrder: 20 },
  { id: 'academics', labelKey: 'nav.academics_mod', label: 'Academic Overview', href: '/dashboard/academics', iconName: 'BookOpen', requiredPermission: 'academics.view', description: 'Read-only classes, sections, subjects & faculty', subRoutes: ['/dashboard/academics'], section: 'ACADEMICS', sortOrder: 30 },
  { id: 'attendance', labelKey: 'nav.attendance', label: 'Attendance Reports', href: '/dashboard/attendance?tab=analytics', iconName: 'CalendarCheck', requiredPermission: 'attendance.view', description: 'Read-only school attendance reports', subRoutes: ['/dashboard/attendance'], section: 'ACADEMICS', sortOrder: 40 },
  { id: 'exams', labelKey: 'nav.exams', label: 'Examination Results', href: '/dashboard/exams?tab=results', iconName: 'ClipboardList', requiredPermission: 'exams.view', description: 'Read-only examination results', subRoutes: ['/dashboard/exams'], section: 'ACADEMICS', sortOrder: 50 },
  { id: 'report-cards', labelKey: 'nav.reportCards', label: 'Report Cards', href: '/dashboard/report-cards', iconName: 'Award', requiredPermission: 'exams.view', description: 'Read-only student report cards', subRoutes: ['/dashboard/report-cards'], section: 'ACADEMICS', sortOrder: 60 },
  { id: 'timetable', labelKey: 'nav.timetable', label: 'Timetable', href: '/dashboard/timetable', iconName: 'CalendarDays', requiredPermission: 'timetable.view', description: 'Read-only class & faculty timetable', subRoutes: ['/dashboard/timetable'], section: 'ACADEMICS', sortOrder: 70 },
  { id: 'fees', labelKey: 'nav.fees', label: 'Finance Reports', href: '/dashboard/fees', iconName: 'Wallet', requiredPermission: 'fees.view', description: 'Read-only fee collection & dues summary', subRoutes: ['/dashboard/fees', '/dashboard/fees-v2'], section: 'OPERATIONS', sortOrder: 80 },
  { id: 'inventory', labelKey: 'nav.inventory', label: 'Inventory Reports', href: '/dashboard/inventory', iconName: 'Package', requiredPermission: 'inventory.view', description: 'Read-only campus asset & stock summary', subRoutes: ['/dashboard/inventory'], section: 'OPERATIONS', sortOrder: 90 },
  { id: 'communication', labelKey: 'nav.communication', label: 'Communication', href: '/dashboard/communication', iconName: 'MessageSquare', requiredPermission: 'communication.view', description: 'Read-only notices & communication logs', subRoutes: ['/dashboard/communication'], section: 'CAMPUS', sortOrder: 100 },
  { id: 'documents', labelKey: 'nav.documents', label: 'Documents', href: '/dashboard/documents', iconName: 'FileText', requiredPermission: 'documents.view', description: 'Read-only institutional documents', subRoutes: ['/dashboard/documents'], section: 'PLATFORM', sortOrder: 110 },
  { id: 'reports', labelKey: 'nav.reports', label: 'Reports & Analytics', href: '/dashboard/reports', iconName: 'BarChart3', requiredPermission: 'reports.view', description: 'School-wide analytics and alerts', subRoutes: ['/dashboard/reports'], section: 'PLATFORM', sortOrder: 120 },
];

/**
 * Accountant Sidebar — exclusively Student Accounts (Fee Ledger) & Finance modules.
 * ZERO access to Student Information System (SIS) / Student Directory / Admin modules.
 */
export const ACCOUNTANT_NAVIGATION: RbacNavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', label: 'Dashboard', href: '/dashboard', iconName: 'LayoutGrid', requiredPermission: 'dashboard.view', description: 'Financial & fee collection overview', section: 'CORE', sortOrder: 10 },
  { id: 'student-accounts', labelKey: 'nav.studentAccounts', label: 'Student Accounts', href: '/dashboard/student-accounts', iconName: 'Users', requiredPermission: 'student_accounts.view', description: 'Fee-only student accounts, balances, concessions & receipts', subRoutes: ['/dashboard/student-accounts'], section: 'CORE', sortOrder: 20 },
  { id: 'fees', labelKey: 'nav.fees', label: 'Finance & Fees', href: '/dashboard/fees', iconName: 'Wallet', requiredPermission: 'fees.view', description: 'Fee structures, collection & balances', subRoutes: ['/dashboard/fees'], section: 'OPERATIONS', sortOrder: 30 },
  { id: 'fees-v2', labelKey: 'nav.feesV2', label: 'Fees 2.0', href: '/dashboard/fees-v2', iconName: 'CreditCard', requiredPermission: 'fees.view', description: 'UPI/QR, mandates, cheques & day-book', subRoutes: ['/dashboard/fees-v2'], section: 'OPERATIONS', sortOrder: 40 },
  { id: 'payment-history', labelKey: 'nav.paymentHistory', label: 'Payment History', href: '/dashboard/fees?tab=receipts', iconName: 'FileText', requiredPermission: 'fees.view', description: 'Student payment transactions ledger', section: 'OPERATIONS', sortOrder: 50 },
  { id: 'receipts', labelKey: 'nav.receipts', label: 'Receipts', href: '/dashboard/fees-v2?tab=daybook', iconName: 'CheckSquare', requiredPermission: 'fees.view', description: 'Printable fee receipts & day-book', section: 'OPERATIONS', sortOrder: 60 },
  { id: 'fee-reports', labelKey: 'nav.feeReports', label: 'Fee Reports', href: '/dashboard/fees?tab=analytics', iconName: 'BarChart3', requiredPermission: 'fees.view', description: 'Daily, monthly & academic-year fee reports', section: 'OPERATIONS', sortOrder: 70 },
];

/**
 * Faculty Sidebar — strictly assigned classrooms, students & subjects only.
 */
export const FACULTY_NAVIGATION: RbacNavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', label: 'Dashboard', href: '/dashboard', iconName: 'LayoutGrid', requiredPermission: 'dashboard.view', description: 'Assigned classroom schedule & overview', section: 'CORE', sortOrder: 10 },
  { id: 'my-classes', labelKey: 'nav.myClasses', label: 'My Classes', href: '/dashboard/my-classes', iconName: 'GraduationCap', requiredPermission: 'my_classes.view', description: 'Assigned classes, sections & timetable', subRoutes: ['/dashboard/my-classes', '/dashboard/my-timetable'], section: 'CORE', sortOrder: 20 },
  { id: 'my-students', labelKey: 'nav.myStudents', label: 'My Students', href: '/dashboard/students', iconName: 'Users', requiredPermission: 'my_classes.view', description: 'Students enrolled in your assigned sections only', subRoutes: ['/dashboard/students'], section: 'CORE', sortOrder: 30 },
  { id: 'attendance', labelKey: 'nav.attendance', label: 'Attendance', href: '/dashboard/attendance', iconName: 'CalendarCheck', requiredPermission: 'attendance.view', description: 'Mark attendance for assigned classes only', subRoutes: ['/dashboard/attendance'], section: 'TEACHING', sortOrder: 40 },
  { id: 'exams', labelKey: 'nav.exams', label: 'Examinations & Marks', href: '/dashboard/exams', iconName: 'ClipboardList', requiredPermission: 'exams.view', description: 'Enter marks for assigned subjects & classes', subRoutes: ['/dashboard/exams'], section: 'TEACHING', sortOrder: 50 },
  { id: 'assignments', labelKey: 'nav.assignments', label: 'Assignments', href: '/dashboard/homework', iconName: 'FileCheck2', requiredPermission: 'assignments.view', description: 'Create & review assignments for assigned classes', subRoutes: ['/dashboard/homework'], section: 'TEACHING', sortOrder: 60 },
  { id: 'study-materials', labelKey: 'nav.studyMaterials', label: 'Study Materials', href: '/dashboard/study-materials', iconName: 'FolderOpen', requiredPermission: 'study_materials.view', description: 'Upload notes & resources for assigned subjects', subRoutes: ['/dashboard/study-materials'], section: 'TEACHING', sortOrder: 70 },
  { id: 'assessments', labelKey: 'nav.assessments', label: 'Assessments', href: '/dashboard/lms', iconName: 'MonitorPlay', requiredPermission: 'lms.view', description: 'Quizzes & assessments for assigned students', subRoutes: ['/dashboard/lms'], section: 'TEACHING', sortOrder: 80 },
  { id: 'class-reports', labelKey: 'nav.classReports', label: 'Class Reports', href: '/dashboard/report-cards', iconName: 'BarChart3', requiredPermission: 'exams.view', description: 'Classroom performance & report cards for assigned sections', subRoutes: ['/dashboard/report-cards', '/dashboard/my-subjects'], section: 'TEACHING', sortOrder: 90 },
];

/**
 * Dedicated Parent / Guardian Portal Navigation — ZERO Admin or Staff ERP modules.
 * Every module is permission-gated and scoped exclusively to the authenticated parent's linked children.
 */
export const PARENT_NAVIGATION: RbacNavItem[] = [
  // CORE
  { id: 'parent-dashboard', labelKey: 'nav.parentDashboard', label: 'Parent Dashboard', href: '/dashboard/parent', iconName: 'LayoutGrid', requiredPermission: 'parent.dashboard.view', description: 'Child overview, attendance, fees & updates', subRoutes: ['/dashboard/parent'], section: 'CORE', sortOrder: 10 },

  // MY CHILDREN
  { id: 'parent-children', labelKey: 'nav.myChildren', label: 'My Children', href: '/dashboard/parent?view=children', iconName: 'Users', requiredPermission: 'parent.children.view', description: 'Linked children profiles and active enrollments', section: 'MY CHILDREN', sortOrder: 20 },
  { id: 'parent-attendance', labelKey: 'nav.dailyAttendance', label: 'Daily Attendance', href: '/dashboard/parent?view=attendance', iconName: 'CalendarCheck', requiredPermission: 'parent.attendance.view', description: 'Daily attendance register and leave applications', section: 'MY CHILDREN', sortOrder: 25 },
  { id: 'parent-timetable', labelKey: 'nav.childTimetable', label: 'Timetable', href: '/dashboard/parent?view=timetable', iconName: 'CalendarDays', requiredPermission: 'parent.timetable.view', description: 'Weekly class period schedule', section: 'MY CHILDREN', sortOrder: 30 },
  { id: 'parent-homework', labelKey: 'nav.childHomework', label: 'Homework & Assignments', href: '/dashboard/parent?view=homework', iconName: 'BookOpen', requiredPermission: 'parent.homework.view', description: 'Assigned homework and submission status', section: 'MY CHILDREN', sortOrder: 35 },
  { id: 'parent-activities', labelKey: 'nav.classActivities', label: 'Class Activities', href: '/dashboard/parent?view=activities', iconName: 'FolderOpen', requiredPermission: 'parent.activities.view', description: 'Classroom updates, syllabus & achievements', section: 'MY CHILDREN', sortOrder: 40 },

  // ACADEMICS
  { id: 'parent-exams', labelKey: 'nav.examSchedule', label: 'Examination Schedule', href: '/dashboard/parent?view=examinations', iconName: 'ClipboardList', requiredPermission: 'parent.exams.view', description: 'Upcoming exam timetable & datesheets', section: 'ACADEMICS', sortOrder: 50 },
  { id: 'parent-results', labelKey: 'nav.examResults', label: 'Exam Results', href: '/dashboard/parent?view=results', iconName: 'Award', requiredPermission: 'parent.results.view', description: 'Published subject marks & grades', section: 'ACADEMICS', sortOrder: 55 },
  { id: 'parent-report-cards', labelKey: 'nav.parentReportCards', label: 'Report Cards', href: '/dashboard/parent?view=report-cards', iconName: 'FileCheck2', requiredPermission: 'parent.report_cards.view', description: 'Official published report cards (PDF download)', section: 'ACADEMICS', sortOrder: 60 },
  { id: 'parent-progress', labelKey: 'nav.academicProgress', label: 'Academic Progress', href: '/dashboard/parent?view=progress', iconName: 'BarChart3', requiredPermission: 'parent.progress.view', description: 'Term-wise performance trends', section: 'ACADEMICS', sortOrder: 65 },

  // FINANCE
  { id: 'parent-fees', labelKey: 'nav.feeDetails', label: 'Fee Details', href: '/dashboard/parent?view=fees', iconName: 'Wallet', requiredPermission: 'parent.fees.view', description: 'Child fee invoices, due dates & balances', section: 'FINANCE', sortOrder: 70 },
  { id: 'parent-fee-pay', labelKey: 'nav.feePayment', label: 'Fee Payment', href: '/dashboard/parent?view=pay', iconName: 'CreditCard', requiredPermission: 'parent.fees.pay', description: 'Pay child fee dues online securely', section: 'FINANCE', sortOrder: 75 },
  { id: 'parent-payment-history', labelKey: 'nav.parentPaymentHistory', label: 'Payment History', href: '/dashboard/parent?view=payment-history', iconName: 'FileText', requiredPermission: 'parent.fees.view', description: 'Complete fee payment transactions', section: 'FINANCE', sortOrder: 80 },
  { id: 'parent-receipts', labelKey: 'nav.downloadReceipts', label: 'Download Fee Receipts', href: '/dashboard/parent?view=receipts', iconName: 'CheckSquare', requiredPermission: 'parent.receipts.download', description: 'Official printable fee receipts', section: 'FINANCE', sortOrder: 85 },

  // CAMPUS
  { id: 'parent-announcements', labelKey: 'nav.schoolAnnouncements', label: 'School Announcements', href: '/dashboard/parent?view=announcements', iconName: 'BellRing', requiredPermission: 'parent.announcements.view', description: 'Latest institutional announcements', section: 'CAMPUS', sortOrder: 90 },
  { id: 'parent-circulars', labelKey: 'nav.circularsNotices', label: 'Circulars & Notices', href: '/dashboard/parent?view=circulars', iconName: 'FileText', requiredPermission: 'parent.announcements.view', description: 'Official school circulars & acknowledgements', section: 'CAMPUS', sortOrder: 95 },
  { id: 'parent-events', labelKey: 'nav.eventsHolidays', label: 'Events & Holidays', href: '/dashboard/parent?view=events', iconName: 'CalendarDays', requiredPermission: 'parent.events.view', description: 'School calendar, events & holidays', section: 'CAMPUS', sortOrder: 100 },
  { id: 'parent-communication', labelKey: 'nav.schoolCommunication', label: 'Communication with School', href: '/dashboard/parent?view=communication', iconName: 'MessageSquare', requiredPermission: 'parent.communication.manage', description: 'Leave applications & parent-school communication', section: 'CAMPUS', sortOrder: 105 },
  { id: 'parent-grievances', labelKey: 'nav.grievancesRequests', label: 'Grievances & Requests', href: '/dashboard/parent?view=grievances', iconName: 'MessagesSquare', requiredPermission: 'parent.grievances.manage', description: 'Submit and track parent grievances & requests', section: 'CAMPUS', sortOrder: 110 },

  // TRANSPORT
  { id: 'parent-transport', labelKey: 'nav.schoolTransport', label: 'School Transport', href: '/dashboard/parent?view=transport', iconName: 'Bus', requiredPermission: 'parent.transport.view', description: 'Assigned school transport status', section: 'TRANSPORT', sortOrder: 120 },
  { id: 'parent-bus-tracking', labelKey: 'nav.busTracking', label: 'Bus Tracking', href: '/dashboard/parent?view=bus-tracking', iconName: 'ShieldCheck', requiredPermission: 'parent.transport.gps', description: 'Live GPS bus location (when GPS enabled)', section: 'TRANSPORT', sortOrder: 125 },
  { id: 'parent-route-details', labelKey: 'nav.assignedRoute', label: 'Assigned Route & Bus Details', href: '/dashboard/parent?view=route-details', iconName: 'Bus', requiredPermission: 'parent.transport.view', description: 'Pickup stop, route timings & driver info', section: 'TRANSPORT', sortOrder: 130 },

  // ACCOUNT
  { id: 'parent-profile', labelKey: 'nav.myProfile', label: 'My Profile', href: '/dashboard/parent?view=profile', iconName: 'UserCheck', requiredPermission: 'parent.profile.manage', description: 'Guardian contact & account details', section: 'ACCOUNT', sortOrder: 140 },
  { id: 'parent-notif-prefs', labelKey: 'nav.notificationPreferences', label: 'Notification Preferences', href: '/dashboard/parent?view=notifications', iconName: 'BellRing', requiredPermission: 'parent.profile.manage', description: 'Email, SMS & WhatsApp alert preferences', section: 'ACCOUNT', sortOrder: 145 },
  { id: 'parent-change-password', labelKey: 'nav.changePassword', label: 'Change Password', href: '/dashboard/parent?view=password', iconName: 'Lock', requiredPermission: 'parent.profile.manage', description: 'Update your account password securely', section: 'ACCOUNT', sortOrder: 150 },
];

/**
 * Full Admin / Institutional Navigation Catalog.
 */
export const CENTRAL_NAVIGATION: RbacNavItem[] = [
  // CORE
  { id: 'dashboard', labelKey: 'nav.dashboard', label: 'Dashboard', href: '/dashboard', iconName: 'LayoutGrid', requiredPermission: 'dashboard.view', description: 'Overview dashboard and daily schedule', subRoutes: ['/dashboard/command-centre'], section: 'CORE', sortOrder: 10 },
  { id: 'students', labelKey: 'nav.students', label: 'Students', href: '/dashboard/students', iconName: 'Users', requiredPermission: 'students.view', description: 'Student directory, profiles, enrollment & certificates', subRoutes: ['/dashboard/students', '/dashboard/admissions', '/dashboard/certificates', '/dashboard/id-cards', '/dashboard/lifecycle', '/dashboard/portfolio'], section: 'CORE', sortOrder: 20 },
  { id: 'admissions-v2', labelKey: 'nav.admissionsV2', label: 'Admissions 2.0', href: '/dashboard/admissions-v2', iconName: 'UserPlus', requiredPermission: 'admissions.view', description: 'Online applications, merit list, RTE 25% quota & conversion', subRoutes: ['/dashboard/admissions-v2'], section: 'CORE', sortOrder: 30 },
  { id: 'attendance', labelKey: 'nav.attendance', label: 'Attendance', href: '/dashboard/attendance', iconName: 'CalendarCheck', requiredPermission: 'attendance.view', description: 'Classroom roll call register and attendance tracking', subRoutes: ['/dashboard/attendance'], section: 'CORE', sortOrder: 40 },
  { id: 'hr', labelKey: 'nav.hr', label: 'Teachers & HR', href: '/dashboard/hr', iconName: 'UsersRound', requiredPermission: 'hr.view', description: 'Faculty directory, designations, attendance & leave', subRoutes: ['/dashboard/hr'], section: 'CORE', sortOrder: 50 },

  // ACADEMICS
  { id: 'academics', labelKey: 'nav.academics_mod', label: 'Academics', href: '/dashboard/academics', iconName: 'BookOpen', requiredPermission: 'academics.view', description: 'Classes, sections, subjects, classrooms & faculty allocation', subRoutes: ['/dashboard/academics', '/dashboard/ai-learning', '/dashboard/academic-intelligence'], section: 'ACADEMICS', sortOrder: 60 },
  { id: 'timetable', labelKey: 'nav.timetable', label: 'Timetable', href: '/dashboard/timetable', iconName: 'CalendarDays', requiredPermission: 'timetable.view', description: 'Master class timetable matrix, faculty view, substitutions & workload', subRoutes: ['/dashboard/timetable'], section: 'ACADEMICS', sortOrder: 70 },
  { id: 'exams', labelKey: 'nav.exams', label: 'Examinations & Marks', href: '/dashboard/exams', iconName: 'ClipboardList', requiredPermission: 'exams.view', description: 'Assessment schedule, subject-wise marks entry & gradebook', subRoutes: ['/dashboard/exams', '/dashboard/question-bank'], section: 'ACADEMICS', sortOrder: 80 },
  { id: 'report-cards', labelKey: 'nav.reportCards', label: 'Report Cards', href: '/dashboard/report-cards', iconName: 'Award', requiredPermission: 'exams.view', description: 'Report card generation, approval, publishing & analytics', subRoutes: ['/dashboard/report-cards'], section: 'ACADEMICS', sortOrder: 85 },
  { id: 'lms', labelKey: 'nav.lms', label: 'LMS & Live Classes', href: '/dashboard/lms', iconName: 'MonitorPlay', requiredPermission: 'lms.view', description: 'Online courses, CBT exams & live virtual classes', subRoutes: ['/dashboard/lms'], section: 'ACADEMICS', sortOrder: 95 },

  // OPERATIONS
  { id: 'student-accounts', labelKey: 'nav.studentAccounts', label: 'Student Accounts', href: '/dashboard/student-accounts', iconName: 'Wallet', requiredPermission: 'student_accounts.view', description: 'Student fee accounts, balances, concessions & receipts', subRoutes: ['/dashboard/student-accounts'], section: 'OPERATIONS', sortOrder: 98 },
  { id: 'fees', labelKey: 'nav.fees', label: 'Finance & Fees', href: '/dashboard/fees', iconName: 'Wallet', requiredPermission: 'fees.view', description: 'Fee collection, receipts, dues ledger & accounting', subRoutes: ['/dashboard/fees', '/dashboard/finance'], section: 'OPERATIONS', sortOrder: 100 },
  { id: 'fees-v2', labelKey: 'nav.feesV2', label: 'Fees 2.0', href: '/dashboard/fees-v2', iconName: 'CreditCard', requiredPermission: 'fees.view', description: 'UPI/QR gateway, AutoPay mandates, cheques & day-book', subRoutes: ['/dashboard/fees-v2'], section: 'OPERATIONS', sortOrder: 110 },
  { id: 'transport', labelKey: 'nav.transport', label: 'Transport', href: '/dashboard/transport', iconName: 'Bus', requiredPermission: 'transport.view', description: 'Bus routes, stops, vehicle tracking & passes', subRoutes: ['/dashboard/transport'], section: 'OPERATIONS', sortOrder: 120 },
  { id: 'library', labelKey: 'nav.library', label: 'Library', href: '/dashboard/library', iconName: 'Library', requiredPermission: 'library.view', description: 'Book catalog, issue/returns & fine records', subRoutes: ['/dashboard/library'], section: 'OPERATIONS', sortOrder: 130 },
  { id: 'inventory', labelKey: 'nav.inventory', label: 'Inventory', href: '/dashboard/inventory', iconName: 'Package', requiredPermission: 'inventory.view', description: 'Supplies, purchase requisitions & campus assets', subRoutes: ['/dashboard/inventory'], section: 'OPERATIONS', sortOrder: 140 },

  // CAMPUS
  { id: 'hostel', labelKey: 'nav.hostel', label: 'Hostel', href: '/dashboard/hostel', iconName: 'Building2', requiredPermission: 'hostel.view', description: 'Residential wings, dorm rooms & bed allocation', subRoutes: ['/dashboard/hostel'], section: 'CAMPUS', sortOrder: 150 },
  { id: 'safety', labelKey: 'nav.safety', label: 'Campus Safety', href: '/dashboard/campus-safety', iconName: 'ShieldCheck', requiredPermission: 'safety.view', description: 'Gate security, visitor passes & clinic logs', subRoutes: ['/dashboard/campus-safety', '/dashboard/health'], section: 'CAMPUS', sortOrder: 160 },
  { id: 'discipline', labelKey: 'nav.discipline', label: 'Discipline', href: '/dashboard/discipline', iconName: 'AlertTriangle', requiredPermission: 'discipline.view', description: 'Student conduct incidents & counselling', subRoutes: ['/dashboard/discipline'], section: 'CAMPUS', sortOrder: 170 },
  { id: 'alumni', labelKey: 'nav.alumni', label: 'Alumni', href: '/dashboard/alumni', iconName: 'GraduationCap', requiredPermission: 'alumni.view', description: 'Graduated student records & Alumni Directory', subRoutes: ['/dashboard/alumni'], section: 'CAMPUS', sortOrder: 180 },
  { id: 'communication', labelKey: 'nav.communication', label: 'Communication', href: '/dashboard/communication', iconName: 'MessageSquare', requiredPermission: 'communication.view', description: 'Circulars, parent notices, PTM & events', subRoutes: ['/dashboard/communication', '/dashboard/ptm', '/dashboard/events', '/dashboard/parent-portal'], section: 'CAMPUS', sortOrder: 190 },
  { id: 'parent-portal-v2', labelKey: 'nav.parentPortalV2', label: 'Parent Portal 2.0', href: '/dashboard/parent-portal-v2', iconName: 'UserCheck', requiredPermission: 'parent_portal.view', description: 'Multi-child switcher, fees, report cards & circulars', subRoutes: ['/dashboard/parent-portal-v2'], section: 'CAMPUS', sortOrder: 195 },
  { id: 'grievances', labelKey: 'nav.grievances', label: 'Grievances & Chat', href: '/dashboard/grievances', iconName: 'MessagesSquare', requiredPermission: 'grievances.view', description: 'Moderated parent-teacher chat & grievances', subRoutes: ['/dashboard/grievances'], section: 'CAMPUS', sortOrder: 200 },

  // PLATFORM
  { id: 'approvals', labelKey: 'nav.approvals', label: 'Approvals', href: '/dashboard/approvals', iconName: 'CheckSquare', requiredPermission: 'approvals.view', description: 'Multi-step approval workflows & inbox', subRoutes: ['/dashboard/approvals'], section: 'PLATFORM', sortOrder: 210 },
  { id: 'notifications', labelKey: 'nav.notifications', label: 'Notifications', href: '/dashboard/notifications', iconName: 'BellRing', requiredPermission: 'notifications.view', description: 'Bilingual templates, channels & delivery logs', subRoutes: ['/dashboard/notifications'], section: 'PLATFORM', sortOrder: 220 },
  { id: 'documents', labelKey: 'nav.documents', label: 'Documents', href: '/dashboard/documents', iconName: 'FileText', requiredPermission: 'documents.view', description: 'Board-wise letterheads, certificates & receipts', subRoutes: ['/dashboard/documents'], section: 'PLATFORM', sortOrder: 230 },
  { id: 'imports', labelKey: 'nav.imports', label: 'Import Wizard', href: '/dashboard/imports', iconName: 'Upload', requiredPermission: 'imports.view', description: 'CSV bulk import with validation & preview', subRoutes: ['/dashboard/imports'], section: 'PLATFORM', sortOrder: 240 },
  { id: 'reports', labelKey: 'nav.reports', label: 'Reports & Alerts', href: '/dashboard/reports', iconName: 'BarChart3', requiredPermission: 'reports.view', description: 'Custom report builder & management alerts', subRoutes: ['/dashboard/reports'], section: 'PLATFORM', sortOrder: 250 },

  // ADMINISTRATION
  { id: 'roles', labelKey: 'nav.roles', label: 'Roles & Permissions', href: '/dashboard/roles', iconName: 'KeyRound', requiredPermission: 'roles.view', description: 'Enterprise RBAC matrix, faculty allocations & audit trail', subRoutes: ['/dashboard/roles'], section: 'ADMINISTRATION', sortOrder: 260 },
  { id: 'security', labelKey: 'nav.security', label: 'Security & DPDP', href: '/dashboard/security', iconName: 'Lock', requiredPermission: 'security.view', description: 'DPDP consents, PII masking, 2FA & sessions', subRoutes: ['/dashboard/security'], section: 'ADMINISTRATION', sortOrder: 270 },
  { id: 'settings', labelKey: 'nav.settings', label: 'Settings', href: '/dashboard/settings', iconName: 'Settings', requiredPermission: 'settings.view', description: 'School profile, academic years, grading & audit logs', subRoutes: ['/dashboard/settings', '/dashboard/audit-logs', '/dashboard/onboarding', '/dashboard/platform-admin', '/dashboard/multi-campus'], section: 'ADMINISTRATION', sortOrder: 280 },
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
