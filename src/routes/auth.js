const { Router } = require('express');
const auth = require('../auth');
const views = require('../views');
const v = require('../utils');
const { imageForm } = require('../upload');

module.exports = ({ db, config, files }) => {
  const router = Router();
  const limit = auth.rateLimit({ max: config.authRateLimit, windowMs: 15 * 60 * 1000 });
  const dummyHash = auth.hashPassword('timing-equaliser');
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/' };

  router.post('/register', limit, imageForm('photo'), async (req, res) => {
    if (!config.allowRegistration) throw new v.HttpError(403, 'Registration is closed');
    const b = req.body;
    const data = [
      v.text(b.fullName, 'fullName', { required: true, max: 100 }),
      v.email(b.email),
      v.text(b.phone, 'phone', { max: 30 }),
      v.text(b.address, 'address', { max: 300 }),
    ];
    const hash = await auth.hashPassword(v.password(b.password));
    if (db.prepare('SELECT 1 FROM members WHERE email = ?').get(data[1])) {
      throw new v.HttpError(409, 'That email is already registered');
    }
    const photo = req.image ? files.save(req.image) : null;
    // role and status are never taken from a public request
    const { lastInsertRowid } = db.prepare(
      'INSERT INTO members (full_name, email, phone, address, password_hash, photo) VALUES (?,?,?,?,?,?)',
    ).run(...data, hash, photo);
    res.status(201).json({ id: Number(lastInsertRowid), message: 'Registered. An admin must approve your account.' });
  });

  router.post('/login', limit, async (req, res) => {
    const email = v.email(req.body?.email);
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length > 128) throw v.bad('password is required');
    const user = db.prepare('SELECT * FROM members WHERE email = ?').get(email);
    const ok = await auth.verifyPassword(password, user ? user.password_hash : await dummyHash);
    if (!user || !ok) throw new v.HttpError(401, 'Wrong email or password');
    if (user.status !== 'active') throw new v.HttpError(403, `Your account is ${user.status}`);
    const token = auth.createSession(db, user.id);
    res.cookie('session', token, { ...cookieOptions, maxAge: auth.SESSION_MS });
    res.json({ token, member: views.fullMember(user, v.today(config.timeZone)) });
  });

  router.post('/logout', auth.requireAuth(db), (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.tokenHash);
    res.clearCookie('session', cookieOptions).status(204).end();
  });

  router.post('/change-password', limit, auth.requireAuth(db), async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !(await auth.verifyPassword(currentPassword, req.user.password_hash))) {
      throw new v.HttpError(401, 'Current password is wrong');
    }
    const hash = await auth.hashPassword(v.password(newPassword));
    db.prepare('UPDATE members SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
    db.prepare('DELETE FROM sessions WHERE member_id = ?').run(req.user.id);
    res.clearCookie('session', cookieOptions).json({ message: 'Password changed, please log in again' });
  });

  return router;
};
