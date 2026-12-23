const { Router } = require('express');
const auth = require('../auth');
const views = require('../views');
const v = require('../utils');
const { imageForm } = require('../upload');
const { transaction } = require('../db');

const ROLES = ['admin', 'committee', 'member'];
const STATUSES = ['pending', 'active', 'suspended'];

module.exports = ({ db, config, files }) => {
  const router = Router();
  const adminOnly = auth.requireRole('admin');
  const today = () => v.today(config.timeZone);

  const find = (id) => {
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(v.integer(id, 'id', 1));
    if (!member) throw new v.HttpError(404, 'Member not found');
    return member;
  };

  const assertNotLastAdmin = (member) => {
    if (member.role !== 'admin' || member.status !== 'active') return;
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM members WHERE role='admin' AND status='active'").get();
    if (n <= 1) throw new v.HttpError(409, 'The society must keep at least one active admin');
  };

  // Applies a partial update to the fields the caller is allowed to change
  const update = (member, body, image, isAdmin) => {
    const changes = {};
    const has = (key) => body[key] !== undefined;
    if (has('fullName')) changes.full_name = v.text(body.fullName, 'fullName', { required: true, max: 100 });
    if (has('phone')) changes.phone = v.text(body.phone, 'phone', { max: 30 });
    if (has('address')) changes.address = v.text(body.address, 'address', { max: 300 });
    if (isAdmin) {
      if (has('email')) changes.email = v.email(body.email);
      if (has('role')) changes.role = v.oneOf(body.role, 'role', ROLES);
      if (has('status')) changes.status = v.oneOf(body.status, 'status', STATUSES);
      if (has('designation')) changes.designation = v.text(body.designation, 'designation', { max: 80 });
      if (has('isExecutive')) changes.is_executive = v.bool(body.isExecutive);
      if (has('displayOrder')) changes.display_order = v.integer(body.displayOrder || 0, 'displayOrder', 0, 999);
      if (has('membershipExpiresOn')) {
        changes.membership_expires_on = v.date(body.membershipExpiresOn, 'membershipExpiresOn');
      }
    }
    if ((changes.role && changes.role !== 'admin') || (changes.status && changes.status !== 'active')) {
      assertNotLastAdmin(member);
    }
    if (changes.email && db.prepare('SELECT 1 FROM members WHERE email = ? AND id <> ?').get(changes.email, member.id)) {
      throw new v.HttpError(409, 'That email is already registered');
    }
    if (image) changes.photo = files.save(image);

    const columns = Object.keys(changes); // fixed names set above, never user input
    if (columns.length) {
      db.prepare(`UPDATE members SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
        .run(...columns.map((c) => changes[c]), member.id);
    }
    if (image) files.remove(member.photo);
    if (changes.status && changes.status !== 'active') {
      db.prepare('DELETE FROM sessions WHERE member_id = ?').run(member.id);
    }
    return views.fullMember(find(member.id), today());
  };

  router.get('/me', (req, res) => res.json(views.fullMember(req.user, today())));

  router.patch('/me', imageForm('photo'), (req, res) => {
    res.json(update(req.user, req.body, req.image, false));
  });

  // Admins see everyone with all fields; others see the active member directory
  router.get('/', (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const { page, limit, offset } = v.paging(req.query);
    const where = [];
    const params = [];
    if (!isAdmin) where.push("status = 'active'");
    else if (req.query.status) {
      where.push('status = ?');
      params.push(v.oneOf(req.query.status, 'status', STATUSES));
    }
    if (req.query.role) {
      where.push('role = ?');
      params.push(v.oneOf(req.query.role, 'role', ROLES));
    }
    const search = v.text(req.query.search, 'search', { max: 100 });
    if (search) {
      // Only admins may search by email
      where.push(isAdmin ? '(instr(lower(full_name), lower(?)) OR instr(email, lower(?)))' : 'instr(lower(full_name), lower(?))');
      params.push(...(isAdmin ? [search, search] : [search]));
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM members ${clause}`).get(...params);
    const rows = db.prepare(`SELECT * FROM members ${clause} ORDER BY full_name, id LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);
    const items = rows.map((m) => (isAdmin ? views.fullMember(m, today()) : views.directoryMember(m)));
    res.json({ items, total, page, limit });
  });

  router.get('/:id', (req, res) => {
    const member = find(req.params.id);
    if (req.user.role === 'admin' || req.user.id === member.id) return res.json(views.fullMember(member, today()));
    if (member.status !== 'active') throw new v.HttpError(404, 'Member not found');
    res.json(views.directoryMember(member));
  });

  router.post('/', adminOnly, imageForm('photo'), async (req, res) => {
    const b = req.body;
    const fullName = v.text(b.fullName, 'fullName', { required: true, max: 100 });
    const email = v.email(b.email);
    const phone = v.text(b.phone, 'phone', { max: 30 });
    const address = v.text(b.address, 'address', { max: 300 });
    const designation = v.text(b.designation, 'designation', { max: 80 });
    const role = v.oneOf(b.role || 'member', 'role', ROLES);
    const isExecutive = v.bool(b.isExecutive);
    const displayOrder = v.integer(b.displayOrder || 0, 'displayOrder', 0, 999);
    const hash = await auth.hashPassword(v.password(b.password));
    if (db.prepare('SELECT 1 FROM members WHERE email = ?').get(email)) {
      throw new v.HttpError(409, 'That email is already registered');
    }
    const photo = req.image ? files.save(req.image) : null;
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO members (full_name, email, phone, address, designation, role, password_hash, photo,
        is_executive, display_order, status)
      VALUES (?,?,?,?,?,?,?,?,?,?,'active')
    `).run(fullName, email, phone, address, designation, role, hash, photo, isExecutive, displayOrder);
    res.status(201).json(views.fullMember(find(Number(lastInsertRowid)), today()));
  });

  router.patch('/:id', adminOnly, imageForm('photo'), (req, res) => {
    res.json(update(find(req.params.id), req.body, req.image, true));
  });

  router.delete('/:id', adminOnly, (req, res) => {
    const member = find(req.params.id);
    assertNotLastAdmin(member);
    transaction(db, () => {
      // Approved payments are financial history and must survive
      if (db.prepare("SELECT 1 FROM renewals WHERE member_id = ? AND status = 'approved'").get(member.id)) {
        throw new v.HttpError(409, 'Member has payment history. Set status to "suspended" instead.');
      }
      db.prepare('DELETE FROM renewals WHERE member_id = ?').run(member.id);
      db.prepare('DELETE FROM members WHERE id = ?').run(member.id);
    });
    files.remove(member.photo);
    res.status(204).end();
  });

  return router;
};
