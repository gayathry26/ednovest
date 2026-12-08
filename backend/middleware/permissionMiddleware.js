const { forbidden } = require('../utils/httpError');

/**
 * Checks granular RBAC permission keys loaded from MySQL role_permissions / user_permissions.
 */
function requirePermissions(...requiredPerms) {
  return (req, res, next) => {
    if (!req.user) {
      return next(forbidden('Authentication context missing'));
    }
    if (req.user.role_code === 'SUPER_ADMIN') {
      return next();
    }
    const userPerms = new Set(req.user.permissions || []);
    const missing = requiredPerms.filter((p) => !userPerms.has(p));
    if (missing.length > 0) {
      return next(forbidden(`Missing required permission(s): ${missing.join(', ')}`));
    }
    return next();
  };
}

module.exports = { requirePermissions };
