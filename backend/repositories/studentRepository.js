const db = require('../config/database');

async function findStudents({ schoolId, classId = null, sectionId = null, academicYearId = null, status = null, search = null, allowedSectionIds = null }) {
  const params = [schoolId];
  let sql = `
    SELECT s.student_id, s.school_id, s.admission_number, s.user_id, s.first_name, s.last_name,
           CONCAT(s.first_name, ' ', s.last_name) AS full_name,
           s.date_of_birth, s.gender, s.blood_group, s.house, s.roll_number,
           s.class_id, c.name AS class_name,
           s.section_id, sec.name AS section_name,
           s.academic_year_id, ay.name AS academic_year_name,
           s.admission_date, s.previous_school, s.emergency_contact, s.tc_number, s.tc_date,
           s.status, s.created_at,
           u.email, u.phone,
           addr.address_line, addr.city, addr.state, addr.pincode
    FROM students s
    INNER JOIN classes c ON c.class_id = s.class_id
    INNER JOIN sections sec ON sec.section_id = s.section_id
    INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
    LEFT JOIN users u ON u.user_id = s.user_id
    LEFT JOIN student_addresses addr ON addr.student_id = s.student_id AND addr.is_primary = 1
    WHERE s.school_id = ?
  `;

  if (Array.isArray(allowedSectionIds)) {
    if (allowedSectionIds.length === 0) return [];
    sql += ` AND s.section_id IN (${allowedSectionIds.map(() => '?').join(',')})`;
    params.push(...allowedSectionIds);
  }
  if (classId) {
    sql += ' AND s.class_id = ?';
    params.push(classId);
  }
  if (sectionId) {
    sql += ' AND s.section_id = ?';
    params.push(sectionId);
  }
  if (academicYearId) {
    sql += ' AND s.academic_year_id = ?';
    params.push(academicYearId);
  }
  if (status) {
    sql += ' AND s.status = ?';
    params.push(status);
  }
  if (search) {
    sql += ' AND (s.first_name LIKE ? OR s.last_name LIKE ? OR s.admission_number LIKE ? OR s.roll_number LIKE ?)';
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  sql += ' ORDER BY c.numeric_order ASC, sec.name ASC, s.roll_number ASC, s.student_id ASC';
  const [rows] = await db.execute(sql, params);
  return rows;
}

async function findStudentById(studentId, schoolId) {
  const [rows] = await db.execute(
    `SELECT s.*, CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            c.name AS class_name, sec.name AS section_name, ay.name AS academic_year_name,
            u.email, u.phone
     FROM students s
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
     LEFT JOIN users u ON u.user_id = s.user_id
     WHERE s.student_id = ? AND s.school_id = ?
     LIMIT 1`,
    [studentId, schoolId]
  );
  return rows[0] || null;
}

/**
 * Strictly fee/account-projected student ledger for Accountant & Admin Student Accounts module.
 * Never exposes sensitive non-financial academic/personal records (medical/TC/documents/disciplinary).
 */
async function findStudentAccounts({ schoolId, classId = null, sectionId = null, search = null }) {
  const params = [schoolId];
  let sql = `
    SELECT s.student_id, s.admission_number,
           CONCAT(s.first_name, ' ', s.last_name) AS full_name,
           s.class_id, c.name AS class_name,
           s.section_id, sec.name AS section_name,
           s.academic_year_id, ay.name AS academic_year_name,
           s.status AS enrollment_status,
           COALESCE(SUM(sf.total_amount), 0) AS total_billed,
           COALESCE(SUM(sf.concession_amount), 0) AS total_concession,
           COALESCE(SUM(sf.late_fee_amount), 0) AS total_late_fee,
           COALESCE(SUM(sf.paid_amount), 0) AS total_paid,
           COALESCE(SUM(sf.balance_amount), 0) AS total_pending,
           COUNT(sf.fee_id) AS invoice_count
    FROM students s
    INNER JOIN classes c ON c.class_id = s.class_id
    INNER JOIN sections sec ON sec.section_id = s.section_id
    INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
    LEFT JOIN student_fees sf ON sf.student_id = s.student_id AND sf.school_id = s.school_id
    WHERE s.school_id = ?
  `;
  if (classId) {
    sql += ' AND s.class_id = ?';
    params.push(classId);
  }
  if (sectionId) {
    sql += ' AND s.section_id = ?';
    params.push(sectionId);
  }
  if (search) {
    sql += ' AND (s.first_name LIKE ? OR s.last_name LIKE ? OR s.admission_number LIKE ?)';
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  sql += `
    GROUP BY s.student_id, s.admission_number, s.first_name, s.last_name,
             s.class_id, c.name, s.section_id, sec.name, s.academic_year_id, ay.name, s.status
    ORDER BY total_pending DESC, s.student_id ASC
  `;
  const [rows] = await db.execute(sql, params);
  return rows;
}

module.exports = {
  findStudents,
  findStudentById,
  findStudentAccounts,
};
