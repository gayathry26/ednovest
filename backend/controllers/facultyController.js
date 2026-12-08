const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { asyncHandler, badRequest, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt } = require('../validators/validators');
const { getCurrentAcademicYear, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { logAudit } = require('../utils/audit');

const listFaculty = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT f.faculty_id, f.school_id, f.user_id, f.employee_id, f.department_id,
            d.name AS department_name, f.designation, f.qualification, f.specialization,
            f.basic_salary, f.joining_date, f.status,
            u.first_name, u.last_name, CONCAT(u.first_name, ' ', u.last_name) AS full_name,
            u.email, u.phone,
            (SELECT COUNT(*) FROM faculty_class_assignments fca WHERE fca.faculty_id = f.faculty_id AND fca.status = 'ACTIVE') AS active_assignments
     FROM faculty f
     INNER JOIN users u ON u.user_id = f.user_id
     LEFT JOIN departments d ON d.department_id = f.department_id
     WHERE f.school_id = ?
     ORDER BY f.faculty_id ASC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createFaculty = asyncHandler(async (req, res) => {
  requireFields(req.body, ['first_name', 'last_name', 'email']);
  const deptId = optionalPositiveInt(req.body.department_id, 'department_id');
  const employeeId = req.body.employee_id || `FAC-${Date.now().toString().slice(-5)}`;

  const created = await db.withTransaction(async (conn) => {
    const [[facRole]] = await conn.execute(
      "SELECT role_id FROM roles WHERE school_id = ? AND role_code = 'FACULTY' LIMIT 1",
      [req.schoolId]
    );
    const pwHash = await bcrypt.hash(String(req.body.password || 'password123'), 10);
    const [uRes] = await conn.execute(
      `INSERT INTO users (school_id, primary_role_id, email, username, password_hash, first_name, last_name, phone, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [req.schoolId, facRole.role_id, String(req.body.email).trim().toLowerCase(), employeeId.toLowerCase(), pwHash, String(req.body.first_name).trim(), String(req.body.last_name).trim(), req.body.phone || null]
    );
    const userId = uRes.insertId;
    await conn.execute('INSERT INTO user_roles (user_id, role_id, school_id) VALUES (?, ?, ?)', [userId, facRole.role_id, req.schoolId]);

    const [fRes] = await conn.execute(
      `INSERT INTO faculty (school_id, user_id, employee_id, department_id, designation, qualification, specialization, basic_salary, joining_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), 'ACTIVE')`,
      [req.schoolId, userId, employeeId, deptId, req.body.designation || 'Faculty', req.body.qualification || 'M.Sc, B.Ed', req.body.specialization || 'General', Number(req.body.basic_salary || 45000)]
    );
    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_FACULTY', module: 'FACULTY', recordId: fRes.insertId, newValue: { employee_id: employeeId, email: req.body.email }, ipAddress: req.ip }, conn);
    return { faculty_id: fRes.insertId, user_id: userId, employee_id: employeeId };
  });

  res.status(201).json({ success: true, ...created });
});

const listStaff = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT st.*, d.name AS department_name,
            u.first_name, u.last_name, CONCAT(u.first_name, ' ', u.last_name) AS full_name,
            u.email, u.phone
     FROM staff st
     INNER JOIN users u ON u.user_id = st.user_id
     LEFT JOIN departments d ON d.department_id = st.department_id
     WHERE st.school_id = ?
     ORDER BY st.staff_id ASC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const listAssignments = asyncHandler(async (req, res) => {
  const facultyId = optionalPositiveInt(req.query.faculty_id, 'faculty_id');
  const params = [req.schoolId];
  let sql = `
    SELECT fca.*, CONCAT(u.first_name, ' ', u.last_name) AS faculty_name, f.employee_id,
           c.name AS class_name, sec.name AS section_name, sub.name AS subject_name, ay.name AS academic_year_name
    FROM faculty_class_assignments fca
    INNER JOIN faculty f ON f.faculty_id = fca.faculty_id
    INNER JOIN users u ON u.user_id = f.user_id
    INNER JOIN classes c ON c.class_id = fca.class_id
    INNER JOIN sections sec ON sec.section_id = fca.section_id
    INNER JOIN academic_years ay ON ay.academic_year_id = fca.academic_year_id
    LEFT JOIN subjects sub ON sub.subject_id = fca.subject_id
    WHERE fca.school_id = ? AND fca.status = 'ACTIVE'
  `;
  if (facultyId) {
    sql += ' AND fca.faculty_id = ?';
    params.push(facultyId);
  }
  sql += ' ORDER BY c.numeric_order ASC, sec.name ASC, fca.assignment_id DESC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createAssignment = asyncHandler(async (req, res) => {
  requireFields(req.body, ['faculty_id', 'class_id', 'section_id']);
  const facultyId = positiveInt(req.body.faculty_id, 'faculty_id');
  const classId = positiveInt(req.body.class_id, 'class_id');
  const sectionId = positiveInt(req.body.section_id, 'section_id');
  const subjectId = optionalPositiveInt(req.body.subject_id, 'subject_id');

  const [[fac]] = await db.execute('SELECT faculty_id FROM faculty WHERE faculty_id = ? AND school_id = ?', [facultyId, req.schoolId]);
  if (!fac) throw notFound('faculty_id not found in this school');

  const sec = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!sec || sec.class_id !== classId) throw badRequest('section_id does not belong to class_id in this school');

  let yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!yearId) {
    const cy = await getCurrentAcademicYear(req.schoolId);
    yearId = cy.academic_year_id;
  }

  const assignmentRole = req.body.assignment_role === 'CLASS_TEACHER' ? 'CLASS_TEACHER' : 'SUBJECT_TEACHER';

  const assignmentId = await db.withTransaction(async (conn) => {
    const [insRes] = await conn.execute(
      `INSERT INTO faculty_class_assignments (school_id, academic_year_id, faculty_id, class_id, section_id, subject_id, assignment_role, periods_per_week, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [req.schoolId, yearId, facultyId, classId, sectionId, subjectId, assignmentRole, Number(req.body.periods_per_week || 5)]
    );

    await conn.execute(
      `INSERT INTO faculty_section_assignments (school_id, academic_year_id, faculty_id, class_id, section_id, is_class_teacher, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
       ON DUPLICATE KEY UPDATE is_class_teacher = GREATEST(is_class_teacher, VALUES(is_class_teacher)), status = 'ACTIVE'`,
      [req.schoolId, yearId, facultyId, classId, sectionId, assignmentRole === 'CLASS_TEACHER' ? 1 : 0]
    );

    if (subjectId) {
      await conn.execute(
        'INSERT IGNORE INTO faculty_subjects (school_id, faculty_id, subject_id) VALUES (?, ?, ?)',
        [req.schoolId, facultyId, subjectId]
      );
    }

    if (assignmentRole === 'CLASS_TEACHER') {
      await conn.execute('UPDATE sections SET class_teacher_id = ? WHERE section_id = ? AND school_id = ?', [facultyId, sectionId, req.schoolId]);
    }

    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'ASSIGN_FACULTY', module: 'FACULTY', recordId: insRes.insertId, newValue: { faculty_id: facultyId, class_id: classId, section_id: sectionId, subject_id: subjectId }, ipAddress: req.ip }, conn);
    return insRes.insertId;
  });

  res.status(201).json({ success: true, assignment_id: assignmentId });
});

/**
 * Immediate access revocation when a faculty assignment is removed!
 */
const deleteAssignment = asyncHandler(async (req, res) => {
  const assignmentId = toIntId(req.params.assignmentId, 'assignment_id');

  await db.withTransaction(async (conn) => {
    const [[existing]] = await conn.execute(
      'SELECT * FROM faculty_class_assignments WHERE assignment_id = ? AND school_id = ?',
      [assignmentId, req.schoolId]
    );
    if (!existing) throw notFound('Faculty assignment not found');

    await conn.execute('DELETE FROM faculty_class_assignments WHERE assignment_id = ? AND school_id = ?', [assignmentId, req.schoolId]);

    // Check if faculty still has any active assignment in that section
    const [[remaining]] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM faculty_class_assignments
       WHERE faculty_id = ? AND section_id = ? AND school_id = ? AND status = 'ACTIVE'`,
      [existing.faculty_id, existing.section_id, req.schoolId]
    );
    if (remaining.cnt === 0) {
      await conn.execute(
        'DELETE FROM faculty_section_assignments WHERE faculty_id = ? AND section_id = ? AND school_id = ?',
        [existing.faculty_id, existing.section_id, req.schoolId]
      );
    }

    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'REVOKE_FACULTY_ASSIGNMENT', module: 'FACULTY', recordId: assignmentId, previousValue: existing, ipAddress: req.ip }, conn);
  });

  res.json({ success: true, assignment_id: assignmentId });
});

module.exports = {
  listFaculty,
  createFaculty,
  listStaff,
  listAssignments,
  createAssignment,
  deleteAssignment,
};
