const db = require('../config/database');
const { asyncHandler, forbidden, notFound, toIntId } = require('../utils/httpError');
const { optionalPositiveInt } = require('../validators/validators');
const { findStudentAccounts } = require('../repositories/studentRepository');

const listStudentAccounts = asyncHandler(async (req, res) => {
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const rows = await findStudentAccounts({
    schoolId: req.schoolId,
    classId,
    sectionId,
    search: req.query.search ? String(req.query.search).trim() : null,
  });
  res.json({ success: true, data: rows });
});

const getStudentAccountLedger = asyncHandler(async (req, res) => {
  const studentId = toIntId(req.params.id, 'student_id');
  // Strict financial projection only — no sensitive personal/medical/academic fields
  const [studentRows] = await db.execute(
    `SELECT s.student_id, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            s.class_id, c.name AS class_name, s.section_id, sec.name AS section_name, s.status AS enrollment_status
     FROM students s
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     WHERE s.student_id = ? AND s.school_id = ?
     LIMIT 1`,
    [studentId, req.schoolId]
  );
  if (!studentRows[0]) throw notFound('Student account not found');

  const [invoices] = await db.execute(
    'SELECT * FROM student_fees WHERE student_id = ? AND school_id = ? ORDER BY due_date DESC',
    [studentId, req.schoolId]
  );
  const [payments] = await db.execute(
    `SELECT fp.payment_id, fp.fee_id, fp.amount_paid, fp.payment_mode, fp.status, fp.paid_at,
            fr.receipt_id, fr.receipt_number, pt.transaction_ref
     FROM fee_payments fp
     LEFT JOIN fee_receipts fr ON fr.payment_id = fp.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fp.payment_id
     WHERE fp.student_id = ? AND fp.school_id = ?
     ORDER BY fp.paid_at DESC`,
    [studentId, req.schoolId]
  );
  const [concessions] = await db.execute(
    'SELECT * FROM fee_concessions WHERE student_id = ? AND school_id = ? ORDER BY created_at DESC',
    [studentId, req.schoolId]
  );

  res.json({
    success: true,
    data: {
      student: studentRows[0],
      invoices,
      payments,
      concessions,
    },
  });
});

/**
 * Accountant is strictly prohibited from modifying non-financial student profile fields.
 */
const updateStudentAccount = asyncHandler(async (req, res) => {
  const disallowed = ['first_name', 'last_name', 'date_of_birth', 'gender', 'class_id', 'section_id', 'tc_number', 'blood_group', 'admission_number'];
  const attempted = disallowed.filter((f) => req.body?.[f] !== undefined);
  if (attempted.length > 0) {
    throw forbidden(`Accountant cannot modify non-financial student profile fields: ${attempted.join(', ')}`);
  }
  res.json({ success: true, message: 'Use /api/fees/invoices, /api/fees/payments, or /api/fees/concessions for financial updates.' });
});

module.exports = {
  listStudentAccounts,
  getStudentAccountLedger,
  updateStudentAccount,
};
