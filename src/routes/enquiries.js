const { Router } = require('express');
const auth = require('../auth');
const v = require('../utils');

const view = (e) => ({
  id: e.id, type: e.type, name: e.name, email: e.email, phone: e.phone, message: e.message,
  status: e.status, emailStatus: e.email_status, createdAt: e.created_at,
});

module.exports = ({ db }) => {
  const router = Router();
  router.use(auth.requireRole('admin'));

  const find = (id) => {
    const row = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(v.integer(id, 'id', 1));
    if (!row) throw new v.HttpError(404, 'Enquiry not found');
    return row;
  };

  router.get('/', (req, res) => {
    const { page, limit, offset } = v.paging(req.query);
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM enquiries').get();
    const rows = db.prepare("SELECT * FROM enquiries ORDER BY status = 'handled', id DESC LIMIT ? OFFSET ?").all(limit, offset);
    res.json({ items: rows.map(view), total, page, limit });
  });

  router.patch('/:id', (req, res) => {
    const row = find(req.params.id);
    const status = v.oneOf(req.body?.status, 'status', ['new', 'handled']);
    db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(status, row.id);
    res.json(view(find(row.id)));
  });

  router.delete('/:id', (req, res) => {
    db.prepare('DELETE FROM enquiries WHERE id = ?').run(find(req.params.id).id);
    res.status(204).end();
  });

  return router;
};
