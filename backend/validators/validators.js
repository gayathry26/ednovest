const { badRequest } = require('../utils/httpError');

function requireFields(body, fields) {
  const missing = [];
  for (const f of fields) {
    const val = body?.[f];
    if (val === undefined || val === null || String(val).trim() === '') {
      missing.push(f);
    }
  }
  if (missing.length > 0) {
    throw badRequest(`Missing required field(s): ${missing.join(', ')}`);
  }
}

function positiveInt(value, fieldName) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw badRequest(`${fieldName} must be a positive integer ID`);
  }
  return n;
}

function optionalPositiveInt(value, fieldName) {
  if (value === undefined || value === null || value === '') return null;
  return positiveInt(value, fieldName);
}

function nonNegativeNumber(value, fieldName) {
  const n = Number(value);
  if (Number.isNaN(n) || n < 0) {
    throw badRequest(`${fieldName} must be a non-negative number`);
  }
  return n;
}

function validDateStr(value, fieldName) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(String(value))) {
    throw badRequest(`${fieldName} must be a valid YYYY-MM-DD date`);
  }
  return String(value).slice(0, 10);
}

module.exports = {
  requireFields,
  positiveInt,
  optionalPositiveInt,
  nonNegativeNumber,
  validDateStr,
};
