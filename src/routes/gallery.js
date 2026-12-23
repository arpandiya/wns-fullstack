const { Router } = require('express');
const auth = require('../auth');
const v = require('../utils');
const { imageForm, fileUrl } = require('../upload');

const view = (s) => ({ id: s.id, caption: s.caption, sortOrder: s.sort_order, active: !!s.active, imageUrl: fileUrl(s.image) });

module.exports = ({ db, files }) => {
  const router = Router();
  router.use(auth.requireRole('admin', 'committee'));

  const find = (id) => {
    const row = db.prepare('SELECT * FROM gallery WHERE id = ?').get(v.integer(id, 'id', 1));
    if (!row) throw new v.HttpError(404, 'Slide not found');
    return row;
  };

  router.get('/', (req, res) => {
    res.json(db.prepare('SELECT * FROM gallery ORDER BY sort_order, id DESC').all().map(view));
  });

  router.post('/', imageForm('image'), (req, res) => {
    const caption = v.text(req.body.caption, 'caption', { required: true, max: 200 });
    const order = v.integer(req.body.sortOrder || 0, 'sortOrder', 0, 999);
    if (!req.image) throw v.bad('image is required');
    const { lastInsertRowid } = db.prepare('INSERT INTO gallery (image, caption, sort_order) VALUES (?,?,?)')
      .run(files.save(req.image), caption, order);
    res.status(201).json(view(find(Number(lastInsertRowid))));
  });

  router.patch('/:id', imageForm('image'), (req, res) => {
    const old = find(req.params.id);
    const b = req.body;
    const has = (key) => b[key] !== undefined;
    const caption = has('caption') ? v.text(b.caption, 'caption', { required: true, max: 200 }) : old.caption;
    const order = has('sortOrder') ? v.integer(b.sortOrder || 0, 'sortOrder', 0, 999) : old.sort_order;
    const active = has('active') ? v.bool(b.active) : old.active;
    const image = req.image ? files.save(req.image) : old.image;
    db.prepare('UPDATE gallery SET caption=?, sort_order=?, active=?, image=? WHERE id=?')
      .run(caption, order, active, image, old.id);
    if (image !== old.image) files.remove(old.image);
    res.json(view(find(old.id)));
  });

  router.delete('/:id', (req, res) => {
    const row = find(req.params.id);
    db.prepare('DELETE FROM gallery WHERE id = ?').run(row.id);
    files.remove(row.image);
    res.status(204).end();
  });

  return router;
};
