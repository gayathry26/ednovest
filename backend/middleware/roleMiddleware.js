const { forbidden } = require('../utils/httpError');

/**
 * Strictly enforces role_code allow-list.
 */
function requireRoles(...allowedRoles) {
  const allowed = new Set(allowedRoles.map((r) => String(r).toUpperCase()));
  return (req, res, next) => {
    if (!req.user) {
      return next(forbidden('Authentication context missing'));
    }
    if (!allowed.has(req.user.role_code)) {
      return next(
        forbidden(`Access denied for role ${req.user.role_code}. Required: ${[...allowed].join(', ')}`)
      );
    }
    return next();
  };
}

/**
 * Hard block for read-only oversight roles (PRINCIPAL and MD) on all mutating HTTP verbs.
 */
function blockPrincipalWrites(req, res, next) {
  if (req.user && (req.user.role_code === 'PRINCIPAL' || req.user.role_code === 'MD')) {
    const method = req.method.toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const label = req.user.role_code === 'MD' ? 'Managing Director (MD)' : 'Principal';
      return next(forbidden(`${label} role has strictly read-only oversight access. Modifications are prohibited.`));
    }
  }
  return next();
}

module.exports = { requireRoles, blockPrincipalWrites };
