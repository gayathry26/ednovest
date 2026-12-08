const db = require('../config/database');
const { asyncHandler, badRequest, forbidden, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, validDateStr } = require('../validators/validators');
const { getCurrentAcademicYear, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { getFacultyScope } = require('../middleware/schoolMiddleware');
const { logAudit } = require('../utils/audit');

const listHomework = asyncHandler(async (req, res) => {
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const params = [req.schoolId];
  let sql = `
    SELECT hw.*, c.name AS class_name, sec.name AS section_name, sub.name AS subject_name,
           CONCAT(u.first_name, ' ', u.last_name) AS faculty_name,
           (SELECT COUNT(*) FROM assignments a WHERE a.homework_id = hw.homework_id) AS submission_count
    FROM homework hw
    INNER JOIN classes c ON c.class_id = hw.class_id
    INNER JOIN sections sec ON sec.section_id = hw.section_id
    INNER JOIN subjects sub ON sub.subject_id = hw.subject_id
    LEFT JOIN faculty f ON f.faculty_id = hw.faculty_id
    LEFT JOIN users u ON u.user_id = f.user_id
    WHERE hw.school_id = ?
  `;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (scope.sectionIds.length === 0) return res.json({ success: true, data: [] });
    sql += ` AND hw.section_id IN (${scope.sectionIds.map(() => '?').join(',')})`;
    params.push(...scope.sectionIds);
  }
  if (sectionId) {
    sql += ' AND hw.section_id = ?';
    params.push(sectionId);
  }
  sql += ' ORDER BY hw.due_date DESC, hw.homework_id DESC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createHomework = asyncHandler(async (req, res) => {
  requireFields(req.body, ['section_id', 'subject_id', 'title', 'description', 'due_date']);
  const sectionId = positiveInt(req.body.section_id, 'section_id');
  const subjectId = positiveInt(req.body.subject_id, 'subject_id');
  const dueDate = validDateStr(req.body.due_date, 'due_date');

  const sec = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!sec) throw notFound('section_id not found');

  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (!scope.sectionIds.includes(sectionId)) {
      throw forbidden('Access denied: cannot assign homework to unassigned section');
    }
  }

  let yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!yearId) {
    const cy = await getCurrentAcademicYear(req.schoolId);
    yearId = cy.academic_year_id;
  }

  const facultyId = req.user.faculty_id || optionalPositiveInt(req.body.faculty_id, 'faculty_id');
  const [resIns] = await db.execute(
    `INSERT INTO homework (school_id, academic_year_id, class_id, section_id, subject_id, faculty_id, title, description, due_date, max_marks, attachment_url, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    [req.schoolId, yearId, sec.class_id, sectionId, subjectId, facultyId, String(req.body.title).trim(), String(req.body.description).trim(), dueDate, Number(req.body.max_marks || 20), req.body.attachment_url || null]
  );

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_HOMEWORK', module: 'HOMEWORK', recordId: resIns.insertId, newValue: { section_id: sectionId, subject_id: subjectId, title: req.body.title }, ipAddress: req.ip });
  res.status(201).json({ success: true, homework_id: resIns.insertId });
});

const listSubmissions = asyncHandler(async (req, res) => {
  const homeworkId = toIntId(req.params.homeworkId, 'homework_id');
  const [rows] = await db.execute(
    `SELECT a.*, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name, s.roll_number
     FROM assignments a
     INNER JOIN students s ON s.student_id = a.student_id
     WHERE a.homework_id = ? AND a.school_id = ?
     ORDER BY a.submitted_at DESC`,
    [homeworkId, req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const gradeSubmission = asyncHandler(async (req, res) => {
  const assignmentId = toIntId(req.params.assignmentId, 'assignment_id');
  if (req.body.marks_obtained === undefined) throw badRequest('marks_obtained is required');
  const [resUpd] = await db.execute(
    `UPDATE assignments SET marks_obtained = ?, feedback = ?, status = 'GRADED', graded_by_user_id = ?
     WHERE assignment_id = ? AND school_id = ?`,
    [Number(req.body.marks_obtained), req.body.feedback || null, req.user.user_id, assignmentId, req.schoolId]
  );
  if (resUpd.affectedRows === 0) throw notFound('Assignment submission not found');
  res.json({ success: true, assignment_id: assignmentId });
});

module.exports = {
  listHomework,
  createHomework,
  listSubmissions,
  gradeSubmission,
};
