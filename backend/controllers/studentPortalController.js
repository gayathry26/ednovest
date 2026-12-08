const db = require('../config/database');
const { asyncHandler, forbidden, notFound } = require('../utils/httpError');
const { requireFields, positiveInt } = require('../validators/validators');

const getStudentSelfOverview = asyncHandler(async (req, res) => {
  const studentId = req.user.student_id;
  if (!studentId) throw forbidden('No linked student profile for this account');

  const [[profile]] = await db.execute(
    `SELECT s.*, CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            c.name AS class_name, sec.name AS section_name, ay.name AS academic_year_name
     FROM students s
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
     WHERE s.student_id = ? AND s.school_id = ? LIMIT 1`,
    [studentId, req.schoolId]
  );

  const [attendance] = await db.execute(
    'SELECT attendance_id, attendance_date, status, remarks FROM attendance WHERE student_id = ? AND school_id = ? ORDER BY attendance_date DESC LIMIT 60',
    [studentId, req.schoolId]
  );
  const [timetable] = await db.execute(
    `SELECT tp.period_id, tp.day_of_week, tp.period_index, tp.start_time, tp.end_time, tp.room_number,
            sub.name AS subject_name, CONCAT(u.first_name, ' ', u.last_name) AS faculty_name
     FROM timetable_periods tp
     INNER JOIN subjects sub ON sub.subject_id = tp.subject_id
     INNER JOIN faculty f ON f.faculty_id = tp.faculty_id
     INNER JOIN users u ON u.user_id = f.user_id
     WHERE tp.section_id = ? AND tp.school_id = ?
     ORDER BY FIELD(tp.day_of_week,'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'), tp.period_index ASC`,
    [profile.section_id, req.schoolId]
  );
  const [homework] = await db.execute(
    `SELECT hw.homework_id, hw.title, hw.description, hw.due_date, hw.max_marks, sub.name AS subject_name,
            a.assignment_id, a.status AS submission_status, a.marks_obtained, a.feedback
     FROM homework hw
     INNER JOIN subjects sub ON sub.subject_id = hw.subject_id
     LEFT JOIN assignments a ON a.homework_id = hw.homework_id AND a.student_id = ?
     WHERE hw.section_id = ? AND hw.school_id = ?
     ORDER BY hw.due_date DESC`,
    [studentId, profile.section_id, req.schoolId]
  );
  const [reportCards] = await db.execute(
    `SELECT rc.*, e.name AS exam_name, e.term AS exam_term
     FROM report_cards rc
     INNER JOIN examinations e ON e.examination_id = rc.examination_id
     WHERE rc.student_id = ? AND rc.school_id = ? AND rc.status = 'PUBLISHED'
     ORDER BY rc.published_at DESC`,
    [studentId, req.schoolId]
  );
  const [announcements] = await db.execute(
    "SELECT * FROM announcements WHERE school_id = ? AND target_audience IN ('ALL','STUDENTS','STUDENT') ORDER BY published_at DESC LIMIT 15",
    [req.schoolId]
  );

  res.json({ success: true, data: { profile, attendance, timetable, homework, report_cards: reportCards, announcements } });
});

const submitOwnHomework = asyncHandler(async (req, res) => {
  const studentId = req.user.student_id;
  if (!studentId) throw forbidden('Student profile not found');
  requireFields(req.body, ['homework_id', 'submission_text']);
  const homeworkId = positiveInt(req.body.homework_id, 'homework_id');

  const [[hw]] = await db.execute(
    'SELECT homework_id FROM homework WHERE homework_id = ? AND section_id = ? AND school_id = ?',
    [homeworkId, req.user.student_profile.section_id, req.schoolId]
  );
  if (!hw) throw notFound('Homework not found for your section');

  await db.execute(
    `INSERT INTO assignments (school_id, homework_id, student_id, submission_text, attachment_url, status)
     VALUES (?, ?, ?, ?, ?, 'SUBMITTED')
     ON DUPLICATE KEY UPDATE submission_text = VALUES(submission_text), status = 'SUBMITTED', submitted_at = NOW()`,
    [req.schoolId, homeworkId, studentId, String(req.body.submission_text).trim(), req.body.attachment_url || null]
  );

  res.status(201).json({ success: true, homework_id: homeworkId, student_id: studentId });
});

module.exports = { getStudentSelfOverview, submitOwnHomework };
