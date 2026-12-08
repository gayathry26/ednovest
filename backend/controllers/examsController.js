const db = require('../config/database');
const { asyncHandler, badRequest, forbidden, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, validDateStr } = require('../validators/validators');
const { getCurrentAcademicYear, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { getFacultyScope } = require('../middleware/schoolMiddleware');
const { calculateGrade } = require('../utils/grading');
const { generateReportCardPdf } = require('../services/pdfService');
const { logAudit } = require('../utils/audit');

const listExaminations = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT e.*, ay.name AS academic_year_name, sem.name AS semester_name,
            (SELECT COUNT(*) FROM examination_subjects es WHERE es.examination_id = e.examination_id) AS subject_count,
            (SELECT COUNT(*) FROM marks m WHERE m.examination_id = e.examination_id) AS marks_count,
            (SELECT COUNT(*) FROM report_cards rc WHERE rc.examination_id = e.examination_id) AS report_card_count
     FROM examinations e
     INNER JOIN academic_years ay ON ay.academic_year_id = e.academic_year_id
     LEFT JOIN semesters sem ON sem.semester_id = e.semester_id
     WHERE e.school_id = ?
     ORDER BY e.start_date DESC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createExamination = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'start_date', 'end_date']);
  let yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!yearId) {
    const cy = await getCurrentAcademicYear(req.schoolId);
    yearId = cy.academic_year_id;
  }
  const semId = optionalPositiveInt(req.body.semester_id, 'semester_id');
  const [resIns] = await db.execute(
    `INSERT INTO examinations (school_id, academic_year_id, semester_id, name, term, category, board, start_date, end_date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED')`,
    [req.schoolId, yearId, semId, String(req.body.name).trim(), req.body.term || 'TERM 1', req.body.category || 'SUMMATIVE', req.body.board || 'CBSE', validDateStr(req.body.start_date, 'start_date'), validDateStr(req.body.end_date, 'end_date')]
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_EXAMINATION', module: 'EXAMINATIONS', recordId: resIns.insertId, newValue: req.body, ipAddress: req.ip });
  res.status(201).json({ success: true, examination_id: resIns.insertId });
});

const getExamSchedule = asyncHandler(async (req, res) => {
  const examId = toIntId(req.params.examId, 'examination_id');
  const [rows] = await db.execute(
    `SELECT es.*, sub.name AS subject_name, sub.code AS subject_code, c.name AS class_name
     FROM examination_subjects es
     INNER JOIN subjects sub ON sub.subject_id = es.subject_id
     LEFT JOIN classes c ON c.class_id = es.class_id
     WHERE es.examination_id = ? AND es.school_id = ?
     ORDER BY es.exam_date ASC`,
    [examId, req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const addExamSubject = asyncHandler(async (req, res) => {
  const examId = toIntId(req.params.examId, 'examination_id');
  requireFields(req.body, ['subject_id', 'exam_date']);
  const subjectId = positiveInt(req.body.subject_id, 'subject_id');
  const classId = optionalPositiveInt(req.body.class_id, 'class_id');

  const [resIns] = await db.execute(
    `INSERT INTO examination_subjects (school_id, examination_id, class_id, subject_id, exam_date, start_time, end_time, max_marks, pass_marks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.schoolId, examId, classId, subjectId, validDateStr(req.body.exam_date, 'exam_date'), req.body.start_time || '09:00', req.body.end_time || '12:00', Number(req.body.max_marks || 100), Number(req.body.pass_marks || 33)]
  );
  res.status(201).json({ success: true, exam_subject_id: resIns.insertId });
});

const getMarksSheet = asyncHandler(async (req, res) => {
  const examId = positiveInt(req.query.examination_id, 'examination_id');
  const sectionId = positiveInt(req.query.section_id, 'section_id');
  const subjectId = positiveInt(req.query.subject_id, 'subject_id');

  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (!scope.sectionIds.includes(sectionId)) {
      throw forbidden('Access denied: section is not assigned to your faculty account');
    }
  }

  const [rows] = await db.execute(
    `SELECT s.student_id, s.admission_number, s.roll_number,
            CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            m.marks_id, m.marks_obtained, COALESCE(m.max_marks, 100) AS max_marks,
            COALESCE(m.pass_marks, 33) AS pass_marks, m.percentage, m.grade, m.grade_point,
            m.is_passed, COALESCE(m.attendance_status, 'PRESENT') AS attendance_status,
            COALESCE(m.workflow_status, 'DRAFT') AS workflow_status, m.remarks
     FROM students s
     LEFT JOIN marks m
       ON m.student_id = s.student_id
      AND m.examination_id = ?
      AND m.subject_id = ?
      AND m.school_id = s.school_id
     WHERE s.school_id = ? AND s.section_id = ? AND s.status = 'ACTIVE'
     ORDER BY s.roll_number ASC, s.student_id ASC`,
    [examId, subjectId, req.schoolId, sectionId]
  );

  res.json({ success: true, data: rows });
});

const saveMarks = asyncHandler(async (req, res) => {
  requireFields(req.body, ['examination_id', 'section_id', 'subject_id']);
  const examId = positiveInt(req.body.examination_id, 'examination_id');
  const sectionId = positiveInt(req.body.section_id, 'section_id');
  const subjectId = positiveInt(req.body.subject_id, 'subject_id');
  const entries = Array.isArray(req.body.entries) ? req.body.entries : [];
  if (entries.length === 0) throw badRequest('entries array is required');

  const sec = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!sec) throw notFound('section_id not found');

  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (!scope.sectionIds.includes(sectionId)) {
      throw forbidden('Access denied: cannot enter marks outside your assigned sections');
    }
  }

  const saved = await db.withTransaction(async (conn) => {
    let count = 0;
    for (const item of entries) {
      const studentId = positiveInt(item.student_id, 'student_id');
      const maxMarks = Number(item.max_marks || 100);
      const passMarks = Number(item.pass_marks || 33);
      const attendanceStatus = String(item.attendance_status || 'PRESENT').toUpperCase();
      const marksObtained = attendanceStatus === 'ABSENT' ? 0 : Number(item.marks_obtained ?? 0);
      if (marksObtained < 0 || marksObtained > maxMarks) {
        throw badRequest(`Invalid marks_obtained (${marksObtained}) for student_id ${studentId} (max ${maxMarks})`);
      }
      const percentage = maxMarks > 0 ? Number(((marksObtained / maxMarks) * 100).toFixed(2)) : 0;
      const { grade, gradePoint } = calculateGrade(percentage);
      const isPassed = attendanceStatus !== 'ABSENT' && marksObtained >= passMarks ? 1 : 0;

      await conn.execute(
        `INSERT INTO marks (school_id, examination_id, student_id, class_id, section_id, subject_id, marks_obtained, max_marks, pass_marks, percentage, grade, grade_point, is_passed, attendance_status, workflow_status, remarks, entered_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           marks_obtained = VALUES(marks_obtained),
           max_marks = VALUES(max_marks),
           pass_marks = VALUES(pass_marks),
           percentage = VALUES(percentage),
           grade = VALUES(grade),
           grade_point = VALUES(grade_point),
           is_passed = VALUES(is_passed),
           attendance_status = VALUES(attendance_status),
           workflow_status = VALUES(workflow_status),
           remarks = VALUES(remarks),
           entered_by_user_id = VALUES(entered_by_user_id)`,
        [req.schoolId, examId, studentId, sec.class_id, sectionId, subjectId, marksObtained, maxMarks, passMarks, percentage, grade, gradePoint, isPassed, attendanceStatus, item.workflow_status || 'SUBMITTED', item.remarks || null, req.user.user_id]
      );
      count++;
    }
    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'SAVE_MARKS', module: 'EXAMINATIONS', recordId: `${examId}:${sectionId}:${subjectId}`, newValue: { count }, ipAddress: req.ip }, conn);
    return count;
  });

  res.json({ success: true, saved_count: saved });
});

const listReportCards = asyncHandler(async (req, res) => {
  const examId = optionalPositiveInt(req.query.examination_id, 'examination_id');
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const params = [req.schoolId];
  let sql = `
    SELECT rc.*, s.admission_number, s.roll_number,
           CONCAT(s.first_name, ' ', s.last_name) AS student_name,
           c.name AS class_name, sec.name AS section_name,
           e.name AS exam_name, e.term AS exam_term, ay.name AS academic_year_name
    FROM report_cards rc
    INNER JOIN students s ON s.student_id = rc.student_id
    INNER JOIN classes c ON c.class_id = rc.class_id
    INNER JOIN sections sec ON sec.section_id = rc.section_id
    INNER JOIN examinations e ON e.examination_id = rc.examination_id
    INNER JOIN academic_years ay ON ay.academic_year_id = rc.academic_year_id
    WHERE rc.school_id = ?
  `;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (scope.sectionIds.length === 0) return res.json({ success: true, data: [] });
    sql += ` AND rc.section_id IN (${scope.sectionIds.map(() => '?').join(',')})`;
    params.push(...scope.sectionIds);
  }
  if (examId) {
    sql += ' AND rc.examination_id = ?';
    params.push(examId);
  }
  if (sectionId) {
    sql += ' AND rc.section_id = ?';
    params.push(sectionId);
  }
  sql += ' ORDER BY rc.percentage DESC, rc.report_card_id DESC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const generateReportCards = asyncHandler(async (req, res) => {
  requireFields(req.body, ['examination_id', 'section_id']);
  const examId = positiveInt(req.body.examination_id, 'examination_id');
  const sectionId = positiveInt(req.body.section_id, 'section_id');

  const [[exam]] = await db.execute('SELECT * FROM examinations WHERE examination_id = ? AND school_id = ?', [examId, req.schoolId]);
  if (!exam) throw notFound('Examination not found');
  const sec = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!sec) throw notFound('Section not found');

  const generated = await db.withTransaction(async (conn) => {
    const [students] = await conn.execute(
      "SELECT student_id, academic_year_id FROM students WHERE school_id = ? AND section_id = ? AND status = 'ACTIVE'",
      [req.schoolId, sectionId]
    );
    const createdIds = [];

    for (const st of students) {
      const [stMarks] = await conn.execute(
        'SELECT * FROM marks WHERE school_id = ? AND examination_id = ? AND student_id = ? ORDER BY subject_id ASC',
        [req.schoolId, examId, st.student_id]
      );
      if (stMarks.length === 0) continue;

      const totalMax = stMarks.reduce((a, m) => a + Number(m.max_marks || 100), 0);
      const totalObt = stMarks.reduce((a, m) => a + Number(m.marks_obtained || 0), 0);
      const pct = totalMax > 0 ? Number(((totalObt / totalMax) * 100).toFixed(2)) : 0;
      const { grade, gradePoint } = calculateGrade(pct);
      const allPassed = stMarks.every((m) => m.is_passed === 1);

      const [[att]] = await conn.execute(
        `SELECT COUNT(*) AS working_days,
                SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS days_present,
                SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) AS days_absent
         FROM attendance WHERE school_id = ? AND student_id = ?`,
        [req.schoolId, st.student_id]
      );
      const attPct = att.working_days > 0 ? Number(((att.days_present / att.working_days) * 100).toFixed(1)) : 100;

      const [rcRes] = await conn.execute(
        `INSERT INTO report_cards (school_id, academic_year_id, examination_id, class_id, section_id, student_id, board, status, total_max_marks, total_obtained_marks, percentage, overall_grade, overall_grade_point, result_status, working_days, days_present, days_absent, attendance_percent, issue_date, generated_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'GENERATED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?)
         ON DUPLICATE KEY UPDATE
           total_max_marks = VALUES(total_max_marks),
           total_obtained_marks = VALUES(total_obtained_marks),
           percentage = VALUES(percentage),
           overall_grade = VALUES(overall_grade),
           overall_grade_point = VALUES(overall_grade_point),
           result_status = VALUES(result_status),
           working_days = VALUES(working_days),
           days_present = VALUES(days_present),
           days_absent = VALUES(days_absent),
           attendance_percent = VALUES(attendance_percent),
           version = version + 1`,
        [req.schoolId, st.academic_year_id, examId, sec.class_id, sectionId, st.student_id, exam.board || 'CBSE', totalMax, totalObt, pct, grade, gradePoint, allPassed ? 'PASS' : 'NEEDS_IMPROVEMENT', att.working_days || 0, att.days_present || 0, att.days_absent || 0, attPct, req.user.user_id]
      );

      let rcId = rcRes.insertId;
      if (!rcId) {
        const [[existingRc]] = await conn.execute('SELECT report_card_id FROM report_cards WHERE examination_id = ? AND student_id = ?', [examId, st.student_id]);
        rcId = existingRc.report_card_id;
      }

      await conn.execute('DELETE FROM report_card_subjects WHERE report_card_id = ?', [rcId]);
      let order = 1;
      for (const m of stMarks) {
        await conn.execute(
          `INSERT INTO report_card_subjects (report_card_id, subject_id, max_marks, pass_marks, obtained_marks, percentage, grade, grade_point, is_passed, attendance_status, remarks, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [rcId, m.subject_id, m.max_marks, m.pass_marks, m.marks_obtained || 0, m.percentage || 0, m.grade || '-', m.grade_point || 0, m.is_passed ? 1 : 0, m.attendance_status, m.remarks, order++]
        );
      }
      createdIds.push(rcId);
    }

    // Compute section ranks
    const [ranked] = await conn.execute(
      'SELECT report_card_id FROM report_cards WHERE examination_id = ? AND section_id = ? AND school_id = ? ORDER BY percentage DESC',
      [examId, sectionId, req.schoolId]
    );
    for (let i = 0; i < ranked.length; i++) {
      await conn.execute('UPDATE report_cards SET class_rank = ? WHERE report_card_id = ?', [i + 1, ranked[i].report_card_id]);
    }

    return createdIds;
  });

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'GENERATE_REPORT_CARDS', module: 'REPORT_CARDS', recordId: `${examId}:${sectionId}`, newValue: { count: generated.length }, ipAddress: req.ip });
  res.json({ success: true, generated_count: generated.length, report_card_ids: generated });
});

const publishReportCard = asyncHandler(async (req, res) => {
  const reportCardId = toIntId(req.params.id, 'report_card_id');
  const status = String(req.body.status || 'PUBLISHED').toUpperCase();
  if (!['APPROVED', 'PUBLISHED', 'DRAFT'].includes(status)) {
    throw badRequest('Invalid status');
  }
  const [upd] = await db.execute(
    `UPDATE report_cards
     SET status = ?, is_locked = ?, approved_by_user_id = COALESCE(approved_by_user_id, ?),
         published_by_user_id = IF(? = 'PUBLISHED', ?, published_by_user_id),
         published_at = IF(? = 'PUBLISHED', NOW(), published_at),
         teacher_remarks = COALESCE(?, teacher_remarks),
         principal_remarks = COALESCE(?, principal_remarks)
     WHERE report_card_id = ? AND school_id = ?`,
    [status, status === 'PUBLISHED' ? 1 : 0, req.user.user_id, status, req.user.user_id, status, req.body.teacher_remarks || null, req.body.principal_remarks || null, reportCardId, req.schoolId]
  );
  if (upd.affectedRows === 0) throw notFound('Report card not found');
  res.json({ success: true, report_card_id: reportCardId, status });
});

const getReportCardDetail = asyncHandler(async (req, res) => {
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

  const [subjects] = await db.execute(
    `SELECT rcs.*, sub.name AS subject_name, sub.code AS subject_code
     FROM report_card_subjects rcs
     INNER JOIN subjects sub ON sub.subject_id = rcs.subject_id
     WHERE rcs.report_card_id = ?
     ORDER BY rcs.sort_order ASC`,
    [reportCardId]
  );

  if (req.query.format === 'pdf') {
    const pdfBuffer = await generateReportCardPdf({ ...rc, subjects });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ReportCard_${rc.admission_number}_${rc.report_card_id}.pdf"`);
    return res.send(pdfBuffer);
  }

  res.json({ success: true, data: { ...rc, subjects } });
});

module.exports = {
  listExaminations,
  createExamination,
  getExamSchedule,
  addExamSubject,
  getMarksSheet,
  saveMarks,
  listReportCards,
  generateReportCards,
  publishReportCard,
  getReportCardDetail,
};
