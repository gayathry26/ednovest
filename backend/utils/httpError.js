class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function badRequest(msg, details) {
  return new HttpError(400, msg, details);
}

function unauthorized(msg = 'Authentication required') {
  return new HttpError(401, msg);
}

function forbidden(msg = 'Access denied: insufficient permissions') {
  return new HttpError(403, msg);
}

function notFound(msg = 'Resource not found') {
  return new HttpError(404, msg);
}

function conflict(msg = 'Conflict: duplicate or conflicting record') {
  return new HttpError(409, msg);
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function toIntId(val, fieldName = 'id') {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) {
    throw badRequest(`Invalid integer ID for ${fieldName}`);
  }
  return num;
}

module.exports = {
  HttpError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  asyncHandler,
  toIntId,
};
