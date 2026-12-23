// Everything here is visible to anyone on the internet. Select fields explicitly.
const { Router } = require('express');
const path = require('node:path');
const auth = require('../auth');
const v = require('../utils');

const url = (name) => (name ? `/api/public/images/${name}` : null);
const LIVE_NOTICE = 'is_public = 1 AND (expires_on IS NULL OR expires_on >= ?)';

module.exports = ({ db, config, files, mailer }) => {
  const router = Router();
  const limit = auth.rateLimit({ max: config.enquiryRateLimit, windowMs: 60 * 60 * 1000 });

  router.get('/landing', (req, res) => {
    const slides = db.prepare('SELECT id, image, caption FROM gallery WHERE active = 1 ORDER BY sort_order, id DESC LIMIT 20').all();
    const executives = db.prepare(`SELECT id, full_name, designation, photo FROM members
      WHERE is_executive = 1 AND status = 'active' ORDER BY display_order, full_name`).all();
    const notices = db.prepare(`SELECT id, title, body, image, pinned, created_at FROM notices
      WHERE ${LIVE_NOTICE} ORDER BY pinned DESC, id DESC LIMIT 6`).all(v.today(config.timeZone));
    res.json({
      societyName: config.societyName,
      societyNameLocal: config.societyNameLocal,
      slides: slides.map((s) => ({ id: s.id, caption: s.caption, imageUrl: url(s.image) })),
      executives: executives.map((m) => ({
        id: m.id, fullName: m.full_name, designation: m.designation || 'Executive member', photoUrl: url(m.photo),
      })),
      notices: notices.map((n) => ({
        id: n.id, title: n.title, body: n.body, imageUrl: url(n.image), pinned: !!n.pinned, createdAt: n.created_at,
      })),
    });
  });

  // Serves an image only while it is actually shown on the public page
  router.get('/images/:name', (req, res) => {
    const name = path.basename(req.params.name);
    const visible = db.prepare(`
      SELECT 1 FROM gallery WHERE image = ? AND active = 1
      UNION ALL SELECT 1 FROM members WHERE photo = ? AND is_executive = 1 AND status = 'active'
      UNION ALL SELECT 1 FROM notices WHERE image = ? AND ${LIVE_NOTICE}
    `).get(name, name, name, v.today(config.timeZone));
    if (!visible) throw new v.HttpError(404, 'Not found');
    res.sendFile(path.join(files.dir, name), { cacheControl: false });
  });

  router.post('/enquiries', limit, (req, res) => {
    const b = req.body || {};
    // Hidden field that people never see; bots tend to fill it in
    if (b.website) return res.status(201).json({ message: 'Thank you, your message has been received.' });

    const type = v.oneOf(b.type, 'type', ['membership', 'enquiry']);
    const name = v.text(b.name, 'name', { required: true, max: 100 }).replace(/\s+/g, ' ');
    const email = v.email(b.email);
    const phone = v.text(b.phone, 'phone', { max: 30 });
    const message = v.text(b.message, 'message', { required: true, max: 3000 });
    const { lastInsertRowid: id } = db.prepare(
      'INSERT INTO enquiries (type, name, email, phone, message) VALUES (?,?,?,?,?)',
    ).run(type, name, email, phone, message);

    // Saved first, then emailed in the background, so a mail fault never loses a request
    const label = type === 'membership' ? 'Membership request' : 'Enquiry';
    const setStatus = (status) => db.prepare('UPDATE enquiries SET email_status = ? WHERE id = ?').run(status, id);
    mailer({
      subject: `[${config.societyName}] ${label} from ${name}`,
      replyTo: email,
      text: `${label} #${id}\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || '-'}\n\n${message}\n`,
    }).then(setStatus, (err) => {
      console.error(`Email for enquiry #${id} failed: ${err.message}`);
      setStatus('failed');
    }).catch((err) => console.error(err.message));

    res.status(201).json({ message: 'Thank you, your message has been received.' });
  });

  return router;
};
