const db = require('../config/database');
const { asyncHandler } = require('../utils/httpError');
const { requireFields, positiveInt } = require('../validators/validators');
const { logAudit } = require('../utils/audit');
const { logFinanceAudit } = require('../utils/financeAudit');

const getRbacMatrix = asyncHandler(async (req, res) => {
  const [roles] = await db.execute('SELECT * FROM roles WHERE school_id = ? ORDER BY role_id ASC', [req.schoolId]);
  const [permissions] = await db.execute('SELECT * FROM permissions ORDER BY module ASC, permission_key ASC');
  const [mappings] = await db.execute(
    `SELECT rp.role_id, rp.permission_id
     FROM role_permissions rp
     INNER JOIN roles r ON r.role_id = rp.role_id
     WHERE r.school_id = ?`,
    [req.schoolId]
  );
  const [modules] = await db.execute('SELECT * FROM module_settings WHERE school_id = ? ORDER BY sort_order ASC', [req.schoolId]);

  res.json({ success: true, data: { roles, permissions, mappings, modules } });
});

const toggleRolePermission = asyncHandler(async (req, res) => {
  requireFields(req.body, ['role_id', 'permission_id']);
  const roleId = positiveInt(req.body.role_id, 'role_id');
  const permissionId = positiveInt(req.body.permission_id, 'permission_id');
  const enabled = Boolean(req.body.enabled);

  if (enabled) {
    await db.execute('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [roleId, permissionId]);
  } else {
    await db.execute('DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?', [roleId, permissionId]);
  }
  const [[roleRow]] = await db.execute('SELECT role_code, role_name FROM roles WHERE role_id = ?', [roleId]);
  const [[permRow]] = await db.execute('SELECT permission_key FROM permissions WHERE permission_id = ?', [permissionId]);
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'UPDATE_ROLE_PERMISSION', module: 'RBAC', recordId: `${roleId}:${permissionId}`, newValue: { enabled }, ipAddress: req.ip });
  if (roleRow && (roleRow.role_code === 'ACCOUNTANT' || String(permRow?.permission_key || '').startsWith('fees'))) {
    await logFinanceAudit({
      schoolId: req.schoolId,
      user: req.user,
      actionType: 'ACCOUNTANT_PERMISSION_CHANGED',
      moduleName: 'RBAC & Finance',
      recordId: `${roleId}:${permissionId}`,
      previousValue: { role: roleRow.role_code, permission: permRow?.permission_key, enabled: !enabled },
      newValue: { role: roleRow.role_code, permission: permRow?.permission_key, enabled },
      reason: `Admin ${enabled ? 'granted' : 'revoked'} ${permRow?.permission_key} for ${roleRow.role_name}`,
      ipAddress: req.ip,
    });
  }
  res.json({ success: true, role_id: roleId, permission_id: permissionId, enabled });
});

const getSchoolSettings = asyncHandler(async (req, res) => {
  const [[school]] = await db.execute('SELECT * FROM schools WHERE school_id = ?', [req.schoolId]);
  const [settings] = await db.execute('SELECT * FROM school_settings WHERE school_id = ? ORDER BY setting_key ASC', [req.schoolId]);
  const [auditLogs] = await db.execute(
    `SELECT al.*, CONCAT(u.first_name, ' ', u.last_name) AS user_name, u.email AS user_email
     FROM audit_logs al
     LEFT JOIN users u ON u.user_id = al.user_id
     WHERE al.school_id = ?
     ORDER BY al.created_at DESC LIMIT 80`,
    [req.schoolId]
  );
  res.json({ success: true, data: { school, settings, audit_logs: auditLogs } });
});

const updateSchoolSetting = asyncHandler(async (req, res) => {
  requireFields(req.body, ['setting_key']);
  await db.execute(
    `INSERT INTO school_settings (school_id, setting_key, setting_value)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [req.schoolId, String(req.body.setting_key).trim(), String(req.body.setting_value ?? '')]
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'UPDATE_SETTING', module: 'SETTINGS', recordId: req.body.setting_key, newValue: req.body.setting_value, ipAddress: req.ip });
  res.json({ success: true });
});

const listUsers = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT u.user_id, u.email, u.username, u.first_name, u.last_name,
            CONCAT(u.first_name, ' ', u.last_name) AS full_name,
            u.phone, u.is_active, u.last_login_at, r.role_id, r.role_code, r.role_name
     FROM users u
     INNER JOIN roles r ON r.role_id = u.primary_role_id
     WHERE u.school_id = ?
     ORDER BY u.user_id ASC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const listSchools = asyncHandler(async (req, res) => {
  if (req.user.role_code === 'SUPER_ADMIN') {
    const [rows] = await db.execute('SELECT * FROM schools ORDER BY school_id ASC');
    return res.json({ success: true, data: rows });
  }
  const [rows] = await db.execute('SELECT * FROM schools WHERE school_id = ?', [req.schoolId]);
  res.json({ success: true, data: rows });
});

module.exports = {
  getRbacMatrix,
  toggleRolePermission,
  getSchoolSettings,
  updateSchoolSetting,
  listUsers,
  listSchools,
};
