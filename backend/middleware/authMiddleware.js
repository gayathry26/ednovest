const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { unauthorized } = require('../utils/httpError');

const JWT_SECRET = process.env.JWT_SECRET || 'edvonest-development-jwt-secret-key-32-characters-min';

async function authMiddleware(req, res, next) {
  try {
    let token = req.cookies?.edvonest_token;
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    }
    if (!token) {
      return next(unauthorized('Authentication token missing'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return next(unauthorized('Invalid or expired authentication token'));
    }

    const userId = Number(decoded.user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return next(unauthorized('Invalid token subject'));
    }

    // Fetch fresh user, school, primary role, and active role codes from MySQL
    const [users] = await db.execute(
      `SELECT u.user_id, u.school_id, u.primary_role_id, u.email, u.username,
              u.first_name, u.last_name, u.phone, u.avatar_url, u.is_active,
              r.role_code, r.role_name, s.school_name, s.board, s.tenant_code
       FROM users u
       INNER JOIN roles r ON r.role_id = u.primary_role_id
       INNER JOIN schools s ON s.school_id = u.school_id
       WHERE u.user_id = ?
       LIMIT 1`,
      [userId]
    );

    const user = users[0];
    if (!user || !user.is_active) {
      return next(unauthorized('User account is inactive or does not exist'));
    }

    // Load all effective permissions from role_permissions + user_permissions
    const [rolePerms] = await db.execute(
      `SELECT DISTINCT p.permission_key
       FROM permissions p
       INNER JOIN role_permissions rp ON rp.permission_id = p.permission_id
       INNER JOIN user_roles ur ON ur.role_id = rp.role_id
       WHERE ur.user_id = ?`,
      [userId]
    );

    const [overrides] = await db.execute(
      `SELECT p.permission_key, up.is_allowed
       FROM user_permissions up
       INNER JOIN permissions p ON p.permission_id = up.permission_id
       WHERE up.user_id = ?`,
      [userId]
    );

    const permSet = new Set(rolePerms.map((r) => r.permission_key));
    for (const ov of overrides) {
      if (ov.is_allowed) permSet.add(ov.permission_key);
      else permSet.delete(ov.permission_key);
    }

    // Load linked profile IDs (faculty_id, parent_id, student_id, staff_id) strictly by user_id
    const [facRows] = await db.execute(
      'SELECT faculty_id, employee_id, department_id, designation FROM faculty WHERE user_id = ? AND school_id = ? LIMIT 1',
      [userId, user.school_id]
    );
    const [parRows] = await db.execute(
      'SELECT parent_id, occupation, phone FROM student_guardians WHERE user_id = ? AND school_id = ? LIMIT 1',
      [userId, user.school_id]
    );
    const [stuRows] = await db.execute(
      'SELECT student_id, admission_number, class_id, section_id, academic_year_id FROM students WHERE user_id = ? AND school_id = ? LIMIT 1',
      [userId, user.school_id]
    );
    const [stfRows] = await db.execute(
      'SELECT staff_id, employee_id, department_id, designation FROM staff WHERE user_id = ? AND school_id = ? LIMIT 1',
      [userId, user.school_id]
    );

    req.user = {
      user_id: user.user_id,
      school_id: user.school_id,
      school_name: user.school_name,
      board: user.board,
      tenant_code: user.tenant_code,
      role_id: user.primary_role_id,
      role_code: user.role_code,
      role_name: user.role_name,
      email: user.email,
      username: user.username,
      first_name: user.first_name,
      last_name: user.last_name,
      full_name: `${user.first_name} ${user.last_name}`.trim(),
      phone: user.phone,
      avatar_url: user.avatar_url,
      permissions: [...permSet],
      faculty_id: facRows[0]?.faculty_id || null,
      parent_id: parRows[0]?.parent_id || null,
      student_id: stuRows[0]?.student_id || null,
      staff_id: stfRows[0]?.staff_id || null,
      student_profile: stuRows[0] || null,
    };

    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { authMiddleware, JWT_SECRET };
