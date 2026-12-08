const db = require('../config/database');
const { asyncHandler, badRequest, forbidden, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, nonNegativeNumber, validDateStr } = require('../validators/validators');
const { getParentLinkedStudentIds, assertParentOwnsStudent } = require('../middleware/schoolMiddleware');
const { recordPaymentTx } = require('../repositories/financeRepository');
const { generateReportCardPdf, generateFeeReceiptPdf } = require('../services/pdfService');
const { logAudit } = require('../utils/audit');

async function resolveChildId(req) {
  if (!req.user.parent_id) {
    throw forbidden('No parent profile found for this account');
  }
  const linkedIds = await getParentLinkedStudentIds(req.user.parent_id, req.schoolId);
  const requested = req.query.student_id || req.body?.student_id || req.params?.studentId;
  if (requested !== undefined && requested !== null && requested !== '') {
    const sid = positiveInt(requested, 'student_id');
    await assertParentOwnsStudent(req.user.parent_id, sid, req.schoolId);
    return { studentId: sid, linkedIds };
  }
  return { studentId: linkedIds[0] || null, linkedIds };
}

const getParentChildren = asyncHandler(async (req, res) => {
  if (!req.user.parent_id) return res.json({ success: true, data: [] });
  const [rows] = await db.execute(
    `SELECT s.student_id, s.admission_number, s.roll_number, s.first_name, s.last_name,
            CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            s.date_of_birth, s.gender, s.blood_group, s.house, s.status,
            s.class_id, c.name AS class_name,
            s.section_id, sec.name AS section_name,
            ay.name AS academic_year_name,
            ps.relationship, ps.is_primary_contact,
            CONCAT(tu.first_name, ' ', tu.last_name) AS class_teacher_name
     FROM parent_student ps
     INNER JOIN students s ON s.student_id = ps.student_id
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
     LEFT JOIN faculty tf ON tf.faculty_id = sec.class_teacher_id
     LEFT JOIN users tu ON tu.user_id = tf.user_id
     WHERE ps.parent_id = ? AND ps.school_id = ? AND ps.status = 'ACTIVE' AND s.school_id = ?
     ORDER BY ps.is_primary_contact DESC, s.student_id ASC`,
    [req.user.parent_id, req.schoolId, req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const getChildAttendance = asyncHandler(async (req, res) => {
  const { studentId } = await resolveChildId(req);
  if (!studentId) return res.json({ success: true, summary: { total: 0, present: 0, absent: 0, percentage: 0 }, data: [] });

  const [rows] = await db.execute(
    `SELECT attendance_id, attendance_date, status, remarks, period_index
     FROM attendance
     WHERE student_id = ? AND school_id = ?
     ORDER BY attendance_date DESC LIMIT 90`,
    [studentId, req.schoolId]
  );
  const total = rows.length;
  const present = rows.filter((r) => r.status === 'PRESENT').length;
  const absent = rows.filter((r) => r.status === 'ABSENT').length;
  const percentage = total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0;

  res.json({ success: true, student_id: studentId, summary: { total, present, absent, percentage }, data: rows });
});

const getChildTimetable = asyncHandler(async (req, res) => {
  const { studentId } = await resolveChildId(req);
  if (!studentId) return res.json({ success: true, data: [] });

  const [[st]] = await db.execute('SELECT section_id FROM students WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  const [rows] = await db.execute(
    `SELECT tp.period_id, tp.day_of_week, tp.period_index, tp.start_time, tp.end_time, tp.room_number,
            sub.name AS subject_name, CONCAT(u.first_name, ' ', u.last_name) AS faculty_name
     FROM timetable_periods tp
     INNER JOIN subjects sub ON sub.subject_id = tp.subject_id
     INNER JOIN faculty f ON f.faculty_id = tp.faculty_id
     INNER JOIN users u ON u.user_id = f.user_id
     WHERE tp.section_id = ? AND tp.school_id = ?
     ORDER BY FIELD(tp.day_of_week,'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'), tp.period_index ASC`,
    [st.section_id, req.schoolId]
  );
  res.json({ success: true, student_id: studentId, data: rows });
});

const getChildHomework = asyncHandler(async (req, res) => {
  const { studentId } = await resolveChildId(req);
  if (!studentId) return res.json({ success: true, data: [] });

  const [[st]] = await db.execute('SELECT section_id FROM students WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  const [rows] = await db.execute(
    `SELECT hw.homework_id, hw.title, hw.description, hw.due_date, hw.max_marks, hw.status,
            sub.name AS subject_name, CONCAT(u.first_name, ' ', u.last_name) AS faculty_name,
            a.assignment_id, a.status AS submission_status, a.marks_obtained, a.feedback
     FROM homework hw
     INNER JOIN subjects sub ON sub.subject_id = hw.subject_id
     LEFT JOIN faculty f ON f.faculty_id = hw.faculty_id
     LEFT JOIN users u ON u.user_id = f.user_id
     LEFT JOIN assignments a ON a.homework_id = hw.homework_id AND a.student_id = ?
     WHERE hw.section_id = ? AND hw.school_id = ?
     ORDER BY hw.due_date DESC`,
    [studentId, st.section_id, req.schoolId]
  );
  res.json({ success: true, student_id: studentId, data: rows });
});

const getChildExamsAndResults = asyncHandler(async (req, res) => {
  const { studentId } = await resolveChildId(req);
  if (!studentId) return res.json({ success: true, exams: [], marks: [], report_cards: [] });

  const [exams] = await db.execute(
    `SELECT e.examination_id, e.name, e.term, e.start_date, e.end_date, e.status,
            es.exam_date, es.start_time, es.end_time, es.max_marks, sub.name AS subject_name
     FROM examinations e
     LEFT JOIN examination_subjects es ON es.examination_id = e.examination_id
     LEFT JOIN subjects sub ON sub.subject_id = es.subject_id
     WHERE e.school_id = ?
     ORDER BY e.start_date DESC, es.exam_date ASC`,
    [req.schoolId]
  );

  const [marks] = await db.execute(
    `SELECT m.marks_id, m.examination_id, e.name AS exam_name, sub.name AS subject_name,
            m.marks_obtained, m.max_marks, m.percentage, m.grade, m.is_passed, m.remarks
     FROM marks m
     INNER JOIN examinations e ON e.examination_id = m.examination_id
     INNER JOIN subjects sub ON sub.subject_id = m.subject_id
     WHERE m.student_id = ? AND m.school_id = ?
     ORDER BY e.start_date DESC, sub.name ASC`,
    [studentId, req.schoolId]
  );

  const [reportCards] = await db.execute(
    `SELECT rc.*, e.name AS exam_name, e.term AS exam_term, ay.name AS academic_year_name
     FROM report_cards rc
     INNER JOIN examinations e ON e.examination_id = rc.examination_id
     INNER JOIN academic_years ay ON ay.academic_year_id = rc.academic_year_id
     WHERE rc.student_id = ? AND rc.school_id = ? AND rc.status = 'PUBLISHED'
     ORDER BY rc.published_at DESC`,
    [studentId, req.schoolId]
  );

  res.json({ success: true, student_id: studentId, exams, marks, report_cards: reportCards });
});

const downloadChildReportCardPdf = asyncHandler(async (req, res) => {
  const reportCardId = toIntId(req.params.id, 'report_card_id');
  const [[rc]] = await db.execute(
    `SELECT rc.*, s.admission_number, s.roll_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            c.name AS class_name, sec.name AS section_name, e.name AS exam_name, e.term AS exam_term,
            ay.name AS academic_year, sch.school_name
     FROM report_cards rc
     INNER JOIN students s ON s.student_id = rc.student_id
     INNER JOIN classes c ON c.class_id = rc.class_id
     INNER JOIN sections sec ON sec.section_id = rc.section_id
     INNER JOIN examinations e ON e.examination_id = rc.examination_id
     INNER JOIN academic_years ay ON ay.academic_year_id = rc.academic_year_id
     INNER JOIN schools sch ON sch.school_id = rc.school_id
     WHERE rc.report_card_id = ? AND rc.school_id = ?
     LIMIT 1`,
    [reportCardId, req.schoolId]
  );
  if (!rc) throw notFound('Report card not found');
  await assertParentOwnsStudent(req.user.parent_id, rc.student_id, req.schoolId);
  if (rc.status !== 'PUBLISHED') {
    throw forbidden('Report card is not published yet');
  }

  const [subjects] = await db.execute(
    `SELECT rcs.*, sub.name AS subject_name
     FROM report_card_subjects rcs
     INNER JOIN subjects sub ON sub.subject_id = rcs.subject_id
     WHERE rcs.report_card_id = ? ORDER BY rcs.sort_order ASC`,
    [reportCardId]
  );

  const pdfBuffer = await generateReportCardPdf({ ...rc, subjects });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ReportCard_${rc.admission_number}_${rc.report_card_id}.pdf"`);
  res.send(pdfBuffer);
});

const getChildFees = asyncHandler(async (req, res) => {
  const { studentId } = await resolveChildId(req);
  if (!studentId) return res.json({ success: true, invoices: [], payments: [] });

  const [invoices] = await db.execute(
    'SELECT * FROM student_fees WHERE student_id = ? AND school_id = ? ORDER BY due_date DESC',
    [studentId, req.schoolId]
  );
  const [payments] = await db.execute(
    `SELECT fp.payment_id, fp.fee_id, fp.amount_paid, fp.payment_mode, fp.status, fp.paid_at,
            fr.receipt_id, fr.receipt_number, pt.transaction_ref, sf.title AS fee_title, sf.invoice_number
     FROM fee_payments fp
     INNER JOIN student_fees sf ON sf.fee_id = fp.fee_id
     LEFT JOIN fee_receipts fr ON fr.payment_id = fp.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fp.payment_id
     WHERE fp.student_id = ? AND fp.school_id = ?
     ORDER BY fp.paid_at DESC`,
    [studentId, req.schoolId]
  );

  res.json({ success: true, student_id: studentId, invoices, payments });
});

const payChildFee = asyncHandler(async (req, res) => {
  requireFields(req.body, ['fee_id', 'amount_paid']);
  const feeId = positiveInt(req.body.fee_id, 'fee_id');
  const amountPaid = nonNegativeNumber(req.body.amount_paid, 'amount_paid');
  if (amountPaid <= 0) throw badRequest('amount_paid must be greater than zero');

  const [[fee]] = await db.execute('SELECT fee_id, student_id, balance_amount FROM student_fees WHERE fee_id = ? AND school_id = ?', [feeId, req.schoolId]);
  if (!fee) throw notFound('Fee invoice not found');
  await assertParentOwnsStudent(req.user.parent_id, fee.student_id, req.schoolId);

  const result = await db.withTransaction(async (conn) => {
    const payRes = await recordPaymentTx(conn, {
      schoolId: req.schoolId,
      feeId,
      studentId: fee.student_id,
      amountPaid,
      paymentMode: req.body.payment_mode || 'ONLINE_UPI',
      upiId: req.body.upi_id || null,
      notes: 'Paid via Parent Portal',
      collectedByUserId: req.user.user_id,
    });
    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'PARENT_FEE_PAYMENT', module: 'PARENT_PORTAL', recordId: payRes.payment_id, newValue: payRes, ipAddress: req.ip }, conn);
    return payRes;
  });

  res.status(201).json({ success: true, data: result });
});

const downloadChildReceiptPdf = asyncHandler(async (req, res) => {
  const receiptId = toIntId(req.params.receiptId, 'receipt_id');
  const [[row]] = await db.execute(
    `SELECT fr.*, fp.payment_mode, fp.status AS payment_status, pt.transaction_ref,
            sf.invoice_number, sf.title AS fee_title, sf.total_amount, sf.balance_amount,
            s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            c.name AS class_name, sec.name AS section_name, sch.school_name
     FROM fee_receipts fr
     INNER JOIN fee_payments fp ON fp.payment_id = fr.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fr.payment_id
     INNER JOIN student_fees sf ON sf.fee_id = fr.fee_id
     INNER JOIN students s ON s.student_id = fr.student_id
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN schools sch ON sch.school_id = fr.school_id
     WHERE fr.receipt_id = ? AND fr.school_id = ?
     LIMIT 1`,
    [receiptId, req.schoolId]
  );
  if (!row) throw notFound('Fee receipt not found');
  await assertParentOwnsStudent(req.user.parent_id, row.student_id, req.schoolId);

  const pdfBuffer = await generateFeeReceiptPdf(row);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Receipt_${row.receipt_number}.pdf"`);
  res.send(pdfBuffer);
});

const getChildTransport = asyncHandler(async (req, res) => {
  const { studentId } = await resolveChildId(req);
  if (!studentId) return res.json({ success: true, data: null });

  const [[assignment]] = await db.execute(
    `SELECT sta.*, r.route_name, r.start_point, r.end_point, r.total_distance_km,
            rs.stop_name, rs.pickup_time, rs.drop_time, rs.monthly_fee,
            v.vehicle_number, v.model AS vehicle_model, v.gps_enabled,
            d.full_name AS driver_name, d.phone AS driver_phone
     FROM student_transport_assignments sta
     INNER JOIN transport_routes r ON r.route_id = sta.route_id
     LEFT JOIN route_stops rs ON rs.stop_id = sta.stop_id
     LEFT JOIN vehicles v ON v.vehicle_id = COALESCE(sta.vehicle_id, r.vehicle_id)
     LEFT JOIN drivers d ON d.driver_id = v.driver_id
     WHERE sta.student_id = ? AND sta.school_id = ? AND sta.status = 'ACTIVE'
     LIMIT 1`,
    [studentId, req.schoolId]
  );
  const [[gpsSetting]] = await db.execute(
    "SELECT setting_value FROM school_settings WHERE school_id = ? AND setting_key = 'gps_tracking_enabled' LIMIT 1",
    [req.schoolId]
  );

  res.json({
    success: true,
    student_id: studentId,
    gps_enabled: gpsSetting?.setting_value === 'true' && Boolean(assignment?.gps_enabled),
    data: assignment || null,
  });
});

const getParentCampus = asyncHandler(async (req, res) => {
  const [announcements] = await db.execute(
    "SELECT * FROM announcements WHERE school_id = ? AND target_audience IN ('ALL','PARENTS','PARENT') ORDER BY published_at DESC LIMIT 25",
    [req.schoolId]
  );
  const [circulars] = await db.execute(
    "SELECT * FROM circulars WHERE school_id = ? AND target_audience IN ('ALL','PARENTS','PARENT') ORDER BY COALESCE(event_date, published_at) DESC LIMIT 25",
    [req.schoolId]
  );
  const [leaves] = await db.execute(
    `SELECT la.*, CONCAT(s.first_name, ' ', s.last_name) AS student_name
     FROM leave_applications la
     LEFT JOIN students s ON s.student_id = la.student_id
     WHERE la.school_id = ? AND la.applicant_user_id = ?
     ORDER BY la.created_at DESC`,
    [req.schoolId, req.user.user_id]
  );
  const [grievances] = await db.execute(
    `SELECT g.*, CONCAT(s.first_name, ' ', s.last_name) AS student_name
     FROM grievances g
     LEFT JOIN students s ON s.student_id = g.student_id
     WHERE g.school_id = ? AND g.submitted_by_user_id = ?
     ORDER BY g.created_at DESC`,
    [req.schoolId, req.user.user_id]
  );

  res.json({ success: true, announcements, circulars, leaves, grievances });
});

const submitChildLeave = asyncHandler(async (req, res) => {
  requireFields(req.body, ['student_id', 'start_date', 'end_date', 'reason']);
  const studentId = positiveInt(req.body.student_id, 'student_id');
  await assertParentOwnsStudent(req.user.parent_id, studentId, req.schoolId);

  const startDate = validDateStr(req.body.start_date, 'start_date');
  const endDate = validDateStr(req.body.end_date, 'end_date');
  const daysCount = Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1);

  const [resIns] = await db.execute(
    `INSERT INTO leave_applications (school_id, applicant_user_id, student_id, parent_id, leave_type, start_date, end_date, days_count, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
    [req.schoolId, req.user.user_id, studentId, req.user.parent_id, req.body.leave_type || 'SICK', startDate, endDate, daysCount, String(req.body.reason).trim()]
  );
  res.status(201).json({ success: true, leave_id: resIns.insertId });
});

const submitParentGrievance = asyncHandler(async (req, res) => {
  requireFields(req.body, ['subject', 'description']);
  let studentId = null;
  if (req.body.student_id) {
    studentId = positiveInt(req.body.student_id, 'student_id');
    await assertParentOwnsStudent(req.user.parent_id, studentId, req.schoolId);
  }
  const ticketNo = `GRV-${Date.now().toString().slice(-6)}`;
  const [resIns] = await db.execute(
    `INSERT INTO grievances (school_id, ticket_no, submitted_by_user_id, student_id, category, subject, description, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
    [req.schoolId, ticketNo, req.user.user_id, studentId, req.body.category || 'GENERAL', String(req.body.subject).trim(), String(req.body.description).trim(), req.body.priority || 'NORMAL']
  );
  res.status(201).json({ success: true, grievance_id: resIns.insertId, ticket_no: ticketNo });
});

const getParentProfile = asyncHandler(async (req, res) => {
  const [[guardian]] = await db.execute(
    'SELECT * FROM student_guardians WHERE parent_id = ? AND school_id = ? LIMIT 1',
    [req.user.parent_id || 0, req.schoolId]
  );
  res.json({ success: true, data: guardian || null, user: req.user });
});

const updateParentProfile = asyncHandler(async (req, res) => {
  if (!req.user.parent_id) throw notFound('Parent profile not found');
  await db.execute(
    `UPDATE student_guardians SET phone = COALESCE(?, phone), occupation = COALESCE(?, occupation),
     address = COALESCE(?, address), notification_prefs_json = COALESCE(?, notification_prefs_json)
     WHERE parent_id = ? AND school_id = ?`,
    [req.body.phone || null, req.body.occupation || null, req.body.address || null, req.body.notification_prefs ? JSON.stringify(req.body.notification_prefs) : null, req.user.parent_id, req.schoolId]
  );
  res.json({ success: true, parent_id: req.user.parent_id });
});

module.exports = {
  getParentChildren,
  getChildAttendance,
  getChildTimetable,
  getChildHomework,
  getChildExamsAndResults,
  downloadChildReportCardPdf,
  getChildFees,
  payChildFee,
  downloadChildReceiptPdf,
  getChildTransport,
  getParentCampus,
  submitChildLeave,
  submitParentGrievance,
  getParentProfile,
  updateParentProfile,
};
