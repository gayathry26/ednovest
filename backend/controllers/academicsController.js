const db = require('../config/database');
const { asyncHandler, badRequest, notFound } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, validDateStr } = require('../validators/validators');
const { verifyClassBelongsToSchool } = require('../repositories/academicRepository');
const { getFacultyScope } = require('../middleware/schoolMiddleware');
const { logAudit } = require('../utils/audit');

const getAcademicYears = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    'SELECT * FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, start_date DESC',
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createAcademicYear = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'start_date', 'end_date']);
  const startDate = validDateStr(req.body.start_date, 'start_date');
  const endDate = validDateStr(req.body.end_date, 'end_date');
  const isCurrent = req.body.is_current ? 1 : 0;

  const yearId = await db.withTransaction(async (conn) => {
    if (isCurrent) {
      await conn.execute('UPDATE academic_years SET is_current = 0 WHERE school_id = ?', [req.schoolId]);
    }
    const [resIns] = await conn.execute(
      'INSERT INTO academic_years (school_id, name, start_date, end_date, is_current, status) VALUES (?, ?, ?, ?, ?, ?)',
      [req.schoolId, String(req.body.name).trim(), startDate, endDate, isCurrent, 'ACTIVE']
    );
    return resIns.insertId;
  });

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_ACADEMIC_YEAR', module: 'ACADEMICS', recordId: yearId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, academic_year_id: yearId });
});

const getSemesters = asyncHandler(async (req, res) => {
  const yearId = optionalPositiveInt(req.query.academic_year_id, 'academic_year_id');
  const params = [req.schoolId];
  let sql = `SELECT sem.*, ay.name AS academic_year_name
             FROM semesters sem
             INNER JOIN academic_years ay ON ay.academic_year_id = sem.academic_year_id
             WHERE sem.school_id = ?`;
  if (yearId) {
    sql += ' AND sem.academic_year_id = ?';
    params.push(yearId);
  }
  sql += ' ORDER BY ay.start_date DESC, sem.term_order ASC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createSemester = asyncHandler(async (req, res) => {
  requireFields(req.body, ['academic_year_id', 'name', 'start_date', 'end_date']);
  const academicYearId = positiveInt(req.body.academic_year_id, 'academic_year_id');
  const [ayRows] = await db.execute('SELECT academic_year_id FROM academic_years WHERE academic_year_id = ? AND school_id = ?', [academicYearId, req.schoolId]);
  if (!ayRows[0]) throw notFound('Academic year not found for this school');

  const [resIns] = await db.execute(
    'INSERT INTO semesters (school_id, academic_year_id, name, term_order, start_date, end_date, is_current) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.schoolId, academicYearId, String(req.body.name).trim(), Number(req.body.term_order || 1), validDateStr(req.body.start_date, 'start_date'), validDateStr(req.body.end_date, 'end_date'), req.body.is_current ? 1 : 0]
  );
  res.status(201).json({ success: true, semester_id: resIns.insertId });
});

const getDepartments = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT d.*,
            (SELECT COUNT(*) FROM faculty f WHERE f.department_id = d.department_id AND f.school_id = d.school_id) AS faculty_count
     FROM departments d
     WHERE d.school_id = ?
     ORDER BY d.name ASC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createDepartment = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name']);
  const [resIns] = await db.execute(
    'INSERT INTO departments (school_id, name, code, description, status) VALUES (?, ?, ?, ?, ?)',
    [req.schoolId, String(req.body.name).trim(), req.body.code || null, req.body.description || null, 'ACTIVE']
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_DEPARTMENT', module: 'ACADEMICS', recordId: resIns.insertId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, department_id: resIns.insertId });
});

const getClasses = asyncHandler(async (req, res) => {
  let allowedClassIds = null;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    allowedClassIds = scope.classIds;
    if (allowedClassIds.length === 0) {
      return res.json({ success: true, data: [] });
    }
  }
  const params = [req.schoolId];
  let sql = `
    SELECT c.*, ay.name AS academic_year_name,
           (SELECT COUNT(*) FROM sections sec WHERE sec.class_id = c.class_id AND sec.is_active = 1) AS section_count,
           (SELECT COUNT(*) FROM students st WHERE st.class_id = c.class_id AND st.status = 'ACTIVE') AS student_count
    FROM classes c
    LEFT JOIN academic_years ay ON ay.academic_year_id = c.academic_year_id
    WHERE c.school_id = ?
  `;
  if (allowedClassIds) {
    sql += ` AND c.class_id IN (${allowedClassIds.map(() => '?').join(',')})`;
    params.push(...allowedClassIds);
  }
  sql += ' ORDER BY c.numeric_order ASC, c.class_id ASC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createClass = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name']);
  const yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  const [resIns] = await db.execute(
    'INSERT INTO classes (school_id, academic_year_id, name, numeric_order, stream, is_active) VALUES (?, ?, ?, ?, ?, 1)',
    [req.schoolId, yearId, String(req.body.name).trim(), Number(req.body.numeric_order || 1), req.body.stream || 'General']
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_CLASS', module: 'ACADEMICS', recordId: resIns.insertId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, class_id: resIns.insertId });
});

const getSections = asyncHandler(async (req, res) => {
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  let allowedSectionIds = null;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    allowedSectionIds = scope.sectionIds;
    if (allowedSectionIds.length === 0) {
      return res.json({ success: true, data: [] });
    }
  }

  const params = [req.schoolId];
  let sql = `
    SELECT sec.*, c.name AS class_name,
           CONCAT(u.first_name, ' ', u.last_name) AS class_teacher_name,
           (SELECT COUNT(*) FROM students st WHERE st.section_id = sec.section_id AND st.status = 'ACTIVE') AS student_count
    FROM sections sec
    INNER JOIN classes c ON c.class_id = sec.class_id
    LEFT JOIN faculty f ON f.faculty_id = sec.class_teacher_id
    LEFT JOIN users u ON u.user_id = f.user_id
    WHERE sec.school_id = ?
  `;
  if (classId) {
    sql += ' AND sec.class_id = ?';
    params.push(classId);
  }
  if (allowedSectionIds) {
    sql += ` AND sec.section_id IN (${allowedSectionIds.map(() => '?').join(',')})`;
    params.push(...allowedSectionIds);
  }
  sql += ' ORDER BY c.numeric_order ASC, sec.name ASC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createSection = asyncHandler(async (req, res) => {
  requireFields(req.body, ['class_id', 'name']);
  const classId = positiveInt(req.body.class_id, 'class_id');
  const cls = await verifyClassBelongsToSchool(classId, req.schoolId);
  if (!cls) throw notFound('Class not found for this school');

  const teacherId = optionalPositiveInt(req.body.class_teacher_id, 'class_teacher_id');
  if (teacherId) {
    const [fac] = await db.execute('SELECT faculty_id FROM faculty WHERE faculty_id = ? AND school_id = ?', [teacherId, req.schoolId]);
    if (!fac[0]) throw badRequest('class_teacher_id does not belong to this school');
  }

  const [resIns] = await db.execute(
    'INSERT INTO sections (school_id, class_id, name, room_number, class_teacher_id, capacity, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
    [req.schoolId, classId, String(req.body.name).trim(), req.body.room_number || 'Room 101', teacherId, Number(req.body.capacity || 40)]
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_SECTION', module: 'ACADEMICS', recordId: resIns.insertId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, section_id: resIns.insertId, class_id: classId });
});

const getSubjects = asyncHandler(async (req, res) => {
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const params = [req.schoolId];
  let sql = `
    SELECT sub.*, c.name AS class_name, d.name AS department_name
    FROM subjects sub
    LEFT JOIN classes c ON c.class_id = sub.class_id
    LEFT JOIN departments d ON d.department_id = sub.department_id
    WHERE sub.school_id = ?
  `;
  if (classId) {
    sql += ' AND (sub.class_id = ? OR sub.class_id IS NULL)';
    params.push(classId);
  }
  sql += ' ORDER BY sub.name ASC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createSubject = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name']);
  const classId = optionalPositiveInt(req.body.class_id, 'class_id');
  const deptId = optionalPositiveInt(req.body.department_id, 'department_id');
  if (classId) {
    const cls = await verifyClassBelongsToSchool(classId, req.schoolId);
    if (!cls) throw notFound('class_id not found in this school');
  }

  const [resIns] = await db.execute(
    'INSERT INTO subjects (school_id, class_id, department_id, name, code, subject_type, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
    [req.schoolId, classId, deptId, String(req.body.name).trim(), req.body.code || null, req.body.subject_type || 'CORE']
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_SUBJECT', module: 'ACADEMICS', recordId: resIns.insertId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, subject_id: resIns.insertId });
});

module.exports = {
  getAcademicYears,
  createAcademicYear,
  getSemesters,
  createSemester,
  getDepartments,
  createDepartment,
  getClasses,
  createClass,
  getSections,
  createSection,
  getSubjects,
  createSubject,
};
