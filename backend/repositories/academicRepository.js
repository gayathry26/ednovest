const db = require('../config/database');

async function getCurrentAcademicYear(schoolId) {
  const [rows] = await db.execute(
    'SELECT * FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, academic_year_id DESC LIMIT 1',
    [schoolId]
  );
  return rows[0] || null;
}

async function verifyClassBelongsToSchool(classId, schoolId) {
  const [rows] = await db.execute(
    'SELECT * FROM classes WHERE class_id = ? AND school_id = ? LIMIT 1',
    [classId, schoolId]
  );
  return rows[0] || null;
}

async function verifySectionBelongsToSchool(sectionId, schoolId) {
  const [rows] = await db.execute(
    `SELECT sec.*, c.name AS class_name
     FROM sections sec
     INNER JOIN classes c ON c.class_id = sec.class_id
     WHERE sec.section_id = ? AND sec.school_id = ?
     LIMIT 1`,
    [sectionId, schoolId]
  );
  return rows[0] || null;
}

async function verifySubjectBelongsToSchool(subjectId, schoolId) {
  const [rows] = await db.execute(
    'SELECT * FROM subjects WHERE subject_id = ? AND school_id = ? LIMIT 1',
    [subjectId, schoolId]
  );
  return rows[0] || null;
}

module.exports = {
  getCurrentAcademicYear,
  verifyClassBelongsToSchool,
  verifySectionBelongsToSchool,
  verifySubjectBelongsToSchool,
};
