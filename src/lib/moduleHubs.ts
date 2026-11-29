import React from 'react';
import {
  Users,
  UserPlus,
  GraduationCap,
  FileCheck2,
  Award,
  RefreshCw,
  FolderLock,
  Layers,
  FileSpreadsheet,
  CalendarCheck,
  CalendarDays,
  Clock,
  UserX,
  BarChart3,
  BookOpen,
  ClipboardList,
  Boxes,
  Wallet,
  Receipt,
  CreditCard,
  Percent,
  FileText,
  UsersRound,
  UserCheck,
  Briefcase,
  Calendar,
  Bus,
  MapPin,
  Route,
  Contact,
  Library,
  BookMarked,
  Search,
  AlertTriangle,
  Building2,
  BedDouble,
  Home,
  Package,
  PackageCheck,
  Truck,
  ShieldCheck,
  ShieldAlert,
  HeartPulse,
  LogOut,
  MessageSquare,
  Bell,
  HeartHandshake,
  BrainCircuit,
  Target,
  Sparkles,
  Settings,
  School,
  Lock,
  Sliders,
  Database,
} from 'lucide-react';
import { FeatureCardItem } from '@/components/ui/FeatureGrid';

export interface ModuleHubConfig {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  items: FeatureCardItem[];
}

export const MODULE_HUBS: Record<string, ModuleHubConfig> = {
  // 4. STUDENT INFORMATION SYSTEM
  students: {
    id: 'students',
    title: 'Student Information System (SIS)',
    description: 'Centralized K-12 student administration, admissions, digital profiles, documents, and lifecycle.',
    icon: Users,
    badge: 'Core SIS',
    items: [
      {
        title: 'Student Directory',
        description: 'Search, filter, and view complete digital records of all students LKG to Class 12.',
        icon: Users,
        href: '/dashboard/students',
        badge: 'Main',
      },
      {
        title: 'Add Student',
        description: 'Fast 1-tap admission registration with parent linking and demographic details.',
        icon: UserPlus,
        href: '/dashboard/students?action=new',
        roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'RECEPTIONIST'],
      },
      {
        title: 'Student Admission',
        description: 'Track admission applications, enquiry CRM, entrance marks, and seat availability.',
        icon: GraduationCap,
        href: '/dashboard/admissions',
      },
      {
        title: 'Student Profile',
        description: '360° digital student card including academics, medical details, and contact history.',
        icon: Contact,
        href: '/dashboard/students',
      },
      {
        title: 'Parent & Guardian',
        description: 'Father, mother, and guardian profiles with linked parent portal login accounts.',
        icon: HeartHandshake,
        href: '/dashboard/students?tab=parents',
      },
      {
        title: 'Document Verification',
        description: 'Vault for birth certificates, marksheets, medical proofs, and audit approvals.',
        icon: FolderLock,
        href: '/dashboard/students?tab=documents',
      },
      {
        title: 'Transfer Certificate',
        description: 'Official CBSE/ICSE printable TC generator with unique serial numbers.',
        icon: Award,
        href: '/dashboard/certificates',
      },
      {
        title: 'Student Promotion',
        description: 'Annual academic progression engine promoting students into the next grade.',
        icon: RefreshCw,
        href: '/dashboard/students?action=promote',
        roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
      },
      {
        title: 'Section Allocation',
        description: 'Administrator-only classroom and section assignment with capacity validation.',
        icon: Layers,
        href: '/dashboard/students?tab=sections',
        roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
        badge: 'Admin Only',
      },
      {
        title: 'Student Import / Export',
        description: 'Bulk CSV / Excel student roster import and regulatory report exports.',
        icon: FileSpreadsheet,
        href: '/dashboard/students?action=import',
      },
    ],
  },

  // 5. ATTENDANCE MANAGEMENT
  attendance: {
    id: 'attendance',
    title: 'Attendance Management',
    description: 'Mobile-first classroom roll call, biometric sync, absence tracking, and compliance analytics.',
    icon: CalendarCheck,
    badge: 'Mobile Ready',
    items: [
      {
        title: 'Mark Attendance',
        description: '1-tap classroom roll call register with offline synchronization.',
        icon: CalendarCheck,
        href: '/dashboard/attendance',
        badge: 'Daily',
      },
      {
        title: 'Daily Attendance',
        description: 'School-wide daily morning headcounts, percentages, and defaulter lists.',
        icon: CalendarDays,
        href: '/dashboard/attendance?view=daily',
      },
      {
        title: 'Class Attendance',
        description: 'Section-filtered attendance view strictly isolating classroom students.',
        icon: Users,
        href: '/dashboard/attendance?view=class',
      },
      {
        title: 'Attendance History',
        description: 'Historical attendance records across academic terms and examination eligibility.',
        icon: Clock,
        href: '/dashboard/attendance?view=history',
      },
      {
        title: 'Leave Management',
        description: 'Review student and faculty medical leaves, applications, and approvals.',
        icon: UserCheck,
        href: '/dashboard/hr?tab=leaves',
      },
      {
        title: 'Absentees Report',
        description: 'Automated daily absence notifications sent directly to parents.',
        icon: UserX,
        href: '/dashboard/attendance?filter=absent',
      },
      {
        title: 'Monthly Report',
        description: 'CBSE / ICSE monthly attendance reconciliation and minimum threshold audits.',
        icon: FileText,
        href: '/dashboard/reports?type=attendance',
      },
      {
        title: 'Attendance Analytics',
        description: 'AI correlation between attendance dips and terminal academic performance.',
        icon: BarChart3,
        href: '/dashboard/academic-intelligence?metric=attendance',
      },
    ],
  },

  // 6. ACADEMICS & TIMETABLE
  academics: {
    id: 'academics',
    title: 'Academics & Timetable',
    description: 'Classrooms, sections, curriculum pacing, weekly timetables, and homework assignments.',
    icon: BookOpen,
    badge: 'CBSE / ICSE',
    items: [
      {
        title: 'Class Management',
        description: 'Configure grade wings across Kindergarten, Primary, Middle, and Secondary.',
        icon: BookOpen,
        href: '/dashboard/academics?tab=classes',
      },
      {
        title: 'Section Management',
        description: 'Add sections (A, B, C, D) with student capacity limits and class advisors.',
        icon: Layers,
        href: '/dashboard/academics?tab=sections',
      },
      {
        title: 'Subject Management',
        description: 'CBSE and ICSE curriculum subjects, syllabus codes, and credit hours.',
        icon: BookMarked,
        href: '/dashboard/academics?tab=subjects',
      },
      {
        title: 'Faculty Allocation',
        description: 'Assign subject teachers and class advisors to specific sections.',
        icon: UsersRound,
        href: '/dashboard/academics?tab=faculty',
      },
      {
        title: 'Timetable',
        description: 'Interactive weekly timetable grid with conflict detection for teachers & labs.',
        icon: Clock,
        href: '/dashboard/timetable',
        badge: 'Weekly Grid',
      },
      {
        title: 'Lesson Planning',
        description: 'Chapter-wise syllabus pacing, period allocations, and weekly teaching goals.',
        icon: ClipboardList,
        href: '/dashboard/lesson-plans',
      },
      {
        title: 'Syllabus Tracking',
        description: 'Monitor curriculum completion percentages ahead of term board exams.',
        icon: Target,
        href: '/dashboard/academic-intelligence?tab=syllabus',
      },
      {
        title: 'Homework',
        description: 'Assign daily homework tasks with submission deadlines and teacher notes.',
        icon: BookOpen,
        href: '/dashboard/homework',
      },
      {
        title: 'Assignments',
        description: 'Project submissions, digital attachments, and grading rubrics.',
        icon: FileCheck2,
        href: '/dashboard/homework?tab=assignments',
      },
      {
        title: 'Study Materials',
        description: 'Curriculum-grounded revision notes, question banks, and learning aids.',
        icon: Boxes,
        href: '/dashboard/academics?tab=materials',
      },
    ],
  },

  // 7. EXAMINATION & GRADEBOOK
  exams: {
    id: 'exams',
    title: 'Examination & Gradebook',
    description: 'Term assessments, periodic tests, mark entry, automated grading, and report cards.',
    icon: ClipboardList,
    badge: 'CBSE Compliant',
    items: [
      {
        title: 'Exam Management',
        description: 'Schedule periodic tests, term examinations, and annual board mocks.',
        icon: ClipboardList,
        href: '/dashboard/exams',
      },
      {
        title: 'Exam Schedule',
        description: 'Date sheets, room seatings, faculty invigilation routines, and timings.',
        icon: Calendar,
        href: '/dashboard/exams?tab=schedules',
      },
      {
        title: 'Marks Entry',
        description: 'Fast tabular marks register for theory, practical, and internal assessments.',
        icon: FileCheck2,
        href: '/dashboard/exams?tab=marks',
        badge: 'Marks Entry',
      },
      {
        title: 'Grade Management',
        description: 'Automated 9-point grading scale (A1 to E2) and percentile computations.',
        icon: Percent,
        href: '/dashboard/exams?tab=grades',
      },
      {
        title: 'Report Cards',
        description: 'Official printable CBSE / ICSE report cards with scholastic & co-scholastic marks.',
        icon: Award,
        href: '/dashboard/exams?tab=report-cards',
      },
      {
        title: 'Assessment Configuration',
        description: 'Configure assessment weightages (Term 1: 40%, Term 2: 60%, Internals: 20%).',
        icon: Sliders,
        href: '/dashboard/exams?tab=config',
      },
      {
        title: 'Co-Scholastic Assessment',
        description: 'Evaluate work education, art education, health, and physical activities.',
        icon: Target,
        href: '/dashboard/portfolio',
      },
      {
        title: 'Examination Reports',
        description: 'Subject-wise distinction rates, failure risk diagnostics, and merit lists.',
        icon: FileText,
        href: '/dashboard/reports?type=exams',
      },
    ],
  },

  // 8. FINANCE & ACCOUNTING
  fees: {
    id: 'fees',
    title: 'Finance & Accounting',
    description: 'Tuition fees, counter collection, student ledgers, receipt generation, and expenses.',
    icon: Wallet,
    badge: 'Fee Counter',
    items: [
      {
        title: 'Fee Structure',
        description: 'Class-wise fee heads: tuition, transport, lab, annual, and admission fees.',
        icon: Wallet,
        href: '/dashboard/fees?tab=structure',
      },
      {
        title: 'Fee Collection',
        description: 'Counter POS collection supporting Cash, UPI/QR, Cards, and Net Banking.',
        icon: CreditCard,
        href: '/dashboard/fees?action=collect',
        badge: 'POS Desk',
      },
      {
        title: 'Payment History',
        description: 'Audit trail of all online and counter transaction receipts.',
        icon: Clock,
        href: '/dashboard/fees?tab=payments',
      },
      {
        title: 'Student Fee Ledger',
        description: 'Individual student financial statements, paid amounts, and due balances.',
        icon: Receipt,
        href: '/dashboard/fees?tab=ledger',
      },
      {
        title: 'Pending Fees',
        description: 'Defaulter list with automated SMS/email fee reminders to parents.',
        icon: AlertTriangle,
        href: '/dashboard/fees?filter=pending',
      },
      {
        title: 'Fee Concessions',
        description: 'Merit scholarships, sibling discounts, and staff fee waivers.',
        icon: Percent,
        href: '/dashboard/fees?tab=concessions',
      },
      {
        title: 'Receipts',
        description: 'Instant generation of official printable fee receipts with institution seal.',
        icon: FileText,
        href: '/dashboard/fees?tab=receipts',
      },
      {
        title: 'Financial Reports',
        description: 'Income vs. expense ledgers, daily collection reconciliation, and audits.',
        icon: BarChart3,
        href: '/dashboard/finance',
      },
    ],
  },

  // 9. HR & STAFF MANAGEMENT
  hr: {
    id: 'hr',
    title: 'HR & Staff Management',
    description: 'Faculty directory, designations, teacher workload, staff attendance, and payroll.',
    icon: UsersRound,
    badge: 'HR Core',
    items: [
      {
        title: 'Staff Directory',
        description: 'Complete profiles of teaching faculty, administrative staff, and operators.',
        icon: UsersRound,
        href: '/dashboard/hr',
      },
      {
        title: 'Add Staff',
        description: 'Onboard new faculty members with qualifications, department, and salary grade.',
        icon: UserPlus,
        href: '/dashboard/hr?action=new',
      },
      {
        title: 'Faculty Management',
        description: 'Assign subjects, specializations, and class advisor duties.',
        icon: UserCheck,
        href: '/dashboard/hr?tab=allocations',
      },
      {
        title: 'Department Management',
        description: 'Science, Mathematics, Humanities, Languages, and Physical Education wings.',
        icon: Building2,
        href: '/dashboard/hr?action=dept',
      },
      {
        title: 'Teacher Workload',
        description: 'Monitor period allocations and ensure balanced weekly teaching schedules.',
        icon: Clock,
        href: '/dashboard/hr?tab=workload',
      },
      {
        title: 'Staff Attendance',
        description: 'Daily staff roll calls and biometric attendance integration.',
        icon: CalendarCheck,
        href: '/dashboard/hr?tab=attendance',
      },
      {
        title: 'Leave Management',
        description: 'Casual leave, sick leave, maternity leave requests, and approval workflow.',
        icon: Calendar,
        href: '/dashboard/hr?tab=leaves',
      },
      {
        title: 'Staff Reports',
        description: 'Monthly payroll registers, salary slips, and faculty performance audits.',
        icon: FileText,
        href: '/dashboard/hr?tab=payroll',
      },
    ],
  },

  // 10. TRANSPORT MANAGEMENT
  transport: {
    id: 'transport',
    title: 'Transport Management',
    description: 'GPS fleet tracking, bus routes, designated pickup stops, driver credentials, and bus passes.',
    icon: Bus,
    badge: 'Live GPS',
    items: [
      {
        title: 'Vehicles',
        description: 'School bus fleet tracking, maintenance schedules, insurance, and fitness permits.',
        icon: Bus,
        href: '/dashboard/transport?tab=vehicles',
      },
      {
        title: 'Bus Routes',
        description: 'Morning and evening route trajectories with timings and designated stops.',
        icon: Route,
        href: '/dashboard/transport?tab=routes',
      },
      {
        title: 'Route Stops',
        description: 'Geocoded pickup and drop-off points with estimated times of arrival.',
        icon: MapPin,
        href: '/dashboard/transport?tab=stops',
      },
      {
        title: 'Driver Management',
        description: 'Driver and conductor contact details, licenses, police verifications, and shifts.',
        icon: Contact,
        href: '/dashboard/transport?tab=drivers',
      },
      {
        title: 'Student Transport Allocation',
        description: 'Link enrolled students to specific routes and stops with fee integration.',
        icon: Users,
        href: '/dashboard/transport?tab=allocation',
      },
      {
        title: 'Bus Passes',
        description: 'Issue printable student smart bus passes with QR verification.',
        icon: Award,
        href: '/dashboard/id-cards?tab=transport',
      },
      {
        title: 'Transport Reports',
        description: 'Fuel logs, route capacity utilization, and student safety checklists.',
        icon: FileText,
        href: '/dashboard/reports?type=transport',
      },
    ],
  },

  // 11. LIBRARY MANAGEMENT
  library: {
    id: 'library',
    title: 'Library Management',
    description: 'Book catalog, ISBN lookup, issue/returns, borrowing limits, and overdue fine audits.',
    icon: Library,
    badge: 'Circulation Desk',
    items: [
      {
        title: 'Book Catalogue',
        description: 'Explore the complete school book collection across NCERT, references, and fiction.',
        icon: Library,
        href: '/dashboard/library',
      },
      {
        title: 'Add Books',
        description: 'Quickly catalog new books using ISBN barcode scanning and Dewey Decimal system.',
        icon: BookMarked,
        href: '/dashboard/library?action=new',
      },
      {
        title: 'Book Issue',
        description: 'Circulation desk: Issue books to students and teachers with automatic due dates.',
        icon: BookOpen,
        href: '/dashboard/library?action=issue',
      },
      {
        title: 'Book Return',
        description: 'Process returned books, check condition, and calculate overdue fines.',
        icon: PackageCheck,
        href: '/dashboard/library?action=return',
      },
      {
        title: 'ISBN Search',
        description: 'Instant real-time search by Title, Author, Publisher, or ISBN code.',
        icon: Search,
        href: '/dashboard/library?tab=search',
      },
      {
        title: 'Overdue Books',
        description: 'Track overdue books and send automated return alerts to students.',
        icon: AlertTriangle,
        href: '/dashboard/library?filter=overdue',
      },
      {
        title: 'Fine Management',
        description: 'Collect library fines or waive fees with counter fee integration.',
        icon: Receipt,
        href: '/dashboard/library?tab=fines',
      },
      {
        title: 'Library Reports',
        description: 'Monthly circulation trends, most borrowed books, and inventory audits.',
        icon: FileText,
        href: '/dashboard/reports?type=library',
      },
    ],
  },

  // 12. HOSTEL MANAGEMENT
  hostel: {
    id: 'hostel',
    title: 'Hostel & Residence',
    description: 'Residential wings, room allocations, bed occupancy, wardens, roll calls, and outpasses.',
    icon: Building2,
    badge: 'Campus Dorms',
    items: [
      {
        title: 'Hostel Buildings',
        description: 'Manage Boys and Girls residential campus blocks and wing infrastructures.',
        icon: Building2,
        href: '/dashboard/hostel?tab=buildings',
      },
      {
        title: 'Room Management',
        description: 'Room configurations, floor plans, standard vs. AC rooms, and maintenance.',
        icon: Home,
        href: '/dashboard/hostel?tab=rooms',
      },
      {
        title: 'Bed Allocation',
        description: 'Assign specific beds to hostellers with auto occupancy calculations.',
        icon: BedDouble,
        href: '/dashboard/hostel?tab=beds',
      },
      {
        title: 'Student Allocation',
        description: 'Hosteller directories, emergency parent contacts, and medical profiles.',
        icon: Users,
        href: '/dashboard/hostel?tab=students',
      },
      {
        title: 'Warden Management',
        description: 'Warden contact logs, night duty allocations, and room inspection notes.',
        icon: ShieldCheck,
        href: '/dashboard/hostel?tab=wardens',
      },
      {
        title: 'Hostel Attendance',
        description: 'Nightly dormitory roll calls and biometric gate check-in registers.',
        icon: CalendarCheck,
        href: '/dashboard/hostel?tab=attendance',
      },
      {
        title: 'Occupancy Dashboard',
        description: 'Real-time room occupancy graphs, vacancy alerts, and mess billing.',
        icon: BarChart3,
        href: '/dashboard/hostel',
      },
    ],
  },

  // 13. INVENTORY & ASSET MANAGEMENT
  inventory: {
    id: 'inventory',
    title: 'Inventory & Assets',
    description: 'Supplies, laboratory consumables, purchase requisitions, vendors, and asset tracking.',
    icon: Package,
    badge: 'Procurement',
    items: [
      {
        title: 'Inventory Dashboard',
        description: 'Overview of school assets, consumables, stock values, and reorder levels.',
        icon: Package,
        href: '/dashboard/inventory',
      },
      {
        title: 'Item Catalogue',
        description: 'Catalog items by category: Science Lab, Sports, Stationery, IT Hardware.',
        icon: Boxes,
        href: '/dashboard/inventory?tab=items',
      },
      {
        title: 'Stock Management',
        description: 'Record stock intake, write-offs, physical verification audits, and balances.',
        icon: PackageCheck,
        href: '/dashboard/inventory?tab=stock',
      },
      {
        title: 'Purchase Requests',
        description: 'Staff purchase requisition forms with multi-tier administrative approvals.',
        icon: FileText,
        href: '/dashboard/inventory?tab=purchases',
      },
      {
        title: 'Vendor Management',
        description: 'Supplier directory, GST numbers, payment terms, and past orders.',
        icon: Truck,
        href: '/dashboard/inventory?tab=vendors',
      },
      {
        title: 'Asset Allocation',
        description: 'Track equipment allocated to classrooms, laboratories, and specific staff.',
        icon: Contact,
        href: '/dashboard/inventory?tab=assets',
      },
      {
        title: 'Stock Alerts',
        description: 'Low-stock warnings and automated alerts for critical consumables.',
        icon: AlertTriangle,
        href: '/dashboard/inventory?tab=alerts',
      },
      {
        title: 'Inventory Reports',
        description: 'Annual asset depreciation, valuation ledgers, and procurement audits.',
        icon: BarChart3,
        href: '/dashboard/reports?type=inventory',
      },
    ],
  },

  // 14. CAMPUS SAFETY & VISITOR MANAGEMENT
  'campus-safety': {
    id: 'campus-safety',
    title: 'Campus Safety & Visitors',
    description: 'Gate security, visitor badge generation, emergency outpasses, and clinic health logs.',
    icon: ShieldCheck,
    badge: 'Security Desk',
    items: [
      {
        title: 'Visitor Registration',
        description: 'Instant visitor check-in with photo capture, phone OTP, and purpose of visit.',
        icon: UserPlus,
        href: '/dashboard/campus-safety?action=register',
      },
      {
        title: 'Visitor Logs',
        description: 'Searchable audit log of all visitors currently on campus and past checkouts.',
        icon: ShieldCheck,
        href: '/dashboard/campus-safety?tab=visitors',
      },
      {
        title: 'Entry / Exit Management',
        description: 'Main gate barrier logs, vehicle passes, and contractor access controls.',
        icon: LogOut,
        href: '/dashboard/campus-safety?tab=gates',
      },
      {
        title: 'Emergency Gate Pass',
        description: 'Issue authorized student early exit gate passes with parent verification.',
        icon: ShieldAlert,
        href: '/dashboard/campus-safety?action=gatepass',
      },
      {
        title: 'Health Incidents',
        description: 'Campus infirmary checkups, emergency clinic logs, and medical alerts.',
        icon: HeartPulse,
        href: '/dashboard/campus-safety?tab=incidents',
      },
      {
        title: 'Safety Reports',
        description: 'Monthly security compliance, fire drill audits, and visitor volumes.',
        icon: FileText,
        href: '/dashboard/campus-safety?tab=reports',
      },
    ],
  },

  // 15. COMMUNICATION HUB
  communication: {
    id: 'communication',
    title: 'Communication Hub',
    description: 'Broadcast circulars, parent notifications, teacher notices, PTM conferences, and SMS alerts.',
    icon: MessageSquare,
    badge: 'Broadcaster',
    items: [
      {
        title: 'Circulars',
        description: 'Official administrative circulars, holiday notices, and institutional updates.',
        icon: FileText,
        href: '/dashboard/communication?tab=circulars',
      },
      {
        title: 'Announcements',
        description: 'Publish instant school-wide announcements with urgent push alerts.',
        icon: Bell,
        href: '/dashboard/communication?tab=announcements',
      },
      {
        title: 'Parent Communication',
        description: 'Direct 2-way messaging between parents, class advisors, and school admin.',
        icon: HeartHandshake,
        href: '/dashboard/communication?tab=parents',
      },
      {
        title: 'Teacher Communication',
        description: 'Internal staff circulars, departmental memos, and faculty notices.',
        icon: UsersRound,
        href: '/dashboard/communication?tab=staff',
      },
      {
        title: 'PTM Scheduling',
        description: 'Book Parent-Teacher meeting slots with video conference links and notes.',
        icon: CalendarCheck,
        href: '/dashboard/ptm',
      },
      {
        title: 'Emergency Alerts',
        description: 'Instant broadcast alerts for weather disruptions, closures, and bus delays.',
        icon: ShieldAlert,
        href: '/dashboard/communication?action=emergency',
        badge: 'Priority',
      },
      {
        title: 'Consent Management',
        description: 'Digital consent forms for school field trips, sports days, and vaccinations.',
        icon: FileCheck2,
        href: '/dashboard/communication?tab=consents',
      },
    ],
  },

  // 16. AI INTELLIGENCE & ANALYTICS
  'academic-intelligence': {
    id: 'academic-intelligence',
    title: 'AI Intelligence & Analytics',
    description: 'Predictive performance curves, at-risk student detection, question generator, and mocks.',
    icon: BrainCircuit,
    badge: 'AI Powered',
    items: [
      {
        title: 'AI Academic Insights',
        description: 'Explainable AI correlations between attendance, test marks, and outcomes.',
        icon: BrainCircuit,
        href: '/dashboard/academic-intelligence?tab=overview',
      },
      {
        title: 'At-Risk Student Detection',
        description: 'Automated early warning system flagging students who require academic support.',
        icon: AlertTriangle,
        href: '/dashboard/academic-intelligence?tab=risk',
        badge: 'Early Warning',
      },
      {
        title: 'Attendance Analysis',
        description: 'Diagnose attendance correlations with term examination results.',
        icon: CalendarCheck,
        href: '/dashboard/academic-intelligence?metric=attendance',
      },
      {
        title: 'Performance Analysis',
        description: 'Subject distinction rates, chapter difficulty indices, and class benchmarks.',
        icon: BarChart3,
        href: '/dashboard/academic-intelligence?tab=performance',
      },
      {
        title: 'AI Question Generator',
        description: 'Curriculum-aligned question paper drafting powered by generative AI.',
        icon: Sparkles,
        href: '/dashboard/question-bank',
      },
      {
        title: 'Mock Assessments',
        description: 'Automated periodic test papers with marking schemes and solution keys.',
        icon: ClipboardList,
        href: '/dashboard/question-bank?tab=mocks',
      },
      {
        title: 'Remedial Recommendations',
        description: 'Personalized practice worksheets and paired peer tutoring recommendations.',
        icon: Target,
        href: '/dashboard/academic-intelligence?tab=risk',
      },
      {
        title: 'School Analytics',
        description: 'Institutional academic growth indices, board exam forecasts, and CBSE audits.',
        icon: FileText,
        href: '/dashboard/reports',
      },
    ],
  },

  // 17. ADMINISTRATION & SETTINGS
  settings: {
    id: 'settings',
    title: 'Administration & Settings',
    description: 'Institutional profile, CBSE affiliations, academic sessions, user roles, and security audit logs.',
    icon: Settings,
    badge: 'System Admin',
    items: [
      {
        title: 'School Profile',
        description: 'School name, CBSE/ICSE affiliation number, campus address, and official logo.',
        icon: School,
        href: '/dashboard/settings?tab=profile',
      },
      {
        title: 'Academic Sessions',
        description: 'Manage active session (2026–2027), historical terms, and promotion locks.',
        icon: Calendar,
        href: '/dashboard/lifecycle',
      },
      {
        title: 'Class & Section Configuration',
        description: 'Centralized classes from LKG to Class 12, wings, sections, and advisor mapping.',
        icon: Layers,
        href: '/dashboard/academics',
      },
      {
        title: 'User Management',
        description: 'Create and manage user accounts for administrators, teachers, parents, and students.',
        icon: Users,
        href: '/dashboard/settings?tab=users',
      },
      {
        title: 'Role Management',
        description: 'Configure system roles across 10 distinct institutional access levels.',
        icon: Sliders,
        href: '/dashboard/settings?tab=roles',
      },
      {
        title: 'Permissions',
        description: 'Granular role-based access control protecting sensitive student and financial records.',
        icon: Lock,
        href: '/dashboard/settings?tab=permissions',
      },
      {
        title: 'School Branding',
        description: 'Institutional colors, official letterhead, report card templates, and seals.',
        icon: Award,
        href: '/dashboard/settings?tab=branding',
      },
      {
        title: 'System Settings',
        description: 'Attendance thresholds, currency preferences, time zones, and backup schedules.',
        icon: Settings,
        href: '/dashboard/settings?tab=general',
      },
      {
        title: 'Audit Logs',
        description: 'Immutable security log tracking financial modifications and sensitive data events.',
        icon: ShieldCheck,
        href: '/dashboard/audit-logs',
      },
      {
        title: 'Data Management',
        description: 'System backups, disaster recovery snapshots, and institutional data exports.',
        icon: Database,
        href: '/dashboard/settings?tab=data',
      },
    ],
  },
};
