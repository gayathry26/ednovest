export interface RoutePermissionRule {
  prefix: string;
  required: string | string[];
  mode?: 'any' | 'all';
  title: string;
  message: string;
}

/**
 * Longest-prefix-first route protection rules enforced on direct URL navigation.
 * Fail-closed: any user lacking the required permission sees <AccessDenied />.
 */
export const DASHBOARD_ROUTE_RULES: RoutePermissionRule[] = [
  {
    prefix: '/dashboard/roles',
    required: 'roles.view',
    title: 'Role & Permission Management Restricted',
    message: 'Only School Administrators and Super Administrators can view or modify RBAC policies.',
  },
  {
    prefix: '/dashboard/security',
    required: 'security.view',
    title: 'Security & DPDP Restricted',
    message: 'Security policies, session controls, and DPDP compliance tools require Security permission.',
  },
  {
    prefix: '/dashboard/settings',
    required: 'settings.view',
    title: 'System Settings Restricted',
    message: 'School profile, academic configuration, and system settings are restricted to School Administrators.',
  },
  {
    prefix: '/dashboard/audit-logs',
    required: 'audit_logs.view',
    title: 'Audit Logs Restricted',
    message: 'System audit trails require Audit Log viewing permission.',
  },
  {
    prefix: '/dashboard/platform-admin',
    required: 'settings.edit',
    title: 'Platform Administration Restricted',
    message: 'Platform-level controls are restricted to Super Administrators.',
  },
  {
    prefix: '/dashboard/academics',
    required: 'academics.view',
    title: 'Academic Configuration Restricted',
    message: 'Class, section, subject, and faculty master configuration is restricted to Academic Administrators. Teachers can manage their classes from My Classes and My Subjects.',
  },
  {
    prefix: '/dashboard/timetable',
    required: 'timetable.view',
    title: 'Master Timetable Management Restricted',
    message: 'Master class timetable setup and faculty schedules are restricted to Administrators and Principals. Teachers can view their personal schedule in My Timetable.',
  },
  {
    prefix: '/dashboard/my-timetable',
    required: ['my_timetable.view', 'timetable.view'],
    title: 'Personal Timetable Restricted',
    message: 'Your role does not have access to the personal teaching timetable.',
  },
  {
    prefix: '/dashboard/my-classes',
    required: ['my_classes.view', 'academics.view'],
    title: 'My Classes Restricted',
    message: 'Assigned classes view is restricted to teaching faculty and administrators.',
  },
  {
    prefix: '/dashboard/my-subjects',
    required: ['my_subjects.view', 'academics.view'],
    title: 'My Subjects Restricted',
    message: 'Assigned subjects view is restricted to teaching faculty and administrators.',
  },
  {
    prefix: '/dashboard/parent',
    required: ['parent.dashboard.view', 'parent_portal.view'],
    title: 'Parent Portal Restricted',
    message: 'The Parent Portal is accessible exclusively to authenticated Parents and Guardians.',
  },
  {
    prefix: '/dashboard/student-accounts',
    required: ['student_accounts.view', 'fees.view'],
    title: 'Student Accounts Restricted',
    message: 'Student fee accounts and financial ledgers are restricted to School Administrators and Accountants.',
  },
  {
    prefix: '/dashboard/students',
    required: ['students.view', 'my_classes.view'],
    title: 'Student Information System Restricted',
    message: 'The Student Information System (SIS) and Student Directory are restricted. Accountants should use Student Accounts for fee and billing inquiries.',
  },
  {
    prefix: '/dashboard/admissions',
    required: 'admissions.view',
    title: 'Admissions Restricted',
    message: 'Admissions pipelines and inquiries require Admissions permission.',
  },
  {
    prefix: '/dashboard/hr',
    required: 'hr.view',
    title: 'Teachers & HR Restricted',
    message: 'Staff records, payroll, and HR workflows are restricted to HR and School Administration.',
  },
  {
    prefix: '/dashboard/fees',
    required: 'fees.view',
    title: 'Finance & Fees Restricted',
    message: 'Fee structures, billing, and financial receipts require Finance & Fees permission.',
  },
  {
    prefix: '/dashboard/finance',
    required: 'fees.view',
    title: 'Finance & Ledger Restricted',
    message: 'Financial ledger and expense controls require Finance permission.',
  },
  {
    prefix: '/dashboard/library',
    required: 'library.view',
    title: 'Library Management Restricted',
    message: 'Book catalog and circulation controls require Library permission.',
  },
  {
    prefix: '/dashboard/transport',
    required: 'transport.view',
    title: 'Transport Management Restricted',
    message: 'Fleet routes and transport passes require Transport permission.',
  },
  {
    prefix: '/dashboard/inventory',
    required: 'inventory.view',
    title: 'Inventory Restricted',
    message: 'Campus supplies and asset records require Inventory permission.',
  },
  {
    prefix: '/dashboard/hostel',
    required: 'hostel.view',
    title: 'Hostel Management Restricted',
    message: 'Residential wings and dorm allocations require Hostel permission.',
  },
  {
    prefix: '/dashboard/campus-safety',
    required: 'safety.view',
    title: 'Campus Safety Restricted',
    message: 'Gate logs and safety records require Campus Safety permission.',
  },
  {
    prefix: '/dashboard/discipline',
    required: 'discipline.view',
    title: 'Discipline Records Restricted',
    message: 'Student conduct logs require Discipline permission.',
  },
  {
    prefix: '/dashboard/alumni',
    required: 'alumni.view',
    title: 'Alumni Directory Restricted',
    message: 'Graduated student records require Alumni permission.',
  },
  {
    prefix: '/dashboard/approvals',
    required: 'approvals.view',
    title: 'Approvals Inbox Restricted',
    message: 'Approval workflows require Approvals permission.',
  },
  {
    prefix: '/dashboard/notifications',
    required: 'notifications.view',
    title: 'Notifications Engine Restricted',
    message: 'Notification templates and logs require Notifications permission.',
  },
  {
    prefix: '/dashboard/documents',
    required: 'documents.view',
    title: 'Document Templates Restricted',
    message: 'Official templates and certificates require Documents permission.',
  },
  {
    prefix: '/dashboard/imports',
    required: 'imports.view',
    title: 'Import Wizard Restricted',
    message: 'Bulk CSV imports require Import Wizard permission.',
  },
  {
    prefix: '/dashboard/reports',
    required: 'reports.view',
    title: 'Reports & Alerts Restricted',
    message: 'Institutional analytics reports require Reports permission.',
  },
  {
    prefix: '/dashboard/report-cards',
    required: 'exams.view',
    title: 'Report Cards Restricted',
    message: 'Report Card Management requires Examinations permission.',
  },
  {
    prefix: '/dashboard/exams',
    required: 'exams.view',
    title: 'Examinations & Marks Restricted',
    message: 'Examinations and marks entry require Examinations permission.',
  },
  {
    prefix: '/dashboard/attendance',
    required: 'attendance.view',
    title: 'Attendance Restricted',
    message: 'Attendance registers require Attendance permission.',
  },
  {
    prefix: '/dashboard/homework',
    required: ['assignments.view', 'academics.view'],
    title: 'Assignments Restricted',
    message: 'Homework and assignments require Assignments permission.',
  },
  {
    prefix: '/dashboard/study-materials',
    required: ['study_materials.view', 'academics.view'],
    title: 'Study Materials Restricted',
    message: 'Study materials require Study Materials permission.',
  },
  {
    prefix: '/dashboard/lesson-plans',
    required: ['lesson_plans.view', 'academics.view'],
    title: 'Lesson Planning Restricted',
    message: 'Lesson plans require Lesson Planning permission.',
  },
  {
    prefix: '/dashboard/lms',
    required: ['lms.view', 'academics.view'],
    title: 'LMS & Live Classes Restricted',
    message: 'LMS courses and live classes require LMS permission.',
  },
  {
    prefix: '/dashboard/communication',
    required: 'communication.view',
    title: 'Communication Restricted',
    message: 'School communication requires Communication permission.',
  },
  {
    prefix: '/dashboard/grievances',
    required: 'grievances.view',
    title: 'Grievances & Chat Restricted',
    message: 'Moderated chat and grievances require Grievances permission.',
  },
];

export function matchRoutePermissionRule(pathname: string): RoutePermissionRule | null {
  if (!pathname || pathname === '/dashboard') return null;
  // Sort by longest prefix first so /dashboard/admissions-v2 matches /dashboard/admissions cleanly
  const sorted = [...DASHBOARD_ROUTE_RULES].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const rule of sorted) {
    if (
      pathname === rule.prefix ||
      pathname.startsWith(rule.prefix + '/') ||
      pathname.startsWith(rule.prefix + '-')
    ) {
      return rule;
    }
  }
  return null;
}
