import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule, AppModule } from '@/lib/permissions';
import { getInstitutionScope } from '@/lib/api/foundation';

interface ModuleSearchItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  url: string;
  module: AppModule;
  keywords: string[];
}

const ERP_MODULES: ModuleSearchItem[] = [
  {
    id: 'mod-attendance',
    title: 'Attendance Register & Biometric',
    subtitle: 'Daily & period roll call, RFID/biometric punches, CBSE 75% shortage report',
    category: 'ERP Modules',
    url: '/dashboard/attendance',
    module: 'ATTENDANCE',
    keywords: ['attendance', 'present', 'absent', 'roll call', 'biometric', 'rfid', 'shortage', 'period'],
  },
  {
    id: 'mod-homework',
    title: 'Homework & Assignments',
    subtitle: 'Class assignments, homework submissions, teacher grading',
    category: 'ERP Modules',
    url: '/dashboard/homework',
    module: 'ACADEMICS',
    keywords: ['homework', 'assignments', 'tasks', 'submissions', 'grading'],
  },
  {
    id: 'mod-student-accounts',
    title: 'Student Accounts & Fee Ledger',
    subtitle: 'Fee-only student accounts, pending dues, concessions & receipts',
    category: 'ERP Modules',
    url: '/dashboard/student-accounts',
    module: 'FEES_FINANCE',
    keywords: ['student accounts', 'fee accounts', 'dues', 'pending', 'balance', 'concession'],
  },
  {
    id: 'mod-fees',
    title: 'Fees 2.0 & Receipts',
    subtitle: 'UPI/QR fee collection, offline/online receipts, cheques, day-book & Tally CSV',
    category: 'ERP Modules',
    url: '/dashboard/fees-v2',
    module: 'FEES_FINANCE',
    keywords: ['fees', 'fee', 'payment', 'invoices', 'receipts', 'dues', 'tally', 'upi'],
  },
  {
    id: 'mod-finance',
    title: 'Finance & Fees Ledger',
    subtitle: 'Fee structures, payment counter, invoices, concessions & fee reports',
    category: 'ERP Modules',
    url: '/dashboard/fees',
    module: 'FEES_FINANCE',
    keywords: ['finance', 'accounting', 'ledger', 'fees', 'income', 'reports'],
  },
  {
    id: 'mod-students',
    title: 'Student Directory & Profiles',
    subtitle: 'Enrolled students, admission records, parent contacts, certificates',
    category: 'ERP Modules',
    url: '/dashboard/students',
    module: 'STUDENTS',
    keywords: ['students', 'student directory', 'admission', 'enrolled', 'roll number'],
  },
  {
    id: 'mod-exams',
    title: 'Examinations & Report Cards',
    subtitle: 'Exam terms, mark entry, grading & report cards',
    category: 'ERP Modules',
    url: '/dashboard/exams',
    module: 'EXAMINATIONS',
    keywords: ['exams', 'examination', 'marks', 'report cards', 'grading', 'terms'],
  },
  {
    id: 'mod-timetable',
    title: 'Timetable, Substitutions & Workload',
    subtitle: 'Weekly period matrix, daily substitution auto-finder & teacher workload',
    category: 'ERP Modules',
    url: '/dashboard/timetable',
    module: 'ACADEMICS',
    keywords: ['timetable', 'schedule', 'periods', 'substitute', 'substitution', 'workload'],
  },
  {
    id: 'mod-admissions',
    title: 'Admissions 2.0 & Online CRM',
    subtitle: 'Online applications, merit list, RTE 25% quota & 1-click conversion',
    category: 'ERP Modules',
    url: '/dashboard/admissions-v2',
    module: 'ADMISSIONS',
    keywords: ['admissions', 'enquiry', 'application', 'rte', 'merit', 'onboarding'],
  },
  {
    id: 'mod-transport',
    title: 'School Transport & Bus Routes',
    subtitle: 'Bus routes, stops, commuter rosters & driver contacts',
    category: 'ERP Modules',
    url: '/dashboard/transport',
    module: 'TRANSPORT',
    keywords: ['transport', 'bus', 'routes', 'driver', 'pickup', 'commute'],
  },
  {
    id: 'mod-library',
    title: 'Library & Book Circulation',
    subtitle: 'Book catalog, ISBN lookup, issuing, returns & fines',
    category: 'ERP Modules',
    url: '/dashboard/library',
    module: 'LIBRARY',
    keywords: ['library', 'books', 'isbn', 'catalog', 'borrow', 'return'],
  },
  {
    id: 'mod-question-bank',
    title: 'Question Bank & Mock Tests',
    subtitle: 'Chapter question repository, blueprint paper generator & mocks',
    category: 'ERP Modules',
    url: '/dashboard/question-bank',
    module: 'QUESTION_BANK',
    keywords: ['question bank', 'questions', 'mock tests', 'question papers'],
  },
  {
    id: 'mod-hr',
    title: 'Teachers & HR Management',
    subtitle: 'Faculty directory, payroll slips, leave requests & appraisals',
    category: 'ERP Modules',
    url: '/dashboard/hr',
    module: 'HR_MANAGEMENT',
    keywords: ['hr', 'teachers', 'staff', 'faculty', 'salary', 'payroll', 'leave'],
  },
  {
    id: 'mod-communication',
    title: 'Communication, Circulars & Grievances',
    subtitle: 'School announcements, circulars, PTM & moderated parent chat',
    category: 'ERP Modules',
    url: '/dashboard/communication',
    module: 'COMMUNICATION',
    keywords: ['communication', 'announcements', 'circulars', 'messages', 'notices', 'ptm'],
  },
  {
    id: 'mod-settings',
    title: 'Institution Settings, Users & Roles',
    subtitle: 'School profile, branches, academic years, user accounts, RBAC & sessions',
    category: 'ERP Modules',
    url: '/dashboard/settings',
    module: 'SETTINGS',
    keywords: ['settings', 'users', 'roles', 'permissions', 'academic year', 'branches', 'password', 'sessions', 'config'],
  },
  {
    id: 'mod-reports',
    title: 'Reports & Compliance Alerts',
    subtitle: 'Custom report builder, exports & rule-based management alerts',
    category: 'ERP Modules',
    url: '/dashboard/reports',
    module: 'REPORTS',
    keywords: ['reports', 'analytics', 'audit', 'exports', 'cbse report'],
  },
  {
    id: 'mod-security',
    title: 'Security & DPDP Privacy',
    subtitle: 'Consents, PII masking, data retention, 2FA & active sessions',
    category: 'ERP Modules',
    url: '/dashboard/security',
    module: 'SECURITY_PRIVACY',
    keywords: ['security', 'dpdp', 'privacy', 'consent', '2fa', 'sessions'],
  },
];

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q')?.trim() || '';

    if (!query || query.length < 2) {
      return NextResponse.json({ results: [] }, { headers: { 'X-API-Version': 'v1' } });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { schoolId, isSuperAdmin, schoolWhere } = getInstitutionScope(user);
    const userSchoolFilter = isSuperAdmin ? {} : { user: { schoolId } };

    const lowerQuery = query.toLowerCase();
    const results: Array<{ id: string; title: string; subtitle: string; category: string; url: string }> = [];

    // 1. Authorized ERP Modules
    ERP_MODULES.filter((m) => {
      if (!canAccessModule(user.role, m.module)) return false;
      return (
        m.title.toLowerCase().includes(lowerQuery) ||
        m.subtitle.toLowerCase().includes(lowerQuery) ||
        m.keywords.some((k) => k.includes(lowerQuery))
      );
    })
      .slice(0, 4)
      .forEach((m) => {
        results.push({
          id: m.id,
          title: m.title,
          subtitle: m.subtitle,
          category: 'ERP Modules',
          url: m.url,
        });
      });

    // 2. Students (Accountant searches Student Fee Accounts ONLY -> links to /dashboard/student-accounts)
    if (user.role === 'ACCOUNTANT') {
      const accounts = await prisma.studentProfile.findMany({
        where: {
          isArchived: false,
          ...userSchoolFilter,
          OR: [
            { admissionNumber: { contains: query } },
            { user: { firstName: { contains: query } } },
            { user: { lastName: { contains: query } } },
          ],
        },
        select: {
          id: true,
          admissionNumber: true,
          user: { select: { firstName: true, lastName: true } },
          enrollments: {
            where: { status: 'ACTIVE' },
            take: 1,
            select: {
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
        },
        take: 4,
      });

      accounts.forEach((s) => {
        const cls = s.enrollments[0]?.class?.name || '';
        const sec = s.enrollments[0]?.section?.name || '';
        results.push({
          id: s.id,
          title: `${s.user.firstName} ${s.user.lastName}`,
          subtitle: `Fee Account · Adm #${s.admissionNumber}${cls ? ` • ${cls}-${sec}` : ''}`,
          category: 'Student Accounts',
          url: `/dashboard/student-accounts?studentId=${s.id}`,
        });
      });
    } else if (canAccessModule(user.role, 'STUDENTS') && !['STUDENT', 'PARENT'].includes(user.role)) {
      const students = await prisma.studentProfile.findMany({
        where: {
          isArchived: false,
          ...userSchoolFilter,
          OR: [
            { admissionNumber: { contains: query } },
            { rollNumber: { contains: query } },
            { user: { firstName: { contains: query } } },
            { user: { lastName: { contains: query } } },
          ],
        },
        include: {
          user: true,
          enrollments: { include: { class: true, section: true }, take: 1 },
        },
        take: 4,
      });

      students.forEach((s) => {
        const cls = s.enrollments[0]?.class?.name || '';
        const sec = s.enrollments[0]?.section?.name || '';
        results.push({
          id: s.id,
          title: `${s.user.firstName} ${s.user.lastName}`,
          subtitle: `Adm #${s.admissionNumber} • ${cls ? `${cls} - ${sec}` : 'Unassigned'}`,
          category: 'Students',
          url: `/dashboard/students/${s.id}`,
        });
      });
    }

    // 3. Teachers & Staff (institution-isolated, direct drill-down to /dashboard/hr/[id])
    if (canAccessModule(user.role, 'HR_MANAGEMENT')) {
      const teachers = await prisma.teacherProfile.findMany({
        where: {
          ...userSchoolFilter,
          OR: [
            { employeeCode: { contains: query } },
            { specialization: { contains: query } },
            { user: { firstName: { contains: query } } },
            { user: { lastName: { contains: query } } },
          ],
        },
        include: { user: true },
        take: 4,
      });

      teachers.forEach((t) => {
        results.push({
          id: t.id,
          title: `${t.user.firstName} ${t.user.lastName}`,
          subtitle: `Code: ${t.employeeCode} • ${t.specialization || 'Teaching Faculty'}`,
          category: 'Teachers & Staff',
          url: `/dashboard/hr/${t.id}`,
        });
      });
    }

    // 4. Classes & Subjects (institution-isolated, direct drill-down to /dashboard/academics/[id])
    if (canAccessModule(user.role, 'ACADEMICS')) {
      const classes = await prisma.class.findMany({
        where: {
          ...schoolWhere,
          isActive: true,
          name: { contains: query },
        },
        include: { sections: true },
        take: 3,
      });

      classes.forEach((c) => {
        results.push({
          id: c.id,
          title: c.name,
          subtitle: `${c.sections.length} Sections • ${c.stream || 'General Stream'}`,
          category: 'Classes & Wings',
          url: `/dashboard/academics/${c.id}`,
        });
      });
    }

    // 5. System Users (Admin / Settings role, institution-isolated)
    if (canAccessModule(user.role, 'SETTINGS')) {
      const matchedUsers = await prisma.user.findMany({
        where: {
          ...(isSuperAdmin ? {} : { schoolId }),
          OR: [
            { email: { contains: query } },
            { username: { contains: query } },
            { firstName: { contains: query } },
            { lastName: { contains: query } },
          ],
        },
        select: { id: true, firstName: true, lastName: true, email: true, role: true },
        take: 3,
      });

      matchedUsers.forEach((u) => {
        results.push({
          id: `usr-${u.id}`,
          title: `${u.firstName} ${u.lastName} (${u.role.replace(/_/g, ' ')})`,
          subtitle: u.email,
          category: 'User Accounts',
          url: '/dashboard/settings?tab=users',
        });
      });
    }

    // 6. Fee Invoices (institution-isolated)
    if (canAccessModule(user.role, 'FEES_FINANCE') && !['STUDENT', 'PARENT'].includes(user.role)) {
      const invoices = await prisma.studentFeeInvoice.findMany({
        where: {
          ...(isSuperAdmin ? {} : { student: { user: { schoolId } } }),
          OR: [{ invoiceNumber: { contains: query } }, { title: { contains: query } }],
        },
        include: { student: { include: { user: true } } },
        take: 3,
      });

      invoices.forEach((inv) => {
        results.push({
          id: inv.id,
          title: `${inv.invoiceNumber} - ${inv.title}`,
          subtitle: `Student: ${inv.student.user.firstName} ${inv.student.user.lastName} • ${inv.status}`,
          category: 'Fee Invoices',
          url: '/dashboard/fees-v2',
        });
      });
    }

    // 7. Library Books
    if (canAccessModule(user.role, 'LIBRARY')) {
      const books = await prisma.libraryBook.findMany({
        where: {
          OR: [{ title: { contains: query } }, { author: { contains: query } }, { isbn: { contains: query } }],
        },
        take: 3,
      });

      books.forEach((b) => {
        results.push({
          id: b.id,
          title: b.title,
          subtitle: `By ${b.author} • ISBN: ${b.isbn}`,
          category: 'Library Books',
          url: '/dashboard/library',
        });
      });
    }

    return NextResponse.json({ success: true, apiVersion: 'v1', results }, { headers: { 'X-API-Version': 'v1' } });
  } catch (error: any) {
    console.error('Search API error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
