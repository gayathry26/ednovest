const db = require('../config/database');

async function logAudit({ schoolId, userId = null, action, module, recordId = null, previousValue = null, newValue = null, ipAddress = null }, conn = null) {
  const executor = conn || db;
  try {
    await executor.execute(
      `INSERT INTO audit_logs (school_id, user_id, action, module, record_id, previous_value, new_value, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        schoolId,
        userId,
        String(action || 'ACTION').slice(0, 100),
        String(module || 'SYSTEM').slice(0, 80),
        recordId != null ? String(recordId).slice(0, 80) : null,
        previousValue != null ? (typeof previousValue === 'string' ? previousValue : JSON.stringify(previousValue)).slice(0, 2000) : null,
        newValue != null ? (typeof newValue === 'string' ? newValue : JSON.stringify(newValue)).slice(0, 2000) : null,
        ipAddress || null,
      ]
    );
  } catch (err) {
    console.error('[AuditLog] Write failed:', err.message);
  }
}

module.exports = { logAudit };
