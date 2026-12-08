const db = require('../config/database');
const { logAudit } = require('./audit');

/**
 * Writes an immutable finance audit record into finance_audit_logs (and mirrors to audit_logs).
 * Must be called from backend controllers/services on every finance configuration or transaction event.
 */
async function logFinanceAudit(
  {
    schoolId,
    user,
    actionType,
    moduleName = 'Finance & Fees',
    affectedClassId = null,
    affectedStudentId = null,
    recordId = null,
    previousValue = null,
    newValue = null,
    reason = null,
    ipAddress = null,
  },
  conn = null
) {
  const executor = conn || db;
  const prevStr = previousValue == null ? null : (typeof previousValue === 'string' ? previousValue : JSON.stringify(previousValue));
  const nextStr = newValue == null ? null : (typeof newValue === 'string' ? newValue : JSON.stringify(newValue));

  await executor.execute(
    `INSERT INTO finance_audit_logs
       (school_id, user_id, user_name, user_role, action_type, module_name, affected_class_id, affected_student_id, record_id, previous_value, new_value, reason, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      schoolId,
      user?.user_id || null,
      user?.full_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'System',
      user?.role_code || 'SYSTEM',
      String(actionType).slice(0, 80),
      String(moduleName).slice(0, 80),
      affectedClassId || null,
      affectedStudentId || null,
      recordId != null ? String(recordId).slice(0, 80) : null,
      prevStr ? prevStr.slice(0, 4000) : null,
      nextStr ? nextStr.slice(0, 4000) : null,
      reason ? String(reason).slice(0, 255) : null,
      ipAddress || null,
    ]
  );

  await logAudit(
    {
      schoolId,
      userId: user?.user_id || null,
      action: actionType,
      module: 'FINANCE',
      recordId,
      previousValue: prevStr,
      newValue: nextStr,
      ipAddress,
    },
    conn
  );
}

module.exports = { logFinanceAudit };
