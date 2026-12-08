const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { badRequest, unauthorized, asyncHandler } = require('../utils/httpError');
const { requireFields } = require('../validators/validators');
const { logAudit } = require('../utils/audit');

const login = asyncHandler(async (req, res) => {
  requireFields(req.body, ['email', 'password']);
  const email = String(req.body.email).trim().toLowerCase();
  const password = String(req.body.password);

  const [rows] = await db.execute(
    `SELECT u.user_id, u.school_id, u.primary_role_id, u.email, u.username, u.password_hash,
            u.first_name, u.last_name, u.phone, u.is_active,
            r.role_code, r.role_name, s.school_name, s.board
     FROM users u
     INNER JOIN roles r ON r.role_id = u.primary_role_id
     INNER JOIN schools s ON s.school_id = u.school_id
     WHERE LOWER(u.email) = ? OR LOWER(u.username) = ?
     LIMIT 1`,
    [email, email]
  );

  const user = rows[0];
  if (!user || !user.is_active) {
    throw unauthorized('Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw unauthorized('Invalid email or password');
  }

  await db.execute('UPDATE users SET last_login_at = NOW() WHERE user_id = ?', [user.user_id]);

  const token = jwt.sign(
    {
      user_id: user.user_id,
      school_id: user.school_id,
      role_id: user.primary_role_id,
      role_code: user.role_code,
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  res.cookie('edvonest_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  await logAudit({
    schoolId: user.school_id,
    userId: user.user_id,
    action: 'LOGIN',
    module: 'AUTH',
    recordId: user.user_id,
    newValue: { email: user.email, role_code: user.role_code },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    token,
    user: {
      user_id: user.user_id,
      school_id: user.school_id,
      school_name: user.school_name,
      board: user.board,
      role_id: user.primary_role_id,
      role_code: user.role_code,
      role_name: user.role_name,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      full_name: `${user.first_name} ${user.last_name}`.trim(),
      phone: user.phone,
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  res.clearCookie('edvonest_token');
  res.json({ success: true, message: 'Signed out successfully' });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

const changePassword = asyncHandler(async (req, res) => {
  requireFields(req.body, ['current_password', 'new_password']);
  const { current_password, new_password } = req.body;
  if (String(new_password).length < 6) {
    throw badRequest('New password must be at least 6 characters long');
  }

  const [rows] = await db.execute('SELECT password_hash FROM users WHERE user_id = ? LIMIT 1', [req.user.user_id]);
  const valid = await bcrypt.compare(String(current_password), rows[0].password_hash);
  if (!valid) {
    throw badRequest('Current password is incorrect');
  }

  const newHash = await bcrypt.hash(String(new_password), 10);
  await db.execute(
    'UPDATE users SET password_hash = ?, password_changed_at = NOW() WHERE user_id = ?',
    [newHash, req.user.user_id]
  );

  await logAudit({
    schoolId: req.user.school_id,
    userId: req.user.user_id,
    action: 'CHANGE_PASSWORD',
    module: 'AUTH',
    recordId: req.user.user_id,
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'Password updated successfully' });
});

module.exports = { login, logout, me, changePassword };
