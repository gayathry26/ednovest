const db = require('../config/database');
const { forbidden, badRequest } = require('../utils/httpError');

/**
 * Multi-school tenant isolation middleware.
 * Attaches req.schoolId strictly from the authenticated user (never blindly trusting request body/query).
 * Only SUPER_ADMIN may explicitly target another school_id via x-school-id header / query param.
 */
function schoolMiddleware(req, res, next) {
  if (!req.user) {
    return next(forbidden('Authentication required for school isolation'));
  }

  const requestedSchoolId = req.headers['x-school-id'] || req.query.school_id || req.body?.school_id;

  if (requestedSchoolId !== undefined && requestedSchoolId !== null && requestedSchoolId !== '') {
    const parsed = Number(requestedSchoolId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return next(badRequest('Invalid school_id'));
    }
    if (parsed !== req.user.school_id && req.user.role_code !== 'SUPER_ADMIN') {
      return next(forbidden('Cross-school access denied: school_id mismatch'));
    }
    req.schoolId = parsed;
  } else {
    req.schoolId = req.user.school_id;
  }

  return next();
}

/**
 * Helper to fetch authorized section IDs and subject IDs for a FACULTY user strictly from DB.
 */
async function getFacultyScope(facultyId, schoolId) {
  if (!facultyId) return { sectionIds: [], classIds: [], subjectIds: [], assignments: [] };
  const [rows] = await db.execute(
    `SELECT assignment_id, academic_year_id, class_id, section_id, subject_id, assignment_role
     FROM faculty_class_assignments
     WHERE faculty_id = ? AND school_id = ? AND status = 'ACTIVE'`,
    [facultyId, schoolId]
  );
  const [secRows] = await db.execute(
    `SELECT class_id, section_id, is_class_teacher
     FROM faculty_section_assignments
     WHERE faculty_id = ? AND school_id = ? AND status = 'ACTIVE'`,
    [facultyId, schoolId]
  );
  const sectionSet = new Set();
  const classSet = new Set();
  const subjectSet = new Set();
  for (const r of rows) {
    sectionSet.add(r.section_id);
    classSet.add(r.class_id);
    if (r.subject_id) subjectSet.add(r.subject_id);
  }
  for (const r of secRows) {
    sectionSet.add(r.section_id);
    classSet.add(r.class_id);
  }
  return {
    sectionIds: [...sectionSet],
    classIds: [...classSet],
    subjectIds: [...subjectSet],
    assignments: rows,
  };
}

/**
 * Helper to fetch linked student IDs for a PARENT user strictly from parent_student table.
 */
async function getParentLinkedStudentIds(parentId, schoolId) {
  if (!parentId) return [];
  const [rows] = await db.execute(
    `SELECT ps.student_id
     FROM parent_student ps
     INNER JOIN students s ON s.student_id = ps.student_id
     WHERE ps.parent_id = ? AND ps.school_id = ? AND ps.status = 'ACTIVE' AND s.school_id = ?`,
    [parentId, schoolId, schoolId]
  );
  return rows.map((r) => r.student_id);
}

/**
 * Verify a parent has active access to a specific student_id in the same school.
 */
async function assertParentOwnsStudent(parentId, studentId, schoolId) {
  const [rows] = await db.execute(
    `SELECT ps.id
     FROM parent_student ps
     INNER JOIN students s ON s.student_id = ps.student_id
     WHERE ps.parent_id = ? AND ps.student_id = ? AND ps.school_id = ? AND ps.status = 'ACTIVE' AND s.school_id = ?
     LIMIT 1`,
    [parentId, studentId, schoolId, schoolId]
  );
  if (rows.length === 0) {
    throw forbidden('Access denied: student is not linked to your parent account');
  }
}

module.exports = {
  schoolMiddleware,
  getFacultyScope,
  getParentLinkedStudentIds,
  assertParentOwnsStudent,
};
