const { Router } = require('express');
const auth = require('../auth');
const views = require('../views');
const v = require('../utils');
const { imageForm } = require('../upload');

const SELECT = 'SELECT n.*, m.full_name AS author_name FROM notices n LEFT JOIN members m ON m.id = n.author_id';

module.exports = ({ db, config, files }) => {
  const router = Router();
  const editors = auth.requireRole('admin', 'committee');
  const isEditor = (user) => user.role !== 'member';

  const find = (id) => {
    const row = db.prepare(`${SELECT} WHERE n.id = ?`).get(v.integer(id, 'id', 1));
    if (!row) throw new v.HttpError(404, 'Notice not found');
    return row;
  };

  router.get('/', (req, res) => {
    const { page, limit, offset } = v.paging(req.query);
    // Editors can add ?includeExpired=true
    const all = isEditor(req.user) && req.query.includeExpired === 'true';
    const clause = all ? '' : 'WHERE n.expires_on IS NULL OR n.expires_on >= ?';
    const params = all ? [] : [v.today(config.timeZone)];
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM notices n ${clause}`).get(...params);
    const rows = db.prepare(`${SELECT} ${clause} ORDER BY n.pinned DESC, n.id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);
    res.json({ items: rows.map(views.notice), total, page, limit });
  });

  router.get('/:id', (req, res) => {
    const row = find(req.params.id);
    if (!isEditor(req.user) && row.expires_on && row.expires_on < v.today(config.timeZone)) {
      throw new v.HttpError(404, 'Notice not found');
    }
    res.json(views.notice(row));
  });

  router.post('/', editors, imageForm('image'), (req, res) => {
    const b = req.body;
    const data = [
      v.text(b.title, 'title', { required: true, max: 150 }),
      v.text(b.body, 'body', { required: true, max: 10_000 }),
      v.bool(b.pinned),
      v.date(b.expiresOn, 'expiresOn'),
      v.bool(b.isPublic),
    ];
    const image = req.image ? files.save(req.image) : null;
    const { lastInsertRowid } = db.prepare(
      'INSERT INTO notices (title, body, pinned, expires_on, is_public, image, author_id) VALUES (?,?,?,?,?,?,?)',
    ).run(...data, image, req.user.id);
    res.status(201).json(views.notice(find(Number(lastInsertRowid))));
  });

  router.patch('/:id', editors, imageForm('image'), (req, res) => {
    const old = find(req.params.id);
    const b = req.body;
    const has = (key) => b[key] !== undefined;
    const title = has('title') ? v.text(b.title, 'title', { required: true, max: 150 }) : old.title;
    const body = has('body') ? v.text(b.body, 'body', { required: true, max: 10_000 }) : old.body;
    const pinned = has('pinned') ? v.bool(b.pinned) : old.pinned;
    const expires = has('expiresOn') ? v.date(b.expiresOn, 'expiresOn') : old.expires_on;
    const isPublic = has('isPublic') ? v.bool(b.isPublic) : old.is_public;
    let image = old.image;
    if (req.image) image = files.save(req.image);
    else if (v.bool(b.removeImage)) image = null;
    db.prepare(`UPDATE notices SET title=?, body=?, pinned=?, expires_on=?, is_public=?, image=?, updated_at=datetime('now') WHERE id=?`)
      .run(title, body, pinned, expires, isPublic, image, old.id);
    if (image !== old.image) files.remove(old.image);
    res.json(views.notice(find(old.id)));
  });

  router.delete('/:id', editors, (req, res) => {
    const row = find(req.params.id);
    db.prepare('DELETE FROM notices WHERE id = ?').run(row.id);
    files.remove(row.image);
    res.status(204).end();
  });

  return router;
};
