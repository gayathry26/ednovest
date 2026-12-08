const db = require('../config/database');
const { asyncHandler } = require('../utils/httpError');
const { getFacultyScope, getParentLinkedStudentIds } = require('../middleware/schoolMiddleware');
const { getFinanceSummary } = require('../repositories/financeRepository');

const getDashboard = asyncHandler(async (req, res) => {
  const schoolId = req.schoolId;
  const role = req.user.role_code;

  // PARENT DASHBOARD: strictly linked children only
  if (role === 'PARENT') {
    const childIds = await getParentLinkedStudentIds(req.user.parent_id, schoolId);
    if (childIds.length === 0) {
      return res.json({
        success: true,
        role_code: role,
        stats: { linked_children: 0, total_pending_fees: 0, unread_notifications: 0 },
        children: [],
      });
    }
    const ph = childIds.map(() => '?').join(',');
    const [children] = await db.execute(
      `SELECT s.student_id, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS full_name,
              c.name AS class_name, sec.name AS section_name, s.roll_number, ps.relationship
       FROM students s
       INNER JOIN classes c ON c.class_id = s.class_id
       INNER JOIN sections sec ON sec.section_id = s.section_id
       INNER JOIN parent_student ps ON ps.student_id = s.student_id AND ps.parent_id = ?
       WHERE s.student_id IN (${ph}) AND s.school_id = ?`,
      [req.user.parent_id, ...childIds, schoolId]
    );
    const [feeSum] = await db.execute(
      `SELECT COALESCE(SUM(balance_amount), 0) AS total_pending, COALESCE(SUM(paid_amount), 0) AS total_paid
       FROM student_fees WHERE student_id IN (${ph}) AND school_id = ?`,
      [...childIds, schoolId]
    );
    const [notifs] = await db.execute(
      'SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.user_id]
    );
    return res.json({
      success: true,
      role_code: role,
      stats: {
        linked_children: children.length,
        total_pending_fees: feeSum[0].total_pending,
        total_paid_fees: feeSum[0].total_paid,
        unread_notifications: notifs[0].cnt,
      },
      children,
    });
  }

  // STUDENT DASHBOARD: strictly own record
  if (role === 'STUDENT') {
    const studentId = req.user.student_id;
    const [att] = await db.execute(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS present
       FROM attendance WHERE student_id = ? AND school_id = ?`,
      [studentId || 0, schoolId]
    );
    const [hw] = await db.execute(
      `SELECT COUNT(*) AS cnt FROM homework WHERE section_id = ? AND school_id = ? AND status = 'ACTIVE'`,
      [req.user.student_profile?.section_id || 0, schoolId]
    );
    const [rc] = await db.execute(
      `SELECT COUNT(*) AS cnt FROM report_cards WHERE student_id = ? AND school_id = ? AND status = 'PUBLISHED'`,
      [studentId || 0, schoolId]
    );
    return res.json({
      success: true,
      role_code: role,
      stats: {
        attendance_total: att[0].total,
        attendance_present: att[0].present || 0,
        active_homework: hw[0].cnt,
        published_report_cards: rc[0].cnt,
      },
    });
  }

  // ACCOUNTANT & MD DASHBOARD: strictly financial metrics + recent audit for MD
  if (role === 'ACCOUNTANT' || role === 'MD') {
    const finance = await getFinanceSummary(schoolId);
    const [recentPayments] = await db.execute(
      `SELECT fp.payment_id, fp.amount_paid, fp.payment_mode, fp.paid_at, fr.receipt_number,
              CONCAT(s.first_name, ' ', s.last_name) AS student_name, s.admission_number
       FROM fee_payments fp
       INNER JOIN students s ON s.student_id = fp.student_id
       LEFT JOIN fee_receipts fr ON fr.payment_id = fp.payment_id
       WHERE fp.school_id = ?
       ORDER BY fp.paid_at DESC LIMIT 8`,
      [schoolId]
    );
    let recentAudits = [];
    if (role === 'MD') {
      const [aud] = await db.execute(
        `SELECT audit_id, user_name, user_role, action_type, module_name, reason, created_at
         FROM finance_audit_logs WHERE school_id = ? ORDER BY created_at DESC LIMIT 8`,
        [schoolId]
      );
      recentAudits = aud;
    }
    return res.json({
      success: true,
      role_code: role,
      read_only: role === 'MD',
      stats: finance,
      recent_payments: recentPayments,
      recent_audits: recentAudits,
    });
  }

  // FACULTY DASHBOARD: strictly assigned classes/sections/subjects
  if (role === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, schoolId);
    let studentCount = 0;
    if (scope.sectionIds.length > 0) {
      const ph = scope.sectionIds.map(() => '?').join(',');
      const [sc] = await db.execute(
        `SELECT COUNT(*) AS cnt FROM students WHERE school_id = ? AND status = 'ACTIVE' AND section_id IN (${ph})`,
        [schoolId, ...scope.sectionIds]
      );
      studentCount = sc[0].cnt;
    }
    const [allocDetails] = await db.execute(
      `SELECT fca.assignment_id, fca.class_id, c.name AS class_name,
              fca.section_id, sec.name AS section_name,
              fca.subject_id, sub.name AS subject_name, fca.assignment_role, fca.periods_per_week
       FROM faculty_class_assignments fca
       INNER JOIN classes c ON c.class_id = fca.class_id
       INNER JOIN sections sec ON sec.section_id = fca.section_id
       LEFT JOIN subjects sub ON sub.subject_id = fca.subject_id
       WHERE fca.faculty_id = ? AND fca.school_id = ? AND fca.status = 'ACTIVE'`,
      [req.user.faculty_id || 0, schoolId]
    );
    const [hwCount] = await db.execute(
      'SELECT COUNT(*) AS cnt FROM homework WHERE faculty_id = ? AND school_id = ?',
      [req.user.faculty_id || 0, schoolId]
    );
    return res.json({
      success: true,
      role_code: role,
      stats: {
        assigned_sections: scope.sectionIds.length,
        assigned_subjects: scope.subjectIds.length,
        assigned_students: studentCount,
        homework_created: hwCount[0].cnt,
      },
      assignments: allocDetails,
    });
  }

  // SUPER_ADMIN / SCHOOL_ADMIN / PRINCIPAL DASHBOARD
  const [[studentsCnt]] = await db.execute("SELECT COUNT(*) AS cnt FROM students WHERE school_id = ? AND status = 'ACTIVE'", [schoolId]);
  const [[facultyCnt]] = await db.execute("SELECT COUNT(*) AS cnt FROM faculty WHERE school_id = ? AND status = 'ACTIVE'", [schoolId]);
  const [[classesCnt]] = await db.execute('SELECT COUNT(*) AS cnt FROM classes WHERE school_id = ? AND is_active = 1', [schoolId]);
  const [[sectionsCnt]] = await db.execute('SELECT COUNT(*) AS cnt FROM sections WHERE school_id = ? AND is_active = 1', [schoolId]);
  const [[examsCnt]] = await db.execute('SELECT COUNT(*) AS cnt FROM examinations WHERE school_id = ?', [schoolId]);
  const [[rcCnt]] = await db.execute("SELECT COUNT(*) AS cnt FROM report_cards WHERE school_id = ? AND status = 'PUBLISHED'", [schoolId]);
  const [[attStats]] = await db.execute(
    `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS present
     FROM attendance WHERE school_id = ?`,
    [schoolId]
  );
  const finance = await getFinanceSummary(schoolId);
  const [announcements] = await db.execute(
    'SELECT announcement_id, title, priority, target_audience, published_at FROM announcements WHERE school_id = ? ORDER BY published_at DESC LIMIT 5',
    [schoolId]
  );

  res.json({
    success: true,
    role_code: role,
    read_only: role === 'PRINCIPAL',
    stats: {
      total_students: studentsCnt.cnt,
      total_faculty: facultyCnt.cnt,
      total_classes: classesCnt.cnt,
      total_sections: sectionsCnt.cnt,
      total_examinations: examsCnt.cnt,
      published_report_cards: rcCnt.cnt,
      attendance_rate: attStats.total > 0 ? Number(((attStats.present / attStats.total) * 100).toFixed(1)) : 0,
      fee_collected: finance.total_collected,
      fee_pending: finance.total_pending,
      fee_billed: finance.total_billed,
    },
    recent_announcements: announcements,
  });
});

module.exports = { getDashboard };
