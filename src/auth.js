const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { HttpError } = require('./utils');

const scrypt = promisify(crypto.scrypt);
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const actual = await scrypt(password, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function createSession(db, memberId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token_hash, member_id, expires_at) VALUES (?,?,?)')
    .run(sha256(token), memberId, Date.now() + SESSION_MS);
  return token;
}

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  const match = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '');
  return match ? match[1] : null;
}

function requireAuth(db) {
  return (req, res, next) => {
    const token = readToken(req);
    const user = token && db.prepare(`
      SELECT m.* FROM sessions s JOIN members m ON m.id = s.member_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND m.status = 'active'
    `).get(sha256(token), Date.now());
    if (!user) throw new HttpError(401, 'Login required');
    req.user = user;
    req.tokenHash = sha256(token);
    next();
  };
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new HttpError(403, 'You do not have permission for this');
  next();
};

/** Small in-memory limiter. Use a shared store if you run more than one process. */
function rateLimit({ max, windowMs }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 10_000) {
      for (const [key, value] of hits) if (value.reset < now) hits.delete(key);
    }
    let entry = hits.get(req.ip);
    if (!entry || entry.reset < now) hits.set(req.ip, (entry = { count: 0, reset: now + windowMs }));
    if (++entry.count > max) throw new HttpError(429, 'Too many attempts, try again later');
    next();
  };
}

module.exports = { SESSION_MS, hashPassword, verifyPassword, createSession, requireAuth, requireRole, rateLimit };
