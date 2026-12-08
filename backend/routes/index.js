const express = require('express');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireRoles, blockPrincipalWrites } = require('../middleware/roleMiddleware');
const { requirePermissions } = require('../middleware/permissionMiddleware');
const { schoolMiddleware } = require('../middleware/schoolMiddleware');

const authCtrl = require('../controllers/authController');
const dashCtrl = require('../controllers/dashboardController');
const acadCtrl = require('../controllers/academicsController');
const stuCtrl = require('../controllers/studentsController');
const stuAcctCtrl = require('../controllers/studentAccountsController');
const facCtrl = require('../controllers/facultyController');
const attCtrl = require('../controllers/attendanceController');
const ttCtrl = require('../controllers/timetableController');
const hwCtrl = require('../controllers/homeworkController');
const examCtrl = require('../controllers/examsController');
const feeCtrl = require('../controllers/feesController');
const trCtrl = require('../controllers/transportController');
const commCtrl = require('../controllers/communicationController');
const parCtrl = require('../controllers/parentController');
const stuPortalCtrl = require('../controllers/studentPortalController');
const rbacCtrl = require('../controllers/rbacSettingsController');

const router = express.Router();

// 1. AUTH ROUTES (Public login/logout; authenticated me/change-password)
router.post('/auth/login', authCtrl.login);
router.post('/auth/logout', authCtrl.logout);
router.get('/auth/me', authMiddleware, authCtrl.me);
router.post('/auth/change-password', authMiddleware, authCtrl.changePassword);

// All subsequent routes require JWT auth + strict multi-school tenant isolation + Principal write block
router.use(authMiddleware, schoolMiddleware, blockPrincipalWrites);

// 2. ROLE DASHBOARD
router.get('/dashboard', dashCtrl.getDashboard);

// 3. ACADEMICS (Admin, Principal view-only, Faculty scoped read; blocked for Accountant/Parent/Student)
const ACAD_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('academics:read')];
const ACAD_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('academics:write')];
router.get('/academics/years', ...ACAD_READ, acadCtrl.getAcademicYears);
router.post('/academics/years', ...ACAD_WRITE, acadCtrl.createAcademicYear);
router.get('/academics/semesters', ...ACAD_READ, acadCtrl.getSemesters);
router.post('/academics/semesters', ...ACAD_WRITE, acadCtrl.createSemester);
router.get('/academics/departments', ...ACAD_READ, acadCtrl.getDepartments);
router.post('/academics/departments', ...ACAD_WRITE, acadCtrl.createDepartment);
router.get('/academics/classes', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY', 'ACCOUNTANT', 'MD'), acadCtrl.getClasses);
router.post('/academics/classes', ...ACAD_WRITE, acadCtrl.createClass);
router.get('/academics/sections', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY', 'ACCOUNTANT', 'MD'), acadCtrl.getSections);
router.post('/academics/sections', ...ACAD_WRITE, acadCtrl.createSection);
router.get('/academics/subjects', ...ACAD_READ, acadCtrl.getSubjects);
router.post('/academics/subjects', ...ACAD_WRITE, acadCtrl.createSubject);

// 4. STUDENTS SIS (Strictly BLOCKED 403 for ACCOUNTANT, PARENT, STUDENT; DB-scoped for FACULTY)
const STU_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('students:read')];
const STU_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('students:write')];
router.get('/students', ...STU_READ, stuCtrl.listStudents);
router.get('/students/guardians', ...STU_READ, stuCtrl.listGuardians);
router.post('/students/link-parent', ...STU_WRITE, stuCtrl.linkParentStudent);
router.delete('/students/link-parent/:mappingId', ...STU_WRITE, stuCtrl.unlinkParentStudent);
router.get('/students/:id', ...STU_READ, stuCtrl.getStudentDetail);
router.post('/students', ...STU_WRITE, stuCtrl.createStudent);
router.put('/students/:id', ...STU_WRITE, stuCtrl.updateStudent);
router.post('/students/:id/promote', ...STU_WRITE, stuCtrl.promoteStudent);
router.delete('/students/:id', ...STU_WRITE, stuCtrl.deleteStudent);

// 5. STUDENT ACCOUNTS (Strictly Finance-Projected view for ACCOUNTANT, ADMIN, MD, PRINCIPAL view-only; BLOCKED 403 for FACULTY, PARENT, STUDENT)
const ACCT_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT', 'MD', 'PRINCIPAL'), requirePermissions('student_accounts:read')];
const ACCT_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'), requirePermissions('student_accounts:write')];
router.get('/student-accounts', ...ACCT_READ, stuAcctCtrl.listStudentAccounts);
router.get('/student-accounts/:id', ...ACCT_READ, stuAcctCtrl.getStudentAccountLedger);
router.put('/student-accounts/:id', ...ACCT_WRITE, stuAcctCtrl.updateStudentAccount);

// 6. FACULTY & STAFF ALLOCATION (Admin CRUD, Principal view-only; BLOCKED 403 for Accountant/Parent/Student)
const FAC_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'), requirePermissions('faculty:read')];
const FAC_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('faculty:write')];
router.get('/faculty', ...FAC_READ, facCtrl.listFaculty);
router.post('/faculty', ...FAC_WRITE, facCtrl.createFaculty);
router.get('/staff', ...FAC_READ, facCtrl.listStaff);
router.get('/faculty/assignments', ...FAC_READ, facCtrl.listAssignments);
router.post('/faculty/assignments', ...FAC_WRITE, facCtrl.createAssignment);
router.delete('/faculty/assignments/:assignmentId', ...FAC_WRITE, facCtrl.deleteAssignment);

// 7. ATTENDANCE (Admin, Principal view-only, Faculty scoped to assigned sections; BLOCKED for Accountant/Parent/Student)
const ATT_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('attendance:read')];
const ATT_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'FACULTY'), requirePermissions('attendance:write')];
router.get('/attendance/register', ...ATT_READ, attCtrl.getAttendanceRegister);
router.post('/attendance/save', ...ATT_WRITE, attCtrl.saveAttendance);
router.get('/attendance/history', ...ATT_READ, attCtrl.getAttendanceHistory);
router.get('/attendance/absentees', ...ATT_READ, attCtrl.getAbsenteesReport);

// 8. TIMETABLE
const TT_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('timetable:read')];
const TT_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('timetable:write')];
router.get('/timetables', ...TT_READ, ttCtrl.listTimetables);
router.get('/timetables/periods', ...TT_READ, ttCtrl.getTimetablePeriods);
router.post('/timetables/periods', ...TT_WRITE, ttCtrl.createTimetablePeriod);
router.delete('/timetables/periods/:periodId', ...TT_WRITE, ttCtrl.deleteTimetablePeriod);

// 9. HOMEWORK & ASSIGNMENTS
const HW_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('homework:read')];
const HW_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'FACULTY'), requirePermissions('homework:write')];
router.get('/homework', ...HW_READ, hwCtrl.listHomework);
router.post('/homework', ...HW_WRITE, hwCtrl.createHomework);
router.get('/homework/:homeworkId/submissions', ...HW_READ, hwCtrl.listSubmissions);
router.put('/assignments/:assignmentId/grade', ...HW_WRITE, hwCtrl.gradeSubmission);

// 10. EXAMINATIONS, MARKS & REPORT CARDS
const EX_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('exams:read')];
const EX_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'FACULTY'), requirePermissions('exams:write')];
const RC_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'FACULTY'), requirePermissions('report_cards:read')];
const RC_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('report_cards:write')];
router.get('/examinations', ...EX_READ, examCtrl.listExaminations);
router.post('/examinations', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), examCtrl.createExamination);
router.get('/examinations/:examId/subjects', ...EX_READ, examCtrl.getExamSchedule);
router.post('/examinations/:examId/subjects', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), examCtrl.addExamSubject);
router.get('/marks', ...EX_READ, examCtrl.getMarksSheet);
router.post('/marks', ...EX_WRITE, examCtrl.saveMarks);
router.get('/report-cards', ...RC_READ, examCtrl.listReportCards);
router.post('/report-cards/generate', ...RC_WRITE, examCtrl.generateReportCards);
router.get('/report-cards/:id', ...RC_READ, examCtrl.getReportCardDetail);
router.put('/report-cards/:id/publish', ...RC_WRITE, examCtrl.publishReportCard);

// 11. FINANCE & FEES (Strict RBAC: Admin-only fixed fee structures; Accountant operations; MD & Principal read-only; Immutable Audit Logs)
const FEE_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT', 'MD', 'PRINCIPAL'), requirePermissions('fees:read')];
const FEE_ADMIN_ONLY = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('fees:admin')];
const FEE_OPERATIONS = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT'), requirePermissions('fees:write')];
const FINANCE_AUDIT_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'MD'), requirePermissions('finance_audit:read')];

router.get('/fees/summary', ...FEE_READ, feeCtrl.getSummary);
router.get('/fees/dashboard', ...FEE_READ, feeCtrl.getSummary);
router.get('/fees/academic-years', ...FEE_READ, acadCtrl.getAcademicYears);
router.get('/fees/students', ...FEE_READ, feeCtrl.listClassWiseStudents);
router.get('/fees/students/:studentId/profile', ...FEE_READ, feeCtrl.getStudentFinancialProfile);

// Admin-only fixed fee categories, structures & concessions (Accountant receives 403)
router.get('/fees/categories', ...FEE_READ, feeCtrl.listCategories);
router.post('/fees/categories', ...FEE_ADMIN_ONLY, feeCtrl.createCategory);
router.put('/fees/categories/:id', ...FEE_ADMIN_ONLY, feeCtrl.updateCategory);
router.get('/fees/structures', ...FEE_READ, feeCtrl.listStructures);
router.post('/fees/structures', ...FEE_ADMIN_ONLY, feeCtrl.createStructure);
router.put('/fees/structures/:id', ...FEE_ADMIN_ONLY, feeCtrl.updateStructure);
router.get('/fees/concessions', ...FEE_READ, feeCtrl.listConcessions);
router.post('/fees/concessions', ...FEE_ADMIN_ONLY, feeCtrl.createConcession);

// Accountant & Admin operational invoicing (from assigned fee structures) & payment collection
router.get('/fees/invoices', ...FEE_READ, feeCtrl.listInvoices);
router.post('/fees/invoices/generate', ...FEE_OPERATIONS, feeCtrl.generateInvoiceFromAssignments);
router.post('/fees/invoices', ...FEE_ADMIN_ONLY, feeCtrl.createInvoice);
router.post('/fees/invoices/:feeId/adjust', ...FEE_ADMIN_ONLY, feeCtrl.adjustInvoiceFee);
router.get('/fees/payments', ...FEE_READ, feeCtrl.listPayments);
router.post('/fees/payments', ...FEE_OPERATIONS, feeCtrl.collectPayment);
router.get('/fees/receipts/:receiptId/pdf', ...FEE_READ, feeCtrl.downloadReceiptPdf);

// Immutable Finance Audit Logs (MD + Admin read-only; ALL edits/deletes strictly blocked 403)
router.get('/fees/audit-logs', ...FINANCE_AUDIT_READ, feeCtrl.listFinanceAuditLogs);
router.put('/fees/audit-logs/:id', feeCtrl.blockAuditMutation);
router.patch('/fees/audit-logs/:id', feeCtrl.blockAuditMutation);
router.delete('/fees/audit-logs/:id', feeCtrl.blockAuditMutation);

// 12. TRANSPORT (Admin write, Principal view-only; BLOCKED for Accountant/Faculty/Parent/Student)
const TR_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'), requirePermissions('transport:read')];
const TR_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), requirePermissions('transport:write')];
router.get('/transport', ...TR_READ, trCtrl.getTransportOverview);
router.post('/transport/vehicles', ...TR_WRITE, trCtrl.createVehicle);
router.post('/transport/routes', ...TR_WRITE, trCtrl.createRoute);
router.post('/transport/assignments', ...TR_WRITE, trCtrl.assignStudentTransport);
router.post('/transport/maintenance', ...TR_WRITE, trCtrl.createMaintenance);

// 13. COMMUNICATION, NOTIFICATIONS, LEAVES & GRIEVANCES
router.get('/notifications', commCtrl.listNotifications);
router.put('/notifications/:id/read', commCtrl.markNotificationRead);
const COMM_READ = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'ACCOUNTANT', 'FACULTY'), requirePermissions('communication:read')];
const COMM_WRITE = [requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'FACULTY'), requirePermissions('communication:write')];
router.get('/communication/announcements', ...COMM_READ, commCtrl.listAnnouncements);
router.post('/communication/announcements', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), commCtrl.createAnnouncement);
router.get('/communication/circulars', ...COMM_READ, commCtrl.listCirculars);
router.post('/communication/circulars', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), commCtrl.createCircular);
router.get('/communication/messages', ...COMM_READ, commCtrl.listMessages);
router.post('/communication/messages', ...COMM_WRITE, commCtrl.sendMessage);
router.get('/communication/grievances', ...COMM_READ, commCtrl.listGrievances);
router.post('/communication/grievances', ...COMM_WRITE, commCtrl.createGrievance);
router.put('/communication/grievances/:id', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), commCtrl.updateGrievanceStatus);
router.get('/communication/leaves', ...COMM_READ, commCtrl.listLeaveApplications);
router.post('/communication/leaves', ...COMM_WRITE, commCtrl.createLeaveApplication);
router.put('/communication/leaves/:id', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), commCtrl.decideLeaveApplication);

// 14. DEDICATED PARENT PORTAL (Strictly PARENT role + parent_student DB ownership checks)
const PARENT_ONLY = [requireRoles('PARENT'), requirePermissions('parent_portal:read')];
router.get('/parent/children', ...PARENT_ONLY, parCtrl.getParentChildren);
router.get('/parent/attendance', ...PARENT_ONLY, parCtrl.getChildAttendance);
router.get('/parent/timetable', ...PARENT_ONLY, parCtrl.getChildTimetable);
router.get('/parent/homework', ...PARENT_ONLY, parCtrl.getChildHomework);
router.get('/parent/academics', ...PARENT_ONLY, parCtrl.getChildExamsAndResults);
router.get('/parent/report-cards/:id/pdf', ...PARENT_ONLY, parCtrl.downloadChildReportCardPdf);
router.get('/parent/fees', ...PARENT_ONLY, parCtrl.getChildFees);
router.post('/parent/fees/pay', ...PARENT_ONLY, parCtrl.payChildFee);
router.get('/parent/receipts/:receiptId/pdf', ...PARENT_ONLY, parCtrl.downloadChildReceiptPdf);
router.get('/parent/transport', ...PARENT_ONLY, parCtrl.getChildTransport);
router.get('/parent/campus', ...PARENT_ONLY, parCtrl.getParentCampus);
router.post('/parent/leaves', ...PARENT_ONLY, parCtrl.submitChildLeave);
router.post('/parent/grievances', ...PARENT_ONLY, parCtrl.submitParentGrievance);
router.get('/parent/profile', ...PARENT_ONLY, parCtrl.getParentProfile);
router.put('/parent/profile', ...PARENT_ONLY, parCtrl.updateParentProfile);

// 15. DEDICATED STUDENT PORTAL (Strictly STUDENT role + self student_id)
const STUDENT_ONLY = [requireRoles('STUDENT'), requirePermissions('student_portal:read')];
router.get('/student/overview', ...STUDENT_ONLY, stuPortalCtrl.getStudentSelfOverview);
router.post('/student/homework/submit', ...STUDENT_ONLY, stuPortalCtrl.submitOwnHomework);

// 16. RBAC, SETTINGS, USERS & AUDIT LOGS
router.get('/rbac/matrix', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), rbacCtrl.getRbacMatrix);
router.put('/rbac/role-permission', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), rbacCtrl.toggleRolePermission);
router.get('/settings', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'), rbacCtrl.getSchoolSettings);
router.put('/settings', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN'), rbacCtrl.updateSchoolSetting);
router.get('/users', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'), rbacCtrl.listUsers);
router.get('/schools', requireRoles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'), rbacCtrl.listSchools);

module.exports = router;
