const db = require('../config/database');
const { asyncHandler, badRequest, forbidden } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, validDateStr } = require('../validators/validators');
const { getCurrentAcademicYear, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { getFacultyScope } = require('../middleware/schoolMiddleware');
const { logAudit } = require('../utils/audit');

/**
 * Common Attendance Register: returns enrolled students for class_id + section_id + date + period_index
 * joined with any existing saved attendance records.
 */
const getAttendanceRegister = asyncHandler(async (req, res) => {
  const sectionId = positiveInt(req.query.section_id, 'section_id');
  const date = validDateStr(req.query.date || new Date().toISOString().slice(0, 10), 'date');
  const periodIndex = Number(req.query.period_index || 0);

  const section = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!section) throw badRequest('Invalid section_id for this school');

  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (!scope.sectionIds.includes(sectionId)) {
      throw forbidden('Access denied: you are not assigned to this section');
    }
  }

  const [students] = await db.execute(
    `SELECT s.student_id, s.admission_number, s.roll_number,
            CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            a.attendance_id, COALESCE(a.status, 'PRESENT') AS status,
            COALESCE(a.remarks, '') AS remarks,
            CASE WHEN a.attendance_id IS NOT NULL THEN 1 ELSE 0 END AS is_marked
     FROM students s
     LEFT JOIN attendance a
       ON a.student_id = s.student_id
      AND a.attendance_date = ?
      AND a.period_index = ?
      AND a.school_id = s.school_id
     WHERE s.school_id = ? AND s.section_id = ? AND s.status = 'ACTIVE'
     ORDER BY s.roll_number ASC, s.student_id ASC`,
    [date, periodIndex, req.schoolId, sectionId]
  );

  const summary = {
    total: students.length,
    present: students.filter((s) => s.status === 'PRESENT').length,
    absent: students.filter((s) => s.status === 'ABSENT').length,
    on_leave: students.filter((s) => s.status === 'LEAVE' || s.status === 'ON_LEAVE').length,
    late: students.filter((s) => s.status === 'LATE').length,
  };
  summary.percentage = summary.total > 0 ? Number(((summary.present / summary.total) * 100).toFixed(1)) : 0;

  res.json({
    success: true,
    section,
    attendance_date: date,
    period_index: periodIndex,
    summary,
    data: students,
  });
});

/**
 * Bulk save attendance atomically inside a transaction.
 * Optionally notifies parents of absent students via notifications table.
 */
const saveAttendance = asyncHandler(async (req, res) => {
  requireFields(req.body, ['section_id', 'attendance_date']);
  const sectionId = positiveInt(req.body.section_id, 'section_id');
  const date = validDateStr(req.body.attendance_date, 'attendance_date');
  const periodIndex = Number(req.body.period_index || 0);
  const subjectId = optionalPositiveInt(req.body.subject_id, 'subject_id');
  const records = Array.isArray(req.body.records) ? req.body.records : [];
  if (records.length === 0) throw badRequest('records array is required');

  const section = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!section) throw badRequest('Invalid section_id for this school');

  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (!scope.sectionIds.includes(sectionId)) {
      throw forbidden('Access denied: cannot mark attendance outside your assigned sections');
    }
  }

  let yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!yearId) {
    const cy = await getCurrentAcademicYear(req.schoolId);
    yearId = cy.academic_year_id;
  }

  const savedCount = await db.withTransaction(async (conn) => {
    let count = 0;
    for (const r of records) {
      const studentId = positiveInt(r.student_id, 'student_id');
      const status = String(r.status || 'PRESENT').toUpperCase();
      if (!['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY'].includes(status)) {
        throw badRequest(`Invalid attendance status: ${status}`);
      }
      await conn.execute(
        `INSERT INTO attendance (school_id, academic_year_id, class_id, section_id, student_id, subject_id, period_index, attendance_date, status, remarks, source, marked_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = VALUES(remarks), marked_by_user_id = VALUES(marked_by_user_id)`,
        [req.schoolId, yearId, section.class_id, sectionId, studentId, subjectId, periodIndex, date, status, r.remarks || null, req.user.user_id]
      );
      count++;

      // Notify linked parents if requested and student is ABSENT
      if (req.body.notify_absent_parents && status === 'ABSENT') {
        const [parentUsers] = await conn.execute(
          `SELECT g.user_id, CONCAT(s.first_name, ' ', s.last_name) AS student_name
           FROM parent_student ps
           INNER JOIN student_guardians g ON g.parent_id = ps.parent_id
           INNER JOIN students s ON s.student_id = ps.student_id
           WHERE ps.student_id = ? AND ps.school_id = ? AND ps.status = 'ACTIVE' AND g.user_id IS NOT NULL`,
          [studentId, req.schoolId]
        );
        for (const pu of parentUsers) {
          await conn.execute(
            `INSERT INTO notifications (school_id, user_id, title, message, type, link)
             VALUES (?, ?, ?, ?, 'ATTENDANCE', '/parent/attendance')`,
            [req.schoolId, pu.user_id, `Attendance Alert: ${pu.student_name}`, `${pu.student_name} was marked ABSENT on ${date}.`]
          );
        }
      }
    }

    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'SAVE_ATTENDANCE', module: 'ATTENDANCE', recordId: `${sectionId}:${date}`, newValue: { section_id: sectionId, date, count }, ipAddress: req.ip }, conn);
    return count;
  });

  res.json({ success: true, saved_count: savedCount, attendance_date: date, section_id: sectionId });
});

const getAttendanceHistory = asyncHandler(async (req, res) => {
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const params = [req.schoolId];
  let sql = `
    SELECT a.attendance_date, a.section_id, sec.name AS section_name, c.class_id, c.name AS class_name,
           COUNT(*) AS total_marked,
           SUM(CASE WHEN a.status = 'PRESENT' THEN 1 ELSE 0 END) AS present_count,
           SUM(CASE WHEN a.status = 'ABSENT' THEN 1 ELSE 0 END) AS absent_count,
           SUM(CASE WHEN a.status IN ('LEAVE','LATE') THEN 1 ELSE 0 END) AS leave_late_count
    FROM attendance a
    INNER JOIN sections sec ON sec.section_id = a.section_id
    INNER JOIN classes c ON c.class_id = a.class_id
    WHERE a.school_id = ?
  `;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (scope.sectionIds.length === 0) return res.json({ success: true, data: [] });
    sql += ` AND a.section_id IN (${scope.sectionIds.map(() => '?').join(',')})`;
    params.push(...scope.sectionIds);
  }
  if (sectionId) {
    sql += ' AND a.section_id = ?';
    params.push(sectionId);
  }
  sql += ' GROUP BY a.attendance_date, a.section_id, sec.name, c.class_id, c.name ORDER BY a.attendance_date DESC LIMIT 50';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const getAbsenteesReport = asyncHandler(async (req, res) => {
  const date = req.query.date ? validDateStr(req.query.date, 'date') : null;
  const params = [req.schoolId];
  let sql = `
    SELECT a.attendance_id, a.attendance_date, a.status, a.remarks,
           s.student_id, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
           c.name AS class_name, sec.name AS section_name
    FROM attendance a
    INNER JOIN students s ON s.student_id = a.student_id
    INNER JOIN classes c ON c.class_id = a.class_id
    INNER JOIN sections sec ON sec.section_id = a.section_id
    WHERE a.school_id = ? AND a.status = 'ABSENT'
  `;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (scope.sectionIds.length === 0) return res.json({ success: true, data: [] });
    sql += ` AND a.section_id IN (${scope.sectionIds.map(() => '?').join(',')})`;
    params.push(...scope.sectionIds);
  }
  if (date) {
    sql += ' AND a.attendance_date = ?';
    params.push(date);
  }
  sql += ' ORDER BY a.attendance_date DESC, c.numeric_order ASC LIMIT 100';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

module.exports = {
  getAttendanceRegister,
  saveAttendance,
  getAttendanceHistory,
  getAbsenteesReport,
};
