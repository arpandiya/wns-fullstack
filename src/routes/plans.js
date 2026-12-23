const { Router } = require('express');
const auth = require('../auth');
const views = require('../views');
const v = require('../utils');

module.exports = ({ db, config }) => {
  const router = Router();
  const adminOnly = auth.requireRole('admin');
  const view = (p) => views.plan(p, config.currency);

  const find = (id) => {
    const row = db.prepare('SELECT * FROM plans WHERE id = ?').get(v.integer(id, 'id', 1));
    if (!row) throw new v.HttpError(404, 'Plan not found');
    return row;
  };
  const assertNameFree = (name, id = 0) => {
    if (db.prepare('SELECT 1 FROM plans WHERE name = ? AND id <> ?').get(name, id)) {
      throw new v.HttpError(409, 'A plan with that name already exists');
    }
  };

  router.get('/', (req, res) => {
    const clause = req.user.role === 'admin' ? '' : 'WHERE active = 1';
    res.json(db.prepare(`SELECT * FROM plans ${clause} ORDER BY duration_months`).all().map(view));
  });

  router.post('/', adminOnly, (req, res) => {
    const b = req.body || {};
    const name = v.text(b.name, 'name', { required: true, max: 80 });
    const months = v.integer(b.durationMonths, 'durationMonths', 1, 120);
    const price = v.integer(b.priceCents, 'priceCents');
    const description = v.text(b.description, 'description', { max: 500 });
    assertNameFree(name);
    const { lastInsertRowid } = db.prepare(
      'INSERT INTO plans (name, duration_months, price_cents, description) VALUES (?,?,?,?)',
    ).run(name, months, price, description);
    res.status(201).json(view(find(Number(lastInsertRowid))));
  });

  // Plans are retired with { "active": false }, never deleted, so history stays intact
  router.patch('/:id', adminOnly, (req, res) => {
    const old = find(req.params.id);
    const b = req.body || {};
    const has = (key) => b[key] !== undefined;
    const name = has('name') ? v.text(b.name, 'name', { required: true, max: 80 }) : old.name;
    assertNameFree(name, old.id);
    db.prepare('UPDATE plans SET name=?, duration_months=?, price_cents=?, description=?, active=? WHERE id=?').run(
      name,
      has('durationMonths') ? v.integer(b.durationMonths, 'durationMonths', 1, 120) : old.duration_months,
      has('priceCents') ? v.integer(b.priceCents, 'priceCents') : old.price_cents,
      has('description') ? v.text(b.description, 'description', { max: 500 }) : old.description,
      has('active') ? v.bool(b.active) : old.active,
      old.id,
    );
    res.json(view(find(old.id)));
  });

  return router;
};
