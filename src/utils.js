class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (message) => new HttpError(400, message);

function text(value, name, { required = false, max = 200 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw bad(`${name} is required`);
    return null;
  }
  if (typeof value !== 'string') throw bad(`${name} must be text`);
  const v = value.trim();
  if (required && !v) throw bad(`${name} is required`);
  if (v.length > max) throw bad(`${name} must be at most ${max} characters`);
  return v || null;
}

function email(value) {
  const v = text(value, 'email', { required: true, max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw bad('email is invalid');
  return v;
}

function password(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    throw bad('password must be 10 to 128 characters');
  }
  return value;
}

function oneOf(value, name, allowed) {
  if (!allowed.includes(value)) throw bad(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
}

function integer(value, name, min = 0, max = 100_000_000) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw bad(`${name} must be a whole number from ${min} to ${max}`);
  }
  return n;
}

const bool = (value) => (value === true || value === 'true' || value === '1' || value === 1 ? 1 : 0);

function date(value, name) {
  if (value === undefined || value === null || value === '') return null;
  const ok = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
  if (!ok) throw bad(`${name} must be a valid date (YYYY-MM-DD)`);
  return value;
}

function today(timeZone) {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

/** Adds calendar months, clamping to month end (31 Jan + 1 month = 28/29 Feb). */
function addMonths(isoDate, months) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

function paging(query) {
  const page = query.page ? integer(query.page, 'page', 1) : 1;
  const limit = query.limit ? integer(query.limit, 'limit', 1, 100) : 20;
  return { page, limit, offset: (page - 1) * limit };
}

module.exports = { HttpError, bad, text, email, password, oneOf, integer, bool, date, today, addMonths, paging };
