const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { asyncHandler, badRequest, forbidden, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, validDateStr } = require('../validators/validators');
const { findStudents, findStudentById } = require('../repositories/studentRepository');
const { getCurrentAcademicYear, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { getFacultyScope } = require('../middleware/schoolMiddleware');
const { logAudit } = require('../utils/audit');

const listStudents = asyncHandler(async (req, res) => {
  let allowedSectionIds = null;
  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    allowedSectionIds = scope.sectionIds;
  }
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const academicYearId = optionalPositiveInt(req.query.academic_year_id, 'academic_year_id');

  if (allowedSectionIds && sectionId && !allowedSectionIds.includes(sectionId)) {
    throw forbidden('Access denied: section is not assigned to your faculty account');
  }

  const rows = await findStudents({
    schoolId: req.schoolId,
    classId,
    sectionId,
    academicYearId,
    status: req.query.status || null,
    search: req.query.search ? String(req.query.search).trim() : null,
    allowedSectionIds,
  });

  res.json({ success: true, data: rows });
});

const getStudentDetail = asyncHandler(async (req, res) => {
  const studentId = toIntId(req.params.id, 'student_id');
  const student = await findStudentById(studentId, req.schoolId);
  if (!student) throw notFound('Student not found');

  if (req.user.role_code === 'FACULTY') {
    const scope = await getFacultyScope(req.user.faculty_id, req.schoolId);
    if (!scope.sectionIds.includes(student.section_id)) {
      throw forbidden('Access denied: student is outside your assigned sections');
    }
  }

  const [addresses] = await db.execute('SELECT * FROM student_addresses WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  const [documents] = await db.execute('SELECT * FROM student_documents WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  const [guardians] = await db.execute(
    `SELECT ps.id AS mapping_id, ps.relationship, ps.is_primary_contact, ps.status AS mapping_status,
            g.parent_id, g.first_name, g.last_name, g.email, g.phone, g.occupation, g.address
     FROM parent_student ps
     INNER JOIN student_guardians g ON g.parent_id = ps.parent_id
     WHERE ps.student_id = ? AND ps.school_id = ?`,
    [studentId, req.schoolId]
  );
  const [promotions] = await db.execute(
    `SELECT sp.*, fc.name AS from_class_name, tc.name AS to_class_name,
            fs.name AS from_section_name, ts.name AS to_section_name,
            fay.name AS from_year_name, tay.name AS to_year_name
     FROM student_promotions sp
     INNER JOIN classes fc ON fc.class_id = sp.from_class_id
     INNER JOIN classes tc ON tc.class_id = sp.to_class_id
     INNER JOIN sections fs ON fs.section_id = sp.from_section_id
     INNER JOIN sections ts ON ts.section_id = sp.to_section_id
     INNER JOIN academic_years fay ON fay.academic_year_id = sp.from_academic_year_id
     INNER JOIN academic_years tay ON tay.academic_year_id = sp.to_academic_year_id
     WHERE sp.student_id = ? AND sp.school_id = ?
     ORDER BY sp.created_at DESC`,
    [studentId, req.schoolId]
  );

  res.json({ success: true, data: { ...student, addresses, documents, guardians, promotions } });
});

const createStudent = asyncHandler(async (req, res) => {
  requireFields(req.body, ['first_name', 'last_name', 'date_of_birth', 'gender', 'class_id', 'section_id']);
  const classId = positiveInt(req.body.class_id, 'class_id');
  const sectionId = positiveInt(req.body.section_id, 'section_id');
  const dob = validDateStr(req.body.date_of_birth, 'date_of_birth');

  const section = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!section || section.class_id !== classId) {
    throw badRequest('Invalid section_id for the selected class_id and school');
  }

  let academicYearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!academicYearId) {
    const currentYear = await getCurrentAcademicYear(req.schoolId);
    if (!currentYear) throw badRequest('No active academic year configured');
    academicYearId = currentYear.academic_year_id;
  }

  const admissionNumber = req.body.admission_number
    ? String(req.body.admission_number).trim()
    : `ADM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const result = await db.withTransaction(async (conn) => {
    // Create student portal user if email provided
    let userId = null;
    if (req.body.email) {
      const [[studentRole]] = await conn.execute(
        "SELECT role_id FROM roles WHERE school_id = ? AND role_code = 'STUDENT' LIMIT 1",
        [req.schoolId]
      );
      const pwHash = await bcrypt.hash(String(req.body.password || 'password123'), 10);
      const [uRes] = await conn.execute(
        `INSERT INTO users (school_id, primary_role_id, email, username, password_hash, first_name, last_name, phone, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [req.schoolId, studentRole.role_id, String(req.body.email).trim().toLowerCase(), admissionNumber.toLowerCase(), pwHash, String(req.body.first_name).trim(), String(req.body.last_name).trim(), req.body.phone || null]
      );
      userId = uRes.insertId;
      await conn.execute('INSERT INTO user_roles (user_id, role_id, school_id) VALUES (?, ?, ?)', [userId, studentRole.role_id, req.schoolId]);
    }

    const [stRes] = await conn.execute(
      `INSERT INTO students (school_id, admission_number, user_id, first_name, last_name, date_of_birth, gender, blood_group, house, roll_number, class_id, section_id, academic_year_id, admission_date, previous_school, emergency_contact, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, 'ACTIVE')`,
      [
        req.schoolId,
        admissionNumber,
        userId,
        String(req.body.first_name).trim(),
        String(req.body.last_name).trim(),
        dob,
        String(req.body.gender).trim().toUpperCase(),
        req.body.blood_group || 'O+',
        req.body.house || 'Emerald',
        req.body.roll_number || null,
        classId,
        sectionId,
        academicYearId,
        req.body.previous_school || null,
        req.body.emergency_contact || null,
      ]
    );
    const studentId = stRes.insertId;

    // Auto-assign active class/section fee structures for this newly admitted student
    const [activeStructures] = await conn.execute(
      `SELECT fee_structure_id, academic_year_id, fee_category_id, amount, due_date
       FROM fee_structures
       WHERE school_id = ? AND class_id = ? AND (section_id IS NULL OR section_id = ?) AND is_active = 1`,
      [req.schoolId, classId, sectionId]
    );
    for (const fs of activeStructures) {
      await conn.execute(
        `INSERT IGNORE INTO student_fee_assignments
           (school_id, student_id, academic_year_id, class_id, section_id, fee_structure_id, fee_category_id, assigned_amount, concession_amount, net_amount, due_date, status, is_active, assigned_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'ASSIGNED', 1, ?)`,
        [req.schoolId, studentId, fs.academic_year_id, classId, sectionId, fs.fee_structure_id, fs.fee_category_id, fs.amount, fs.amount, fs.due_date || null, req.user.user_id]
      );
    }

    if (req.body.address_line || req.body.city) {
      await conn.execute(
        'INSERT INTO student_addresses (school_id, student_id, address_type, address_line, city, state, pincode, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
        [req.schoolId, studentId, 'PERMANENT', req.body.address_line || '', req.body.city || 'Noida', req.body.state || 'Uttar Pradesh', req.body.pincode || '201301']
      );
    }

    // Optional parent linking via parent_id
    let linkedParentId = optionalPositiveInt(req.body.parent_id, 'parent_id');
    if (linkedParentId) {
      const [pRows] = await conn.execute('SELECT parent_id FROM student_guardians WHERE parent_id = ? AND school_id = ?', [linkedParentId, req.schoolId]);
      if (!pRows[0]) throw badRequest('parent_id not found in this school');
      await conn.execute(
        'INSERT INTO parent_student (school_id, parent_id, student_id, relationship, is_primary_contact, status) VALUES (?, ?, ?, ?, 1, ?)',
        [req.schoolId, linkedParentId, studentId, req.body.relationship || 'Guardian', 'ACTIVE']
      );
    }

    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_STUDENT', module: 'STUDENTS', recordId: studentId, newValue: { admission_number: admissionNumber, class_id: classId, section_id: sectionId }, ipAddress: req.ip }, conn);
    return { student_id: studentId, admission_number: admissionNumber, user_id: userId };
  });

  res.status(201).json({ success: true, ...result });
});

const updateStudent = asyncHandler(async (req, res) => {
  const studentId = toIntId(req.params.id, 'student_id');
  const existing = await findStudentById(studentId, req.schoolId);
  if (!existing) throw notFound('Student not found');

  const classId = req.body.class_id ? positiveInt(req.body.class_id, 'class_id') : existing.class_id;
  const sectionId = req.body.section_id ? positiveInt(req.body.section_id, 'section_id') : existing.section_id;
  const section = await verifySectionBelongsToSchool(sectionId, req.schoolId);
  if (!section || section.class_id !== classId) {
    throw badRequest('section_id does not match class_id in this school');
  }

  await db.execute(
    `UPDATE students
     SET first_name = ?, last_name = ?, date_of_birth = ?, gender = ?, blood_group = ?,
         house = ?, roll_number = ?, class_id = ?, section_id = ?, emergency_contact = ?, status = ?
     WHERE student_id = ? AND school_id = ?`,
    [
      req.body.first_name ?? existing.first_name,
      req.body.last_name ?? existing.last_name,
      req.body.date_of_birth ? validDateStr(req.body.date_of_birth, 'date_of_birth') : existing.date_of_birth,
      req.body.gender ?? existing.gender,
      req.body.blood_group ?? existing.blood_group,
      req.body.house ?? existing.house,
      req.body.roll_number ?? existing.roll_number,
      classId,
      sectionId,
      req.body.emergency_contact ?? existing.emergency_contact,
      req.body.status ?? existing.status,
      studentId,
      req.schoolId,
    ]
  );

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'UPDATE_STUDENT', module: 'STUDENTS', recordId: studentId, newValue: req.body, ipAddress: req.ip });
  res.json({ success: true, student_id: studentId });
});

const promoteStudent = asyncHandler(async (req, res) => {
  const studentId = toIntId(req.params.id, 'student_id');
  requireFields(req.body, ['to_class_id', 'to_section_id']);
  const toClassId = positiveInt(req.body.to_class_id, 'to_class_id');
  const toSectionId = positiveInt(req.body.to_section_id, 'to_section_id');

  const existing = await findStudentById(studentId, req.schoolId);
  if (!existing) throw notFound('Student not found');

  const targetSection = await verifySectionBelongsToSchool(toSectionId, req.schoolId);
  if (!targetSection || targetSection.class_id !== toClassId) {
    throw badRequest('Invalid target class_id / section_id');
  }

  const toAcademicYearId = optionalPositiveInt(req.body.to_academic_year_id, 'to_academic_year_id') || existing.academic_year_id;
  const actionType = req.body.action_type === 'SECTION_TRANSFER' ? 'SECTION_TRANSFER' : 'PROMOTION';

  const promotionId = await db.withTransaction(async (conn) => {
    const [pRes] = await conn.execute(
      `INSERT INTO student_promotions (school_id, student_id, from_academic_year_id, to_academic_year_id, from_class_id, to_class_id, from_section_id, to_section_id, action_type, promoted_by_user_id, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.schoolId, studentId, existing.academic_year_id, toAcademicYearId, existing.class_id, toClassId, existing.section_id, toSectionId, actionType, req.user.user_id, req.body.remarks || null]
    );

    await conn.execute(
      'UPDATE students SET class_id = ?, section_id = ?, academic_year_id = ?, roll_number = COALESCE(?, roll_number) WHERE student_id = ? AND school_id = ?',
      [toClassId, toSectionId, toAcademicYearId, req.body.roll_number || null, studentId, req.schoolId]
    );

    await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: actionType, module: 'STUDENTS', recordId: studentId, previousValue: { class_id: existing.class_id, section_id: existing.section_id }, newValue: { class_id: toClassId, section_id: toSectionId }, ipAddress: req.ip }, conn);
    return pRes.insertId;
  });

  res.json({ success: true, promotion_id: promotionId, student_id: studentId, to_class_id: toClassId, to_section_id: toSectionId });
});

const listGuardians = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT g.*, u.email AS login_email,
            (SELECT COUNT(*) FROM parent_student ps WHERE ps.parent_id = g.parent_id AND ps.status = 'ACTIVE') AS children_count
     FROM student_guardians g
     LEFT JOIN users u ON u.user_id = g.user_id
     WHERE g.school_id = ?
     ORDER BY g.parent_id ASC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const linkParentStudent = asyncHandler(async (req, res) => {
  requireFields(req.body, ['parent_id', 'student_id']);
  const parentId = positiveInt(req.body.parent_id, 'parent_id');
  const studentId = positiveInt(req.body.student_id, 'student_id');

  const [[p]] = await db.execute('SELECT parent_id FROM student_guardians WHERE parent_id = ? AND school_id = ?', [parentId, req.schoolId]);
  const [[s]] = await db.execute('SELECT student_id FROM students WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  if (!p || !s) throw notFound('Parent or student not found in this school');

  const [resIns] = await db.execute(
    `INSERT INTO parent_student (school_id, parent_id, student_id, relationship, is_primary_contact, status)
     VALUES (?, ?, ?, ?, ?, 'ACTIVE')
     ON DUPLICATE KEY UPDATE relationship = VALUES(relationship), status = 'ACTIVE'`,
    [req.schoolId, parentId, studentId, req.body.relationship || 'Guardian', req.body.is_primary_contact ? 1 : 0]
  );

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'LINK_PARENT_STUDENT', module: 'STUDENTS', recordId: resIns.insertId || `${parentId}-${studentId}`, newValue: { parent_id: parentId, student_id: studentId }, ipAddress: req.ip });
  res.status(201).json({ success: true, parent_id: parentId, student_id: studentId });
});

const unlinkParentStudent = asyncHandler(async (req, res) => {
  const mappingId = toIntId(req.params.mappingId, 'mapping_id');
  await db.execute('DELETE FROM parent_student WHERE id = ? AND school_id = ?', [mappingId, req.schoolId]);
  res.json({ success: true });
});

const deleteStudent = asyncHandler(async (req, res) => {
  const studentId = toIntId(req.params.id, 'student_id');
  const [result] = await db.execute("UPDATE students SET status = 'ARCHIVED' WHERE student_id = ? AND school_id = ?", [studentId, req.schoolId]);
  if (result.affectedRows === 0) throw notFound('Student not found');
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'ARCHIVE_STUDENT', module: 'STUDENTS', recordId: studentId, ipAddress: req.ip });
  res.json({ success: true, student_id: studentId, status: 'ARCHIVED' });
});

module.exports = {
  listStudents,
  getStudentDetail,
  createStudent,
  updateStudent,
  promoteStudent,
  listGuardians,
  linkParentStudent,
  unlinkParentStudent,
  deleteStudent,
};
