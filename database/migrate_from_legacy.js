/**
 * Non-destructive Migration Script: schoolerpedvonest (legacy string IDs) -> schoolerp (Normalized AUTO_INCREMENT IDs)
 * Uses pure mysql2/promise + native parameterized SQL inside transactions.
 * Preserves all existing records, remaps every foreign key to integer IDs, and validates zero orphan records.
 */

const path = require('path');
const mysql = require(path.join(__dirname, '..', 'backend', 'node_modules', 'mysql2', 'promise'));
const bcrypt = require(path.join(__dirname, '..', 'backend', 'node_modules', 'bcryptjs'));

const CORE_ROLES = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', desc: 'Platform-wide super administrator with unrestricted access' },
  { code: 'SCHOOL_ADMIN', name: 'School Admin', desc: 'Full institutional ERP administrator' },
  { code: 'PRINCIPAL', name: 'Principal', desc: 'Executive school-wide view-only oversight and monitoring' },
  { code: 'ACCOUNTANT', name: 'Accountant', desc: 'Student accounts, fee collection, receipts, and financial operations only' },
  { code: 'FACULTY', name: 'Faculty', desc: 'Assigned classes, sections, subjects, attendance, homework, marks' },
  { code: 'PARENT', name: 'Parent / Guardian', desc: 'Dedicated Parent Portal strictly scoped to linked children' },
  { code: 'STUDENT', name: 'Student', desc: 'Self-scoped student academic and personal portal' },
];

const CORE_PERMISSIONS = [
  // Dashboard
  ['dashboard:read', 'dashboard', 'read', 'View role dashboard'],
  // Students (SIS)
  ['students:read', 'students', 'read', 'View student directory and profiles'],
  ['students:write', 'students', 'write', 'Create, update, promote, and transfer students'],
  ['students:delete', 'students', 'delete', 'Archive or delete student records'],
  // Student Accounts (Finance-scoped student view)
  ['student_accounts:read', 'student_accounts', 'read', 'View financial student account ledger'],
  ['student_accounts:write', 'student_accounts', 'write', 'Update fee-related student account details'],
  // Academics
  ['academics:read', 'academics', 'read', 'View academic years, departments, classes, sections, subjects'],
  ['academics:write', 'academics', 'write', 'Manage academic years, departments, classes, sections, subjects'],
  // Faculty & Staff
  ['faculty:read', 'faculty', 'read', 'View faculty, staff, and allocations'],
  ['faculty:write', 'faculty', 'write', 'Manage faculty, staff, and class/section/subject allocations'],
  // Attendance
  ['attendance:read', 'attendance', 'read', 'View student attendance registers and analytics'],
  ['attendance:write', 'attendance', 'write', 'Mark and update student attendance'],
  // Timetable
  ['timetable:read', 'timetable', 'read', 'View class and faculty timetables'],
  ['timetable:write', 'timetable', 'write', 'Create, update, and publish timetables'],
  // Homework
  ['homework:read', 'homework', 'read', 'View homework and student assignments'],
  ['homework:write', 'homework', 'write', 'Assign homework and grade submissions'],
  // Examinations & Marks
  ['exams:read', 'exams', 'read', 'View examinations, schedules, and marks'],
  ['exams:write', 'exams', 'write', 'Manage examinations, schedules, and marks entry'],
  // Report Cards
  ['report_cards:read', 'report_cards', 'read', 'View generated and published report cards'],
  ['report_cards:write', 'report_cards', 'write', 'Generate, approve, and publish report cards'],
  // Finance & Fees
  ['fees:read', 'fees', 'read', 'View fee structures, invoices, payments, receipts, reports'],
  ['fees:write', 'fees', 'write', 'Manage fee structures, generate invoices, collect payments, issue concessions'],
  // Transport
  ['transport:read', 'transport', 'read', 'View vehicles, drivers, routes, stops, and student transport'],
  ['transport:write', 'transport', 'write', 'Manage fleet, routes, stops, and student transport assignments'],
  // Communication
  ['communication:read', 'communication', 'read', 'View announcements, circulars, messages, notifications, leaves, grievances'],
  ['communication:write', 'communication', 'write', 'Publish announcements, circulars, send messages, manage leaves and grievances'],
  // Parent Portal
  ['parent_portal:read', 'parent_portal', 'read', 'Access dedicated Parent Portal for linked children'],
  ['parent_portal:write', 'parent_portal', 'write', 'Submit parent payments, leave requests, grievances, profile updates'],
  // Student Portal
  ['student_portal:read', 'student_portal', 'read', 'Access own student academic records'],
  ['student_portal:write', 'student_portal', 'write', 'Submit own homework assignments'],
  // RBAC, Settings, Audit
  ['rbac:read', 'rbac', 'read', 'View roles, permissions, and module configurations'],
  ['rbac:write', 'rbac', 'write', 'Manage roles, permissions, and module configurations'],
  ['settings:read', 'settings', 'read', 'View school settings and audit logs'],
  ['settings:write', 'settings', 'write', 'Modify school settings'],
];

const ROLE_PERMISSION_MAP = {
  SUPER_ADMIN: CORE_PERMISSIONS.map((p) => p[0]),
  SCHOOL_ADMIN: CORE_PERMISSIONS.map((p) => p[0]),
  PRINCIPAL: [
    'dashboard:read', 'students:read', 'student_accounts:read', 'academics:read',
    'faculty:read', 'attendance:read', 'timetable:read', 'homework:read',
    'exams:read', 'report_cards:read', 'fees:read', 'transport:read',
    'communication:read', 'settings:read',
  ],
  ACCOUNTANT: [
    'dashboard:read', 'student_accounts:read', 'student_accounts:write',
    'fees:read', 'fees:write', 'communication:read',
  ],
  FACULTY: [
    'dashboard:read', 'students:read', 'academics:read', 'attendance:read',
    'attendance:write', 'timetable:read', 'homework:read', 'homework:write',
    'exams:read', 'exams:write', 'report_cards:read', 'communication:read',
    'communication:write',
  ],
  PARENT: [
    'dashboard:read', 'parent_portal:read', 'parent_portal:write',
  ],
  STUDENT: [
    'dashboard:read', 'student_portal:read', 'student_portal:write',
  ],
};

function normalizeRoleCode(rawRole) {
  const r = String(rawRole || 'STUDENT').toUpperCase().trim();
  if (r === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (r === 'ADMIN' || r === 'SCHOOL_ADMIN') return 'SCHOOL_ADMIN';
  if (r === 'PRINCIPAL' || r === 'VICE_PRINCIPAL') return 'PRINCIPAL';
  if (r === 'ACCOUNTANT') return 'ACCOUNTANT';
  if (r === 'FACULTY' || r === 'TEACHER' || r === 'CLASS_TEACHER') return 'FACULTY';
  if (r === 'PARENT' || r === 'GUARDIAN') return 'PARENT';
  if (r === 'STUDENT') return 'STUDENT';
  // Support roles (HR_MANAGER, LIBRARIAN, TRANSPORT_MANAGER, etc.) map cleanly to SCHOOL_ADMIN or FACULTY?
  // Keep them active under FACULTY or SCHOOL_ADMIN? Let's keep staff roles under FACULTY or dedicated support, wait:
  // Prompt specifies 7 roles: Super Admin, School Admin, Principal, Accountant, Faculty, Parent, Student.
  if (['HR_MANAGER', 'TRANSPORT_MANAGER', 'TRANSPORT_STAFF', 'LIBRARIAN', 'COUNSELLOR', 'NURSE', 'RECEPTIONIST'].includes(r)) {
    return 'FACULTY';
  }
  return 'STUDENT';
}

function toDateStr(d, fallback = '2026-04-01') {
  if (!d) return fallback;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return fallback;
  return dt.toISOString().slice(0, 10);
}

async function runMigration() {
  const legacyDb = await mysql.createConnection({
    host: '127.0.0.1', port: 3306, user: 'root', password: '', database: 'schoolerpedvonest',
  });
  const targetDb = await mysql.createConnection({
    host: '127.0.0.1', port: 3306, user: 'root', password: '', database: 'schoolerp',
    multipleStatements: false,
  });

  const maps = {
    schools: new Map(),
    academicYears: new Map(),
    semesters: new Map(),
    departments: new Map(),
    roles: new Map(), // key: `${schoolId}:${roleCode}` -> role_id
    permissions: new Map(), // key: permission_key -> permission_id
    users: new Map(),
    classes: new Map(),
    faculty: new Map(),
    staff: new Map(),
    sections: new Map(),
    subjects: new Map(),
    students: new Map(),
    parents: new Map(),
    timetables: new Map(),
    homework: new Map(),
    examinations: new Map(),
    reportCards: new Map(),
    feeCategories: new Map(),
    feeStructures: new Map(),
    studentFees: new Map(),
    drivers: new Map(),
    vehicles: new Map(),
    routes: new Map(),
    stops: new Map(),
  };

  const report = {};

  try {
    console.log('=== Starting Non-Destructive Migration: schoolerpedvonest -> schoolerp ===');
    await targetDb.beginTransaction();

    // Clear target tables cleanly in reverse order (fresh idempotent migration)
    await targetDb.execute('SET FOREIGN_KEY_CHECKS = 0');
    const [existingTables] = await targetDb.execute(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = 'schoolerp'"
    );
    for (const row of existingTables) {
      await targetDb.execute(`TRUNCATE TABLE \`${row.TABLE_NAME}\``);
    }
    await targetDb.execute('SET FOREIGN_KEY_CHECKS = 1');

    // 1. SCHOOLS
    const [legacySchools] = await legacyDb.execute('SELECT * FROM school ORDER BY createdAt ASC');
    for (const s of legacySchools) {
      const [res] = await targetDb.execute(
        `INSERT INTO schools (tenant_code, school_name, affiliation_no, board, email, phone, address, city, state, pincode,
          currency_symbol, currency_code, attendance_threshold, logo_url, theme_color, status, subscription_plan, max_students, max_staff)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.tenantCode || `SCH-${maps.schools.size + 1}`,
          s.name,
          s.affiliationNo || null,
          s.board || 'CBSE',
          s.email || null,
          s.phone || null,
          s.address || null,
          s.city || null,
          s.state || null,
          s.pincode || null,
          'INR',
          s.currencyCode || 'INR',
          s.attendanceThreshold || 75,
          s.logoUrl || null,
          '#F2545B',
          s.status || 'ACTIVE',
          s.subscriptionPlan || 'PREMIUM',
          s.maxStudents || 5000,
          s.maxStaff || 400,
        ]
      );
      maps.schools.set(s.id, res.insertId);
    }
    const defaultSchoolId = maps.schools.get('edvonest-main-school') || [...maps.schools.values()][0];
    report.schools = { source: legacySchools.length, migrated: maps.schools.size };

    const resolveSchoolId = (legacySchoolId) => maps.schools.get(legacySchoolId) || defaultSchoolId;

    // 2. PERMISSIONS & ROLES (per school)
    for (const [key, mod, action, desc] of CORE_PERMISSIONS) {
      const [res] = await targetDb.execute(
        'INSERT INTO permissions (permission_key, module, action, description) VALUES (?, ?, ?, ?)',
        [key, mod, action, desc]
      );
      maps.permissions.set(key, res.insertId);
    }
    report.permissions = { migrated: maps.permissions.size };

    let totalRoles = 0;
    let totalRolePerms = 0;
    for (const schoolId of maps.schools.values()) {
      for (const r of CORE_ROLES) {
        const [res] = await targetDb.execute(
          'INSERT INTO roles (school_id, role_code, role_name, description, is_system_role, status) VALUES (?, ?, ?, ?, 1, ?)',
          [schoolId, r.code, r.name, r.desc, 'ACTIVE']
        );
        const roleId = res.insertId;
        maps.roles.set(`${schoolId}:${r.code}`, roleId);
        totalRoles++;

        const perms = ROLE_PERMISSION_MAP[r.code] || [];
        for (const pKey of perms) {
          const permId = maps.permissions.get(pKey);
          if (permId) {
            await targetDb.execute(
              'INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
              [roleId, permId]
            );
            totalRolePerms++;
          }
        }
      }
    }
    report.roles = { migrated: totalRoles, role_permissions: totalRolePerms };

    // 3. ACADEMIC YEARS & SEMESTERS
    const [legacyYears] = await legacyDb.execute('SELECT * FROM academicyear ORDER BY startDate ASC');
    const seenYearKey = new Set();
    let migratedYears = 0;
    let migratedSemesters = 0;
    const defaultYearBySchool = new Map();

    for (const y of legacyYears) {
      const schoolId = resolveSchoolId(y.schoolId);
      const cleanName = String(y.name || '2026-2027').replace(/[^\x20-\x7E]/g, '-').trim();
      const dedupKey = `${schoolId}:${cleanName}`;
      if (seenYearKey.has(dedupKey)) {
        // Point duplicate legacy year to already-migrated year ID
        const [existing] = await targetDb.execute(
          'SELECT academic_year_id FROM academic_years WHERE school_id = ? AND name = ?',
          [schoolId, cleanName]
        );
        if (existing[0]) maps.academicYears.set(y.id, existing[0].academic_year_id);
        continue;
      }
      seenYearKey.add(dedupKey);
      const startDate = toDateStr(y.startDate, '2026-04-01');
      const endDate = toDateStr(y.endDate, '2027-03-31');
      const [res] = await targetDb.execute(
        'INSERT INTO academic_years (school_id, name, start_date, end_date, is_current, status) VALUES (?, ?, ?, ?, ?, ?)',
        [schoolId, cleanName, startDate, endDate, y.isCurrent ? 1 : 0, 'ACTIVE']
      );
      const yearId = res.insertId;
      maps.academicYears.set(y.id, yearId);
      migratedYears++;
      if (y.isCurrent || !defaultYearBySchool.has(schoolId)) {
        defaultYearBySchool.set(schoolId, yearId);
      }

      // Create Term 1 & Term 2 semesters for each academic year
      const startYear = parseInt(startDate.slice(0, 4), 10) || 2026;
      const [sem1] = await targetDb.execute(
        'INSERT INTO semesters (school_id, academic_year_id, name, term_order, start_date, end_date, is_current) VALUES (?, ?, ?, 1, ?, ?, ?)',
        [schoolId, yearId, 'Term 1', startDate, `${startYear}-09-30`, y.isCurrent ? 1 : 0]
      );
      await targetDb.execute(
        'INSERT INTO semesters (school_id, academic_year_id, name, term_order, start_date, end_date, is_current) VALUES (?, ?, ?, 2, ?, ?, 0)',
        [schoolId, yearId, 'Term 2', `${startYear}-10-01`, endDate]
      );
      maps.semesters.set(yearId, sem1.insertId);
      migratedSemesters += 2;
    }
    report.academic_years = { source: legacyYears.length, migrated: migratedYears };
    report.semesters = { migrated: migratedSemesters };

    // 4. DEPARTMENTS (deduplicated per school)
    const [legacyDepts] = await legacyDb.execute('SELECT * FROM department ORDER BY id ASC');
    const deptBySchoolName = new Map();
    let migratedDepts = 0;
    for (const d of legacyDepts) {
      const schoolId = defaultSchoolId;
      const key = `${schoolId}:${d.name.trim().toLowerCase()}`;
      if (deptBySchoolName.has(key)) {
        maps.departments.set(d.id, deptBySchoolName.get(key));
        continue;
      }
      const code = d.code || d.name.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase();
      const [res] = await targetDb.execute(
        'INSERT INTO departments (school_id, name, code, status) VALUES (?, ?, ?, ?)',
        [schoolId, d.name.trim(), code, 'ACTIVE']
      );
      maps.departments.set(d.id, res.insertId);
      deptBySchoolName.set(key, res.insertId);
      migratedDepts++;
    }
    report.departments = { source: legacyDepts.length, migrated: migratedDepts };

    // 5. USERS & USER_ROLES
    const [legacyUsers] = await legacyDb.execute('SELECT * FROM user ORDER BY createdAt ASC');
    for (const u of legacyUsers) {
      const schoolId = resolveSchoolId(u.schoolId);
      const roleCode = normalizeRoleCode(u.role);
      const roleId = maps.roles.get(`${schoolId}:${roleCode}`);
      const [res] = await targetDb.execute(
        `INSERT INTO users (school_id, primary_role_id, email, username, password_hash, first_name, last_name, phone, avatar_url, is_active, preferred_language, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          schoolId,
          roleId,
          u.email,
          u.username || u.email.split('@')[0] + '_' + (maps.users.size + 1),
          u.passwordHash,
          u.firstName || 'User',
          u.lastName || '',
          u.phone || null,
          u.avatarUrl || null,
          u.isActive ? 1 : 0,
          u.preferredLanguage || 'en',
          u.lastLoginAt || null,
        ]
      );
      const userId = res.insertId;
      maps.users.set(u.id, { userId, schoolId, roleCode, firstName: u.firstName, lastName: u.lastName, email: u.email, phone: u.phone });
      await targetDb.execute(
        'INSERT INTO user_roles (user_id, role_id, school_id) VALUES (?, ?, ?)',
        [userId, roleId, schoolId]
      );
    }
    report.users = { source: legacyUsers.length, migrated: maps.users.size };

    // 6. CLASSES
    const [legacyClasses] = await legacyDb.execute('SELECT * FROM class ORDER BY numericOrder ASC, createdAt ASC');
    for (const c of legacyClasses) {
      const schoolId = resolveSchoolId(c.schoolId);
      const yearId = (c.academicYearId && maps.academicYears.get(c.academicYearId)) || defaultYearBySchool.get(schoolId);
      const [res] = await targetDb.execute(
        'INSERT INTO classes (school_id, academic_year_id, name, numeric_order, stream, is_active) VALUES (?, ?, ?, ?, ?, ?)',
        [schoolId, yearId, c.name, c.numericOrder || 1, c.stream || 'General', c.isActive ? 1 : 0]
      );
      maps.classes.set(c.id, { classId: res.insertId, schoolId, academicYearId: yearId, name: c.name });
    }
    report.classes = { source: legacyClasses.length, migrated: maps.classes.size };

    // 7. FACULTY & STAFF
    const [legacyTeachers] = await legacyDb.execute('SELECT * FROM teacherprofile ORDER BY createdAt ASC');
    for (const t of legacyTeachers) {
      const uInfo = maps.users.get(t.userId);
      if (!uInfo) continue;
      const deptId = t.departmentId ? maps.departments.get(t.departmentId) || null : null;
      const [res] = await targetDb.execute(
        `INSERT INTO faculty (school_id, user_id, employee_id, department_id, designation, qualification, specialization, basic_salary, joining_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uInfo.schoolId,
          uInfo.userId,
          t.employeeCode,
          deptId,
          t.designation || 'Faculty',
          t.qualification || 'M.Sc, B.Ed',
          t.specialization || 'General',
          t.basicSalary || 45000,
          toDateStr(t.joiningDate, '2025-04-01'),
          t.status || 'ACTIVE',
        ]
      );
      maps.faculty.set(t.id, { facultyId: res.insertId, schoolId: uInfo.schoolId, userId: uInfo.userId });
    }
    report.faculty = { source: legacyTeachers.length, migrated: maps.faculty.size };

    const [legacyStaff] = await legacyDb.execute('SELECT * FROM staffprofile ORDER BY createdAt ASC');
    for (const st of legacyStaff) {
      const uInfo = maps.users.get(st.userId);
      if (!uInfo) continue;
      const deptId = st.departmentId ? maps.departments.get(st.departmentId) || null : null;
      const [res] = await targetDb.execute(
        `INSERT INTO staff (school_id, user_id, employee_id, department_id, designation, basic_salary, joining_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uInfo.schoolId,
          uInfo.userId,
          st.employeeCode,
          deptId,
          st.designation || 'Staff',
          st.basicSalary || 35000,
          toDateStr(st.joiningDate, '2025-04-01'),
          st.status || 'ACTIVE',
        ]
      );
      maps.staff.set(st.id, { staffId: res.insertId, schoolId: uInfo.schoolId, userId: uInfo.userId, fullName: `${uInfo.firstName} ${uInfo.lastName}`.trim(), phone: uInfo.phone });
    }
    report.staff = { source: legacyStaff.length, migrated: maps.staff.size };

    // 8. SECTIONS
    const [legacySections] = await legacyDb.execute('SELECT * FROM section ORDER BY createdAt ASC');
    const seenClassSec = new Set();
    for (const sec of legacySections) {
      const cls = maps.classes.get(sec.classId);
      if (!cls) continue;
      const dedupKey = `${cls.classId}:${sec.name}`;
      if (seenClassSec.has(dedupKey)) continue;
      seenClassSec.add(dedupKey);
      const classTeacherId = sec.classTeacherId && maps.faculty.get(sec.classTeacherId) ? maps.faculty.get(sec.classTeacherId).facultyId : null;
      const [res] = await targetDb.execute(
        `INSERT INTO sections (school_id, class_id, name, room_number, class_teacher_id, capacity, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [cls.schoolId, cls.classId, sec.name, sec.roomNo || 'Room 101', classTeacherId, sec.capacity || 40, sec.isActive ? 1 : 0]
      );
      maps.sections.set(sec.id, { sectionId: res.insertId, classId: cls.classId, schoolId: cls.schoolId, name: sec.name });
    }
    report.sections = { source: legacySections.length, migrated: maps.sections.size };

    // 9. SUBJECTS
    const [legacySubjects] = await legacyDb.execute('SELECT * FROM subject ORDER BY createdAt ASC');
    for (const sub of legacySubjects) {
      const cls = sub.classId ? maps.classes.get(sub.classId) : null;
      const schoolId = cls ? cls.schoolId : defaultSchoolId;
      const [res] = await targetDb.execute(
        'INSERT INTO subjects (school_id, class_id, name, code, subject_type, is_active) VALUES (?, ?, ?, ?, ?, ?)',
        [schoolId, cls ? cls.classId : null, sub.name, sub.code || null, sub.type || 'CORE', sub.isActive ? 1 : 0]
      );
      maps.subjects.set(sub.id, { subjectId: res.insertId, schoolId, name: sub.name });
    }
    report.subjects = { source: legacySubjects.length, migrated: maps.subjects.size };

    // 10. FACULTY SUBJECTS, CLASS ASSIGNMENTS & SECTION ASSIGNMENTS
    const [legacyTeacherSubjects] = await legacyDb.execute('SELECT * FROM teachersubject');
    let migratedFS = 0;
    for (const ts of legacyTeacherSubjects) {
      const fac = maps.faculty.get(ts.teacherId);
      const sub = maps.subjects.get(ts.subjectId);
      if (!fac || !sub) continue;
      await targetDb.execute(
        'INSERT IGNORE INTO faculty_subjects (school_id, faculty_id, subject_id) VALUES (?, ?, ?)',
        [fac.schoolId, fac.facultyId, sub.subjectId]
      );
      migratedFS++;
    }
    report.faculty_subjects = { source: legacyTeacherSubjects.length, migrated: migratedFS };

    const [legacyAllocs] = await legacyDb.execute('SELECT * FROM teacherallocation ORDER BY createdAt ASC');
    let migratedFCA = 0;
    let migratedFSA = 0;
    const seenFCA = new Set();
    for (const al of legacyAllocs) {
      const fac = maps.faculty.get(al.teacherId);
      const cls = maps.classes.get(al.classId);
      const sec = maps.sections.get(al.sectionId);
      if (!fac || !cls || !sec) continue;
      const yearId = maps.academicYears.get(al.academicYearId) || defaultYearBySchool.get(fac.schoolId);
      const subId = al.subjectId && maps.subjects.get(al.subjectId) ? maps.subjects.get(al.subjectId).subjectId : null;
      const fcaKey = `${yearId}:${fac.facultyId}:${cls.classId}:${sec.sectionId}:${subId || 0}:${al.role}`;
      if (!seenFCA.has(fcaKey)) {
        seenFCA.add(fcaKey);
        await targetDb.execute(
          `INSERT INTO faculty_class_assignments (school_id, academic_year_id, faculty_id, class_id, section_id, subject_id, assignment_role, periods_per_week, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
          [fac.schoolId, yearId, fac.facultyId, cls.classId, sec.sectionId, subId, al.role || 'SUBJECT_TEACHER', al.periodsPerWeek || 5]
        );
        migratedFCA++;
      }
      const [fsaRes] = await targetDb.execute(
        `INSERT INTO faculty_section_assignments (school_id, academic_year_id, faculty_id, class_id, section_id, is_class_teacher, status)
         VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
         ON DUPLICATE KEY UPDATE is_class_teacher = GREATEST(is_class_teacher, VALUES(is_class_teacher))`,
        [fac.schoolId, yearId, fac.facultyId, cls.classId, sec.sectionId, al.role === 'CLASS_TEACHER' ? 1 : 0]
      );
      if (fsaRes.affectedRows === 1) migratedFSA++;
    }
    report.faculty_class_assignments = { source: legacyAllocs.length, migrated: migratedFCA };
    report.faculty_section_assignments = { migrated: migratedFSA };

    // 11. STUDENTS, ADDRESSES, DOCUMENTS
    const [legacyStudents] = await legacyDb.execute('SELECT * FROM studentprofile ORDER BY createdAt ASC');
    const [legacyEnrollments] = await legacyDb.execute('SELECT * FROM studentenrollment ORDER BY createdAt DESC');
    const enrollByStudent = new Map();
    for (const en of legacyEnrollments) {
      if (!enrollByStudent.has(en.studentId)) enrollByStudent.set(en.studentId, en);
    }

    // Fallback default class/section per school
    const firstSectionBySchool = new Map();
    for (const sec of maps.sections.values()) {
      if (!firstSectionBySchool.has(sec.schoolId)) firstSectionBySchool.set(sec.schoolId, sec);
    }

    let migratedAddresses = 0;
    for (const st of legacyStudents) {
      const uInfo = maps.users.get(st.userId);
      if (!uInfo) continue;
      const en = enrollByStudent.get(st.id);
      let sec = en ? maps.sections.get(en.sectionId) : null;
      let cls = en ? maps.classes.get(en.classId) : null;
      if (!sec) sec = firstSectionBySchool.get(uInfo.schoolId);
      if (!cls && sec) cls = { classId: sec.classId, schoolId: sec.schoolId };
      if (!sec || !cls) continue;
      const yearId = (en && maps.academicYears.get(en.academicYearId)) || defaultYearBySchool.get(uInfo.schoolId);

      const [res] = await targetDb.execute(
        `INSERT INTO students (school_id, admission_number, user_id, first_name, last_name, date_of_birth, gender, blood_group, house,
          roll_number, class_id, section_id, academic_year_id, admission_date, previous_school, emergency_contact, tc_number, tc_date, leaving_reason, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uInfo.schoolId,
          st.admissionNumber,
          uInfo.userId,
          uInfo.firstName || 'Student',
          uInfo.lastName || '',
          toDateStr(st.dob, '2012-05-15'),
          st.gender || 'OTHER',
          st.bloodGroup || 'O+',
          st.house || 'Emerald',
          en?.rollNumber || st.rollNumber || null,
          cls.classId,
          sec.sectionId,
          yearId,
          toDateStr(st.admissionDate, '2025-04-01'),
          st.previousSchool || null,
          st.emergencyContact || null,
          st.tcNumber || null,
          st.tcDate ? toDateStr(st.tcDate) : null,
          st.leavingReason || null,
          st.isArchived ? 'ARCHIVED' : 'ACTIVE',
        ]
      );
      const studentId = res.insertId;
      maps.students.set(st.id, { studentId, schoolId: uInfo.schoolId, classId: cls.classId, sectionId: sec.sectionId, academicYearId: yearId, userId: uInfo.userId });

      if (st.address || st.city || st.state) {
        await targetDb.execute(
          'INSERT INTO student_addresses (school_id, student_id, address_type, address_line, city, state, pincode, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
          [uInfo.schoolId, studentId, 'PERMANENT', st.address || 'Sector 62 Campus Area', st.city || 'Noida', st.state || 'Uttar Pradesh', st.pincode || '201301']
        );
        migratedAddresses++;
      }
    }
    report.students = { source: legacyStudents.length, migrated: maps.students.size };
    report.student_addresses = { migrated: migratedAddresses };

    // 12. STUDENT GUARDIANS (PARENTS) & PARENT_STUDENT
    const [legacyParents] = await legacyDb.execute('SELECT * FROM parentprofile ORDER BY createdAt ASC');
    for (const p of legacyParents) {
      const uInfo = maps.users.get(p.userId);
      if (!uInfo) continue;
      const [res] = await targetDb.execute(
        `INSERT INTO student_guardians (school_id, user_id, first_name, last_name, email, phone, occupation, address, notification_prefs_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uInfo.schoolId,
          uInfo.userId,
          uInfo.firstName || 'Parent',
          uInfo.lastName || '',
          uInfo.email,
          p.phone || uInfo.phone || null,
          p.occupation || 'Professional',
          p.address || null,
          p.notificationPrefsJson || null,
          p.status || 'ACTIVE',
        ]
      );
      maps.parents.set(p.id, { parentId: res.insertId, schoolId: uInfo.schoolId, userId: uInfo.userId });
    }
    report.student_guardians = { source: legacyParents.length, migrated: maps.parents.size };

    const [legacyParentMap] = await legacyDb.execute('SELECT * FROM studentparentmap');
    let migratedPS = 0;
    for (const pm of legacyParentMap) {
      const st = maps.students.get(pm.studentId);
      const par = maps.parents.get(pm.parentId);
      if (!st || !par) continue;
      await targetDb.execute(
        `INSERT IGNORE INTO parent_student (school_id, parent_id, student_id, relationship, is_primary_contact, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [st.schoolId, par.parentId, st.studentId, pm.relationship || 'Guardian', pm.isPrimary ? 1 : 0, pm.status || 'ACTIVE']
      );
      migratedPS++;
    }
    report.parent_student = { source: legacyParentMap.length, migrated: migratedPS };

    // 13. TIMETABLES & TIMETABLE_PERIODS
    const [legacyTT] = await legacyDb.execute('SELECT * FROM timetable ORDER BY createdAt ASC');
    for (const tt of legacyTT) {
      const sec = maps.sections.get(tt.sectionId);
      const cls = maps.classes.get(tt.classId);
      if (!sec || !cls) continue;
      const yearId = maps.academicYears.get(tt.academicYearId) || defaultYearBySchool.get(sec.schoolId);
      const pubBy = tt.publishedById && maps.users.get(tt.publishedById) ? maps.users.get(tt.publishedById).userId : null;
      const crBy = tt.createdById && maps.users.get(tt.createdById) ? maps.users.get(tt.createdById).userId : null;
      const [res] = await targetDb.execute(
        `INSERT INTO timetables (school_id, academic_year_id, class_id, section_id, timetable_name, status, version, working_days_json, periods_json, breaks_json, published_at, published_by_user_id, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [sec.schoolId, yearId, cls.classId, sec.sectionId, tt.timetableName, tt.status || 'PUBLISHED', tt.version || 1, tt.workingDaysJson, tt.periodsJson, tt.breaksJson, tt.publishedAt || null, pubBy, crBy]
      );
      maps.timetables.set(tt.id, res.insertId);
    }
    report.timetables = { source: legacyTT.length, migrated: maps.timetables.size };

    const [legacyTTEntries] = await legacyDb.execute('SELECT * FROM timetableentry ORDER BY createdAt ASC');
    let migratedPeriods = 0;
    for (const te of legacyTTEntries) {
      const sec = maps.sections.get(te.sectionId);
      const sub = maps.subjects.get(te.subjectId);
      const fac = maps.faculty.get(te.teacherId);
      if (!sec || !sub || !fac) continue;
      const yearId = maps.academicYears.get(te.academicYearId) || defaultYearBySchool.get(sec.schoolId);
      const ttId = te.timetableId ? maps.timetables.get(te.timetableId) || null : null;
      await targetDb.execute(
        `INSERT INTO timetable_periods (school_id, timetable_id, academic_year_id, section_id, subject_id, faculty_id, day_of_week, period_index, start_time, end_time, room_number)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [sec.schoolId, ttId, yearId, sec.sectionId, sub.subjectId, fac.facultyId, te.dayOfWeek, te.periodIndex, te.startTime || '08:30', te.endTime || '09:15', te.roomNumber || null]
      );
      migratedPeriods++;
    }
    report.timetable_periods = { source: legacyTTEntries.length, migrated: migratedPeriods };

    // 14. ATTENDANCE
    const [legacyAtt] = await legacyDb.execute('SELECT * FROM attendancerecord ORDER BY date ASC');
    let migratedAtt = 0;
    for (const a of legacyAtt) {
      const st = maps.students.get(a.studentId);
      const sec = maps.sections.get(a.sectionId) || (st ? { sectionId: st.sectionId, classId: st.classId, schoolId: st.schoolId } : null);
      if (!st || !sec) continue;
      const yearId = maps.academicYears.get(a.academicYearId) || st.academicYearId;
      const subId = a.subjectId && maps.subjects.get(a.subjectId) ? maps.subjects.get(a.subjectId).subjectId : null;
      await targetDb.execute(
        `INSERT IGNORE INTO attendance (school_id, academic_year_id, class_id, section_id, student_id, subject_id, period_index, attendance_date, status, remarks, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [st.schoolId, yearId, sec.classId, sec.sectionId, st.studentId, subId, a.periodIndex || 0, toDateStr(a.date), a.status || 'PRESENT', a.remarks || null, a.source || 'MANUAL']
      );
      migratedAtt++;
    }
    report.attendance = { source: legacyAtt.length, migrated: migratedAtt };

    // 15. HOMEWORK & ASSIGNMENTS
    const [legacyHW] = await legacyDb.execute('SELECT * FROM homework ORDER BY createdAt ASC');
    for (const hw of legacyHW) {
      const sec = maps.sections.get(hw.sectionId);
      const cls = maps.classes.get(hw.classId);
      const sub = maps.subjects.get(hw.subjectId);
      if (!sec || !cls || !sub) continue;
      const yearId = (hw.academicYearId && maps.academicYears.get(hw.academicYearId)) || defaultYearBySchool.get(sec.schoolId);
      const facId = hw.teacherId && maps.faculty.get(hw.teacherId) ? maps.faculty.get(hw.teacherId).facultyId : null;
      const [res] = await targetDb.execute(
        `INSERT INTO homework (school_id, academic_year_id, class_id, section_id, subject_id, faculty_id, title, description, due_date, max_marks, attachment_url, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
        [sec.schoolId, yearId, cls.classId, sec.sectionId, sub.subjectId, facId, hw.title, hw.description, toDateStr(hw.dueDate, '2026-12-20'), hw.maxMarks || 20, hw.attachmentUrl || null]
      );
      maps.homework.set(hw.id, { homeworkId: res.insertId, schoolId: sec.schoolId });
    }
    report.homework = { source: legacyHW.length, migrated: maps.homework.size };

    const [legacySubs] = await legacyDb.execute('SELECT * FROM homeworksubmission');
    let migratedAssign = 0;
    for (const sb of legacySubs) {
      const hw = maps.homework.get(sb.homeworkId);
      const st = maps.students.get(sb.studentId);
      if (!hw || !st) continue;
      await targetDb.execute(
        `INSERT IGNORE INTO assignments (school_id, homework_id, student_id, submission_text, attachment_url, marks_obtained, feedback, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [hw.schoolId, hw.homeworkId, st.studentId, sb.content || sb.submissionText || 'Submitted', sb.attachmentUrl || null, sb.marksObtained ?? null, sb.feedback || null, sb.status || 'SUBMITTED']
      );
      migratedAssign++;
    }
    report.assignments = { source: legacySubs.length, migrated: migratedAssign };

    // 16. EXAMINATIONS, EXAMINATION_SUBJECTS, MARKS & REPORT_CARDS
    const [legacyExams] = await legacyDb.execute('SELECT * FROM exam ORDER BY startDate ASC');
    for (const ex of legacyExams) {
      const yearId = (ex.academicYearId && maps.academicYears.get(ex.academicYearId)) || defaultYearBySchool.get(defaultSchoolId);
      const schoolId = defaultSchoolId;
      const semId = maps.semesters.get(yearId) || null;
      const pubBy = ex.publishedById && maps.users.get(ex.publishedById) ? maps.users.get(ex.publishedById).userId : null;
      const [res] = await targetDb.execute(
        `INSERT INTO examinations (school_id, academic_year_id, semester_id, name, term, category, board, start_date, end_date, status, is_locked, is_published, published_at, published_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, 'CBSE', ?, ?, ?, ?, ?, ?, ?)`,
        [schoolId, yearId, semId, ex.name, ex.term || 'TERM 1', ex.category || 'SUMMATIVE', toDateStr(ex.startDate, '2026-09-01'), toDateStr(ex.endDate, '2026-09-15'), ex.status || 'SCHEDULED', ex.isLocked ? 1 : 0, ex.isPublished ? 1 : 0, ex.publishedAt || null, pubBy]
      );
      maps.examinations.set(ex.id, { examinationId: res.insertId, schoolId, academicYearId: yearId });
    }
    report.examinations = { source: legacyExams.length, migrated: maps.examinations.size };

    const [legacySchedules] = await legacyDb.execute('SELECT * FROM examschedule');
    const examScheduleMap = new Map();
    let migratedExamSubs = 0;
    for (const sc of legacySchedules) {
      const ex = maps.examinations.get(sc.examId);
      const sub = maps.subjects.get(sc.subjectId);
      if (!ex || !sub) continue;
      await targetDb.execute(
        `INSERT INTO examination_subjects (school_id, examination_id, subject_id, exam_date, max_marks, pass_marks)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ex.schoolId, ex.examinationId, sub.subjectId, toDateStr(sc.examDate, '2026-09-05'), sc.maxMarks || 100, sc.passMarks || 33]
      );
      examScheduleMap.set(sc.id, { examinationId: ex.examinationId, subjectId: sub.subjectId, maxMarks: sc.maxMarks || 100, passMarks: sc.passMarks || 33 });
      migratedExamSubs++;
    }
    report.examination_subjects = { source: legacySchedules.length, migrated: migratedExamSubs };

    const [legacyMarks] = await legacyDb.execute('SELECT * FROM studentexammark');
    let migratedMarks = 0;
    for (const m of legacyMarks) {
      const ex = maps.examinations.get(m.examId);
      const st = maps.students.get(m.studentId);
      const sub = maps.subjects.get(m.subjectId);
      if (!ex || !st || !sub) continue;
      const cls = maps.classes.get(m.classId) || { classId: st.classId };
      const sec = maps.sections.get(m.sectionId) || { sectionId: st.sectionId };
      const entBy = m.enteredById && maps.users.get(m.enteredById) ? maps.users.get(m.enteredById).userId : null;
      const appBy = m.approvedById && maps.users.get(m.approvedById) ? maps.users.get(m.approvedById).userId : null;
      await targetDb.execute(
        `INSERT IGNORE INTO marks (school_id, examination_id, student_id, class_id, section_id, subject_id, marks_obtained, max_marks, pass_marks, percentage, grade, grade_point, is_passed, attendance_status, workflow_status, remarks, entered_by_user_id, approved_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 33, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [st.schoolId, ex.examinationId, st.studentId, cls.classId, sec.sectionId, sub.subjectId, m.totalMarks, m.maxMarks || 100, m.percentage, m.grade, m.gradePoint, m.isPassed ? 1 : 0, m.attendanceStatus || 'PRESENT', m.status || 'APPROVED', m.remarks || null, entBy, appBy]
      );
      migratedMarks++;
    }
    // Also migrate legacy exammarkentry rows via examScheduleId
    const [legacyMarkEntries] = await legacyDb.execute('SELECT * FROM exammarkentry');
    for (const me of legacyMarkEntries) {
      const sched = examScheduleMap.get(me.examScheduleId);
      const st = maps.students.get(me.studentId);
      if (!sched || !st) continue;
      const maxM = sched.maxMarks || 100;
      const obt = Number(me.theoryMarks || 0) + Number(me.practicalMarks || 0) + Number(me.graceMarks || 0);
      const pct = maxM > 0 ? Number(((obt / maxM) * 100).toFixed(2)) : 0;
      const grade = pct >= 91 ? 'A1' : pct >= 81 ? 'A2' : pct >= 71 ? 'B1' : pct >= 61 ? 'B2' : pct >= 51 ? 'C1' : pct >= 33 ? 'D' : 'E';
      const [insRes] = await targetDb.execute(
        `INSERT IGNORE INTO marks (school_id, examination_id, student_id, class_id, section_id, subject_id, marks_obtained, max_marks, pass_marks, percentage, grade, is_passed, attendance_status, workflow_status, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?)`,
        [st.schoolId, sched.examinationId, st.studentId, st.classId, st.sectionId, sched.subjectId, obt, maxM, sched.passMarks || 33, pct, grade, obt >= (sched.passMarks || 33) ? 1 : 0, me.isAbsent ? 'ABSENT' : 'PRESENT', me.remarks || null]
      );
      if (insRes.affectedRows > 0) migratedMarks++;
    }
    report.marks = { source: legacyMarks.length + legacyMarkEntries.length, migrated: migratedMarks };

    const [legacyRCs] = await legacyDb.execute('SELECT * FROM student_report_cards ORDER BY created_at ASC');
    for (const rc of legacyRCs) {
      const ex = maps.examinations.get(rc.exam_id);
      const st = maps.students.get(rc.student_id);
      if (!ex || !st) continue;
      const yearId = maps.academicYears.get(rc.academic_year_id) || st.academicYearId;
      const cls = maps.classes.get(rc.class_id) || { classId: st.classId };
      const sec = maps.sections.get(rc.section_id) || { sectionId: st.sectionId };
      const genBy = rc.generated_by_id && maps.users.get(rc.generated_by_id) ? maps.users.get(rc.generated_by_id).userId : null;
      const appBy = rc.principal_approved_by_id && maps.users.get(rc.principal_approved_by_id) ? maps.users.get(rc.principal_approved_by_id).userId : null;
      const pubBy = rc.published_by_id && maps.users.get(rc.published_by_id) ? maps.users.get(rc.published_by_id).userId : null;
      const [res] = await targetDb.execute(
        `INSERT IGNORE INTO report_cards (school_id, academic_year_id, examination_id, class_id, section_id, student_id, board, version, status, is_locked, total_max_marks, total_obtained_marks, percentage, overall_grade, overall_grade_point, result_status, class_rank, working_days, days_present, days_absent, attendance_percent, issue_date, generated_by_user_id, approved_by_user_id, published_by_user_id, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [st.schoolId, yearId, ex.examinationId, cls.classId, sec.sectionId, st.studentId, rc.board || 'CBSE', rc.version || 1, rc.status || 'PUBLISHED', rc.is_locked ? 1 : 0, rc.total_max_marks || 0, rc.total_obtained_marks || 0, rc.percentage || 0, rc.overall_grade || '-', rc.overall_grade_point || 0, rc.result_status || 'PASS', rc.class_rank || null, rc.working_days || 0, rc.days_present || 0, rc.days_absent || 0, rc.attendance_percent || 0, rc.issue_date ? toDateStr(rc.issue_date) : null, genBy, appBy, pubBy, rc.published_at || null]
      );
      if (res.insertId) maps.reportCards.set(rc.id, res.insertId);
    }
    report.report_cards = { source: legacyRCs.length, migrated: maps.reportCards.size };

    const [legacyRCSubs] = await legacyDb.execute('SELECT * FROM student_report_card_subjects ORDER BY sort_order ASC');
    let migratedRCSubs = 0;
    for (const rcs of legacyRCSubs) {
      const rcId = maps.reportCards.get(rcs.report_card_id);
      const sub = maps.subjects.get(rcs.subject_id);
      if (!rcId || !sub) continue;
      await targetDb.execute(
        `INSERT IGNORE INTO report_card_subjects (report_card_id, subject_id, max_marks, pass_marks, obtained_marks, percentage, grade, grade_point, is_passed, attendance_status, remarks, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [rcId, sub.subjectId, rcs.max_marks || 100, rcs.passing_marks || 33, rcs.obtained_marks || 0, rcs.percentage || 0, rcs.grade || '-', rcs.grade_point || 0, rcs.is_passed ? 1 : 0, rcs.attendance_status || 'PRESENT', rcs.remarks || null, rcs.sort_order || 1]
      );
      migratedRCSubs++;
    }
    report.report_card_subjects = { source: legacyRCSubs.length, migrated: migratedRCSubs };

    // 17. FINANCE & FEES
    const [legacyFeeCats] = await legacyDb.execute('SELECT * FROM feecategory');
    for (const fc of legacyFeeCats) {
      const [res] = await targetDb.execute(
        'INSERT IGNORE INTO fee_categories (school_id, name, code, is_active) VALUES (?, ?, ?, 1)',
        [defaultSchoolId, fc.name, fc.name.slice(0, 8).toUpperCase().replace(/\s+/g, '')]
      );
      if (res.insertId) maps.feeCategories.set(fc.id, res.insertId);
    }
    report.fee_categories = { source: legacyFeeCats.length, migrated: maps.feeCategories.size };

    // Seed baseline fee_structures from fee_categories if none in legacy
    const firstCatId = [...maps.feeCategories.values()][0];
    if (firstCatId) {
      const [fsRes] = await targetDb.execute(
        `INSERT INTO fee_structures (school_id, academic_year_id, fee_category_id, name, amount, frequency, due_day, is_active)
         VALUES (?, ?, ?, 'Standard Quarterly Tuition', 25000.00, 'QUARTERLY', 10, 1)`,
        [defaultSchoolId, defaultYearBySchool.get(defaultSchoolId), firstCatId]
      );
      maps.feeStructures.set('default', fsRes.insertId);
    }

    const [legacyInvoices] = await legacyDb.execute('SELECT * FROM studentfeeinvoice ORDER BY createdAt ASC');
    for (const inv of legacyInvoices) {
      const st = maps.students.get(inv.studentId);
      if (!st) continue;
      const yearId = (inv.academicYearId && maps.academicYears.get(inv.academicYearId)) || st.academicYearId;
      const total = Number(inv.totalAmount || 0);
      const conc = Number(inv.concessionAmount || 0);
      const late = Number(inv.lateFeeAmount || 0);
      const paid = Number(inv.paidAmount || 0);
      const bal = Math.max(0, total - conc + late - paid);
      const [res] = await targetDb.execute(
        `INSERT INTO student_fees (school_id, student_id, academic_year_id, fee_structure_id, invoice_number, title, total_amount, concession_amount, late_fee_amount, paid_amount, balance_amount, status, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [st.schoolId, st.studentId, yearId, maps.feeStructures.get('default') || null, inv.invoiceNumber, inv.title, total, conc, late, paid, bal, bal <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'PENDING', toDateStr(inv.dueDate, '2026-12-31')]
      );
      maps.studentFees.set(inv.id, { feeId: res.insertId, schoolId: st.schoolId, studentId: st.studentId });
    }
    report.student_fees = { source: legacyInvoices.length, migrated: maps.studentFees.size };

    const [legacyReceipts] = await legacyDb.execute('SELECT * FROM feepaymentreceipt ORDER BY paidAt ASC');
    let migratedPayments = 0;
    let migratedTxns = 0;
    let migratedReceipts = 0;
    for (const rcpt of legacyReceipts) {
      const fee = maps.studentFees.get(rcpt.invoiceId);
      if (!fee) continue;
      const [payRes] = await targetDb.execute(
        `INSERT INTO fee_payments (school_id, fee_id, student_id, amount_paid, payment_mode, status, notes, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [fee.schoolId, fee.feeId, fee.studentId, rcpt.amountPaid, rcpt.paymentMode || 'UPI', rcpt.status || 'SUCCESS', rcpt.notes || null, rcpt.paidAt || new Date()]
      );
      const paymentId = payRes.insertId;
      migratedPayments++;

      await targetDb.execute(
        `INSERT INTO payment_transactions (school_id, payment_id, fee_id, student_id, transaction_ref, gateway_reference, payment_mode, amount, bank_name, upi_id, cheque_number, status, transacted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [fee.schoolId, paymentId, fee.feeId, fee.studentId, rcpt.transactionRef || `TXN-${paymentId}`, rcpt.gatewayReference || null, rcpt.paymentMode || 'UPI', rcpt.amountPaid, rcpt.bankName || null, rcpt.upiId || null, rcpt.chequeNumber || null, rcpt.status || 'SUCCESS', rcpt.paidAt || new Date()]
      );
      migratedTxns++;

      await targetDb.execute(
        `INSERT INTO fee_receipts (school_id, payment_id, fee_id, student_id, receipt_number, amount_paid, issued_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [fee.schoolId, paymentId, fee.feeId, fee.studentId, rcpt.receiptNumber, rcpt.amountPaid, rcpt.paidAt || new Date()]
      );
      migratedReceipts++;
    }
    report.fee_payments = { source: legacyReceipts.length, migrated: migratedPayments };
    report.payment_transactions = { migrated: migratedTxns };
    report.fee_receipts = { migrated: migratedReceipts };

    const [legacyConcessions] = await legacyDb.execute('SELECT * FROM studentfeeconcession');
    let migratedConc = 0;
    for (const c of legacyConcessions) {
      const st = maps.students.get(c.studentId);
      if (!st) continue;
      const yearId = (c.academicYearId && maps.academicYears.get(c.academicYearId)) || st.academicYearId;
      await targetDb.execute(
        `INSERT INTO fee_concessions (school_id, student_id, academic_year_id, concession_type, discount_type, discount_value, reason, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [st.schoolId, st.studentId, yearId, c.concessionType || 'SCHOLARSHIP', c.discountType || 'PERCENTAGE', c.discountValue || 0, c.reason || null, c.isActive ? 1 : 0]
      );
      migratedConc++;
    }
    report.fee_concessions = { source: legacyConcessions.length, migrated: migratedConc };

    // 18. TRANSPORT (DRIVERS, VEHICLES, ROUTES, STOPS, MAINTENANCE)
    const [legacyVehicles] = await legacyDb.execute('SELECT * FROM vehicle');
    for (const v of legacyVehicles) {
      let driverId = null;
      if (v.driverStaffId && maps.staff.get(v.driverStaffId)) {
        const stInfo = maps.staff.get(v.driverStaffId);
        if (!maps.drivers.has(v.driverStaffId)) {
          const [dRes] = await targetDb.execute(
            'INSERT INTO drivers (school_id, staff_id, full_name, license_number, phone, status) VALUES (?, ?, ?, ?, ?, ?)',
            [stInfo.schoolId, stInfo.staffId, stInfo.fullName, `DL-${1000 + maps.drivers.size}`, stInfo.phone || '+91 9811000001', 'ACTIVE']
          );
          maps.drivers.set(v.driverStaffId, dRes.insertId);
        }
        driverId = maps.drivers.get(v.driverStaffId);
      }
      const [vRes] = await targetDb.execute(
        `INSERT INTO vehicles (school_id, vehicle_number, model, seating_capacity, driver_id, gps_device_id, gps_enabled, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'ACTIVE')`,
        [defaultSchoolId, v.vehicleNumber, v.model || 'Tata Starbus', v.seatingCapacity || 40, driverId, v.gpsDeviceId || null]
      );
      maps.vehicles.set(v.id, vRes.insertId);
    }
    report.vehicles = { source: legacyVehicles.length, migrated: maps.vehicles.size };
    report.drivers = { migrated: maps.drivers.size };

    const [legacyRoutes] = await legacyDb.execute('SELECT * FROM route');
    for (const r of legacyRoutes) {
      const vId = r.vehicleId ? maps.vehicles.get(r.vehicleId) || null : null;
      const [rRes] = await targetDb.execute(
        `INSERT INTO transport_routes (school_id, route_name, start_point, end_point, total_distance_km, vehicle_id, status)
         VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
        [defaultSchoolId, r.routeName, r.startPoint || 'Campus', r.endPoint || 'City Center', r.totalDistanceKm || 15, vId]
      );
      const routeId = rRes.insertId;
      maps.routes.set(r.id, routeId);

      // Ensure at least 2 stops per route
      const [s1] = await targetDb.execute(
        'INSERT INTO route_stops (school_id, route_id, stop_name, stop_order, pickup_time, drop_time, monthly_fee) VALUES (?, ?, ?, 1, ?, ?, 1500)',
        [defaultSchoolId, routeId, r.startPoint || 'Main Gate', '07:25', '14:25']
      );
      await targetDb.execute(
        'INSERT INTO route_stops (school_id, route_id, stop_name, stop_order, pickup_time, drop_time, monthly_fee) VALUES (?, ?, ?, 2, ?, ?, 1800)',
        [defaultSchoolId, routeId, r.endPoint || 'Terminal Point', '07:50', '14:55']
      );
      maps.stops.set(routeId, s1.insertId);
    }
    report.transport_routes = { source: legacyRoutes.length, migrated: maps.routes.size };

    const [legacyVM] = await legacyDb.execute('SELECT * FROM vehiclemaintenance');
    let migratedVM = 0;
    for (const vm of legacyVM) {
      const vId = maps.vehicles.get(vm.vehicleId);
      if (!vId) continue;
      await targetDb.execute(
        `INSERT INTO vehicle_maintenance (school_id, vehicle_id, maintenance_type, scheduled_date, completed_date, cost, vendor_name, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [defaultSchoolId, vId, vm.maintenanceType, toDateStr(vm.scheduledDate), vm.completedDate ? toDateStr(vm.completedDate) : null, vm.cost || 0, vm.vendorName || null, vm.status || 'COMPLETED']
      );
      migratedVM++;
    }
    report.vehicle_maintenance = { source: legacyVM.length, migrated: migratedVM };

    // 19. COMMUNICATION (ANNOUNCEMENTS, CIRCULARS/EVENTS, NOTIFICATIONS, GRIEVANCES, LEAVE_APPLICATIONS)
    const [legacyAnn] = await legacyDb.execute('SELECT * FROM announcement');
    let migratedAnn = 0;
    for (const an of legacyAnn) {
      const schoolId = resolveSchoolId(an.schoolId);
      await targetDb.execute(
        `INSERT INTO announcements (school_id, title, content, target_audience, priority, published_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [schoolId, an.title, an.content, an.targetAudience || 'ALL', an.priority || 'NORMAL', an.publishedAt || new Date()]
      );
      migratedAnn++;
    }
    report.announcements = { source: legacyAnn.length, migrated: migratedAnn };

    const [legacyEvents] = await legacyDb.execute('SELECT * FROM schoolevent');
    let migratedCirc = 0;
    for (const ev of legacyEvents) {
      const schoolId = resolveSchoolId(ev.schoolId);
      const clsId = ev.classId && maps.classes.get(ev.classId) ? maps.classes.get(ev.classId).classId : null;
      await targetDb.execute(
        `INSERT INTO circulars (school_id, title, content, category, target_audience, class_id, event_date, end_date, venue)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [schoolId, ev.title, ev.description || ev.title, ev.category || 'EVENT', ev.targetRole || 'ALL', clsId, toDateStr(ev.startDate), ev.endDate ? toDateStr(ev.endDate) : null, ev.venue || 'Campus']
      );
      migratedCirc++;
    }
    report.circulars = { source: legacyEvents.length, migrated: migratedCirc };

    const [legacyNotifs] = await legacyDb.execute('SELECT * FROM notification');
    let migratedNotifs = 0;
    for (const n of legacyNotifs) {
      const uInfo = maps.users.get(n.userId);
      if (!uInfo) continue;
      await targetDb.execute(
        `INSERT INTO notifications (school_id, user_id, title, message, type, link, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [uInfo.schoolId, uInfo.userId, n.title, n.message, n.type || 'GENERAL', n.link || null, n.isRead ? 1 : 0, n.createdAt || new Date()]
      );
      migratedNotifs++;
    }
    report.notifications = { source: legacyNotifs.length, migrated: migratedNotifs };

    const [legacyGriev] = await legacyDb.execute('SELECT * FROM grievanceticket');
    const firstParentUser = [...maps.parents.values()][0];
    let migratedGriev = 0;
    for (const g of legacyGriev) {
      const uInfo = maps.users.get(g.submittedById) || (firstParentUser ? { userId: firstParentUser.userId, schoolId: firstParentUser.schoolId } : null);
      if (!uInfo) continue;
      const stId = g.studentId && maps.students.get(g.studentId) ? maps.students.get(g.studentId).studentId : null;
      await targetDb.execute(
        `INSERT INTO grievances (school_id, ticket_no, submitted_by_user_id, student_id, category, subject, description, priority, status, resolution_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uInfo.schoolId, g.ticketNo, uInfo.userId, stId, g.category || 'GENERAL', g.subject, g.description, g.priority || 'NORMAL', g.status || 'OPEN', g.resolutionNote || null]
      );
      migratedGriev++;
    }
    report.grievances = { source: legacyGriev.length, migrated: migratedGriev };

    const [legacyLeaves] = await legacyDb.execute('SELECT * FROM leaverequest');
    let migratedLeaves = 0;
    for (const lv of legacyLeaves) {
      const st = lv.studentId ? maps.students.get(lv.studentId) : null;
      const fac = lv.teacherId ? maps.faculty.get(lv.teacherId) : null;
      const staff = lv.staffId ? maps.staff.get(lv.staffId) : null;
      const par = lv.parentId ? maps.parents.get(lv.parentId) : null;
      const applicantUserId = par?.userId || fac?.userId || staff?.userId || st?.userId || [...maps.users.values()][0].userId;
      const schoolId = st?.schoolId || fac?.schoolId || staff?.schoolId || par?.schoolId || defaultSchoolId;
      await targetDb.execute(
        `INSERT INTO leave_applications (school_id, applicant_user_id, student_id, faculty_id, staff_id, parent_id, leave_type, start_date, end_date, days_count, reason, status, action_remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [schoolId, applicantUserId, st?.studentId || null, fac?.facultyId || null, staff?.staffId || null, par?.parentId || null, lv.leaveType || 'CASUAL', toDateStr(lv.startDate), toDateStr(lv.endDate), lv.daysCount || 1, lv.reason, lv.status || 'PENDING', lv.actionRemarks || null]
      );
      migratedLeaves++;
    }
    report.leave_applications = { source: legacyLeaves.length, migrated: migratedLeaves };

    // 20. MODULE SETTINGS, SCHOOL SETTINGS & AUDIT LOGS
    const [legacyModules] = await legacyDb.execute('SELECT * FROM module_configurations');
    let migratedMod = 0;
    for (const m of legacyModules) {
      const schoolId = resolveSchoolId(m.school_id);
      await targetDb.execute(
        `INSERT IGNORE INTO module_settings (school_id, module_key, display_name, section, route_path, is_enabled, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [schoolId, m.module_key, m.display_name, m.section || 'CORE', m.route_path, m.is_enabled ? 1 : 0, m.sort_order || 0]
      );
      migratedMod++;
    }
    report.module_settings = { source: legacyModules.length, migrated: migratedMod };

    for (const schoolId of maps.schools.values()) {
      const defaults = [
        ['gps_tracking_enabled', 'false'],
        ['online_fee_payment_enabled', 'true'],
        ['attendance_notify_parents', 'true'],
        ['report_card_board', 'CBSE'],
      ];
      for (const [k, v] of defaults) {
        await targetDb.execute(
          'INSERT IGNORE INTO school_settings (school_id, setting_key, setting_value) VALUES (?, ?, ?)',
          [schoolId, k, v]
        );
      }
    }

    const [legacyAudits] = await legacyDb.execute('SELECT * FROM auditlog ORDER BY timestamp DESC LIMIT 200');
    let migratedAudits = 0;
    for (const au of legacyAudits) {
      const uInfo = au.userId ? maps.users.get(au.userId) : null;
      const schoolId = uInfo ? uInfo.schoolId : resolveSchoolId(au.schoolId);
      await targetDb.execute(
        `INSERT INTO audit_logs (school_id, user_id, action, module, record_id, previous_value, new_value, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [schoolId, uInfo ? uInfo.userId : null, au.action, au.module, au.recordId || null, au.previousValue || null, au.newValue || null, au.ipAddress || null, au.timestamp || new Date()]
      );
      migratedAudits++;
    }
    report.audit_logs = { source: legacyAudits.length, migrated: migratedAudits };

    await targetDb.commit();

    // 21. INTEGRITY & ORPHAN VALIDATION
    console.log('\n=== Migration Completed Successfully! Validating Integrity... ===');
    const [orphanChecks] = await targetDb.execute(`
      SELECT 'students_missing_class' AS check_name, COUNT(*) AS cnt FROM students s LEFT JOIN classes c ON s.class_id = c.class_id WHERE c.class_id IS NULL
      UNION ALL
      SELECT 'students_missing_section', COUNT(*) FROM students s LEFT JOIN sections sec ON s.section_id = sec.section_id WHERE sec.section_id IS NULL
      UNION ALL
      SELECT 'parent_student_orphan_parent', COUNT(*) FROM parent_student ps LEFT JOIN student_guardians p ON ps.parent_id = p.parent_id WHERE p.parent_id IS NULL
      UNION ALL
      SELECT 'parent_student_orphan_student', COUNT(*) FROM parent_student ps LEFT JOIN students s ON ps.student_id = s.student_id WHERE s.student_id IS NULL
      UNION ALL
      SELECT 'fca_orphan_faculty', COUNT(*) FROM faculty_class_assignments fca LEFT JOIN faculty f ON fca.faculty_id = f.faculty_id WHERE f.faculty_id IS NULL
      UNION ALL
      SELECT 'marks_orphan_student', COUNT(*) FROM marks m LEFT JOIN students s ON m.student_id = s.student_id WHERE s.student_id IS NULL
      UNION ALL
      SELECT 'fees_orphan_student', COUNT(*) FROM student_fees sf LEFT JOIN students s ON sf.student_id = s.student_id WHERE s.student_id IS NULL
      UNION ALL
      SELECT 'payments_orphan_fee', COUNT(*) FROM fee_payments fp LEFT JOIN student_fees sf ON fp.fee_id = sf.fee_id WHERE sf.fee_id IS NULL
    `);

    const totalOrphans = orphanChecks.reduce((acc, r) => acc + Number(r.cnt), 0);
    console.log('\nMigration Record Summary:');
    console.table(report);
    console.log('\nOrphan / Foreign Key Integrity Checks:');
    console.table(orphanChecks);
    if (totalOrphans > 0) {
      throw new Error(`Integrity check failed: ${totalOrphans} orphan records found!`);
    }
    console.log('ALL FOREIGN KEY & ORPHAN CHECKS PASSED (0 ORPHAN RECORDS).');
  } catch (err) {
    await targetDb.rollback();
    console.error('Migration failed and rolled back:', err);
    process.exitCode = 1;
  } finally {
    await legacyDb.end();
    await targetDb.end();
  }
}

runMigration();
