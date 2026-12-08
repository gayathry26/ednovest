const db = require('../config/database');
const { asyncHandler, badRequest, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt } = require('../validators/validators');
const { getCurrentAcademicYear, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { getFacultyScope } = require('../middleware/schoolMiddleware');
const { logAudit } = require('../utils/audit');

const listTimetables = asyncHandler(async (req, res) => {
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const params = [req.schoolId];
  let sql = `
    SELECT t.*, c.name AS class_name, sec.name AS section_name, ay.name AS academic_year_name,
           (SELECT COUNT(*) FROM timetable_periods tp WHERE tp.timetable_id = t.timetable_id) AS period_count
    FROM timetables t
    INNER JOIN classes c ON c.class_id = t.class_id
    INNER JOIN sections sec ON sec.section_id = t.section_id
    INNER JOIN academic_years ay ON ay.academic_year_id = t.academic_year_id
    WHERE t.school_id = ?
  `;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (scope.sectionIds.length === 0) return res.json({ success: true, data: [] });
    sql += ` AND t.section_id IN (${scope.sectionIds.map(() => '?').join(',')})`;
    params.push(...scope.sectionIds);
  }
  if (sectionId) {
    sql += ' AND t.section_id = ?';
    params.push(sectionId);
  }
  sql += ' ORDER BY c.numeric_order ASC, sec.name ASC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const getTimetablePeriods = asyncHandler(async (req, res) => {
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const facultyId = optionalPositiveInt(req.query.faculty_id, 'faculty_id');
  const params = [req.schoolId];
  let sql = `
    SELECT tp.*, sub.name AS subject_name, sub.code AS subject_code,
           CONCAT(u.first_name, ' ', u.last_name) AS faculty_name,
           sec.name AS section_name, c.class_id, c.name AS class_name
    FROM timetable_periods tp
    INNER JOIN subjects sub ON sub.subject_id = tp.subject_id
    INNER JOIN faculty f ON f.faculty_id = tp.faculty_id
    INNER JOIN users u ON u.user_id = f.user_id
    INNER JOIN sections sec ON sec.section_id = tp.section_id
    INNER JOIN classes c ON c.class_id = sec.class_id
    WHERE tp.school_id = ?
  `;
  if (req.user.role_code === 'FACULTY') {
    sql += ' AND tp.faculty_id = ?';
    params.push(req.user.faculty_id || 0);
  } else {
    if (sectionId) {
      sql += ' AND tp.section_id = ?';
      params.push(sectionId);
    }
    if (facultyId) {
      sql += ' AND tp.faculty_id = ?';
      params.push(facultyId);
    }
  }
  sql += ` ORDER BY FIELD(tp.day_of_week, 'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'), tp.period_index ASC`;
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createTimetablePeriod = asyncHandler(async (req, res) => {
  requireFields(req.body, ['section_id', 'subject_id', 'faculty_id', 'day_of_week', 'period_index']);
  const sectionId = positiveInt(req.body.section_id, 'section_id');
  const subjectId = positiveInt(req.body.subject_id, 'subject_id');
  const facultyId = positiveInt(req.body.faculty_id, 'faculty_id');
  const periodIndex = positiveInt(req.body.period_index, 'period_index');
  const dayOfWeek = String(req.body.day_of_week).toUpperCase().trim();

  const sec = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!sec) throw notFound('section_id not found');

  let yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!yearId) {
    const cy = await getCurrentAcademicYear(req.schoolId);
    yearId = cy.academic_year_id;
  }

  // Check faculty conflict at same day & period
  const [conflicts] = await db.execute(
    `SELECT period_id FROM timetable_periods
     WHERE school_id = ? AND academic_year_id = ? AND faculty_id = ? AND day_of_week = ? AND period_index = ?`,
    [req.schoolId, yearId, facultyId, dayOfWeek, periodIndex]
  );
  if (conflicts.length > 0) {
    throw badRequest('Faculty conflict: this faculty member is already scheduled at this day and period');
  }

  // Find or create parent timetable header for this section
  let [[tt]] = await db.execute(
    'SELECT timetable_id FROM timetables WHERE school_id = ? AND section_id = ? AND academic_year_id = ? LIMIT 1',
    [req.schoolId, sectionId, yearId]
  );
  let timetableId = tt?.timetable_id;
  if (!timetableId) {
    const [tRes] = await db.execute(
      `INSERT INTO timetables (school_id, academic_year_id, class_id, section_id, timetable_name, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?)`,
      [req.schoolId, yearId, sec.class_id, sectionId, `${sec.class_name} - ${sec.name} Timetable`, req.user.user_id]
    );
    timetableId = tRes.insertId;
  }

  const [pRes] = await db.execute(
    `INSERT INTO timetable_periods (school_id, timetable_id, academic_year_id, section_id, subject_id, faculty_id, day_of_week, period_index, start_time, end_time, room_number)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.schoolId, timetableId, yearId, sectionId, subjectId, facultyId, dayOfWeek, periodIndex, req.body.start_time || '08:30', req.body.end_time || '09:15', req.body.room_number || sec.room_number]
  );

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_TIMETABLE_PERIOD', module: 'TIMETABLE', recordId: pRes.insertId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, period_id: pRes.insertId, timetable_id: timetableId });
});

const deleteTimetablePeriod = asyncHandler(async (req, res) => {
  const periodId = toIntId(req.params.periodId, 'period_id');
  const [resDel] = await db.execute('DELETE FROM timetable_periods WHERE period_id = ? AND school_id = ?', [periodId, req.schoolId]);
  if (resDel.affectedRows === 0) throw notFound('Period not found');
  res.json({ success: true, period_id: periodId });
});

module.exports = {
  listTimetables,
  getTimetablePeriods,
  createTimetablePeriod,
  deleteTimetablePeriod,
};
