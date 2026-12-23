const { Router } = require('express');
const auth = require('../auth');
const views = require('../views');
const v = require('../utils');
const { transaction } = require('../db');

const METHODS = ['cash', 'bank_transfer', 'card', 'other'];
const SELECT = `SELECT r.*, m.full_name AS member_name, p.name AS plan_name
  FROM renewals r JOIN members m ON m.id = r.member_id JOIN plans p ON p.id = r.plan_id`;

module.exports = ({ db, config }) => {
  const router = Router();
  const adminOnly = auth.requireRole('admin');
  const view = (r) => views.renewal(r, config.currency);

  const find = (id) => {
    const row = db.prepare(`${SELECT} WHERE r.id = ?`).get(v.integer(id, 'id', 1));
    if (!row) throw new v.HttpError(404, 'Renewal not found');
    return row;
  };
  const assertPending = (r) => {
    if (r.status !== 'pending') throw new v.HttpError(409, `Renewal is already ${r.status}`);
  };

  // Member requests a renewal. Price and duration always come from the plan.
  router.post('/', (req, res) => {
    const b = req.body || {};
    const plan = db.prepare('SELECT * FROM plans WHERE id = ? AND active = 1').get(v.integer(b.planId, 'planId', 1));
    if (!plan) throw new v.HttpError(404, 'Plan not available');
    const method = v.oneOf(b.paymentMethod, 'paymentMethod', METHODS);
    const reference = v.text(b.paymentReference, 'paymentReference', { max: 100 });
    if (db.prepare("SELECT 1 FROM renewals WHERE member_id = ? AND status = 'pending'").get(req.user.id)) {
      throw new v.HttpError(409, 'You already have a renewal waiting for review');
    }
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO renewals (member_id, plan_id, amount_cents, duration_months, payment_method, payment_reference)
      VALUES (?,?,?,?,?,?)
    `).run(req.user.id, plan.id, plan.price_cents, plan.duration_months, method, reference);
    res.status(201).json(view(find(Number(lastInsertRowid))));
  });

  router.get('/', (req, res) => {
    const { page, limit, offset } = v.paging(req.query);
    const where = [];
    const params = [];
    if (req.user.role !== 'admin') {
      where.push('r.member_id = ?');
      params.push(req.user.id);
    } else if (req.query.memberId) {
      where.push('r.member_id = ?');
      params.push(v.integer(req.query.memberId, 'memberId', 1));
    }
    if (req.query.status) {
      where.push('r.status = ?');
      params.push(v.oneOf(req.query.status, 'status', ['pending', 'approved', 'rejected', 'cancelled']));
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM renewals r ${clause}`).get(...params);
    const rows = db.prepare(`${SELECT} ${clause} ORDER BY r.id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    res.json({ items: rows.map(view), total, page, limit });
  });

  // Admin confirms payment was received, which extends the membership
  router.post('/:id/approve', adminOnly, (req, res) => {
    const note = v.text(req.body?.note, 'note', { max: 500 });
    const id = transaction(db, () => {
      const r = find(req.params.id);
      assertPending(r);
      const { membership_expires_on: expires } = db.prepare('SELECT * FROM members WHERE id = ?').get(r.member_id);
      const today = v.today(config.timeZone);
      // Renewing early adds time on the end; a lapsed membership restarts today.
      // periodEnd is the new expiry date.
      const start = expires && expires >= today ? expires : today;
      const end = v.addMonths(start, r.duration_months);
      db.prepare(`UPDATE renewals SET status='approved', period_start=?, period_end=?, reviewed_by=?,
        reviewed_at=datetime('now'), note=? WHERE id=?`).run(start, end, req.user.id, note, r.id);
      db.prepare('UPDATE members SET membership_expires_on = ? WHERE id = ?').run(end, r.member_id);
      return r.id;
    });
    res.json(view(find(id)));
  });

  router.post('/:id/reject', adminOnly, (req, res) => {
    const note = v.text(req.body?.note, 'note', { required: true, max: 500 });
    const r = find(req.params.id);
    assertPending(r);
    db.prepare(`UPDATE renewals SET status='rejected', reviewed_by=?, reviewed_at=datetime('now'), note=? WHERE id=?`)
      .run(req.user.id, note, r.id);
    res.json(view(find(r.id)));
  });

  router.post('/:id/cancel', (req, res) => {
    const r = find(req.params.id);
    if (r.member_id !== req.user.id) throw new v.HttpError(404, 'Renewal not found');
    assertPending(r);
    db.prepare("UPDATE renewals SET status='cancelled' WHERE id=?").run(r.id);
    res.json(view(find(r.id)));
  });

  return router;
};
