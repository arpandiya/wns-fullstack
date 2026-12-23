const { Router } = require('express');
const auth = require('../auth');
const views = require('../views');
const v = require('../utils');

module.exports = ({ db, config }) => {
  const router = Router();

  router.get('/', (req, res) => {
    const today = v.today(config.timeZone);
    const expires = req.user.membership_expires_on;
    const notices = db.prepare(`
      SELECT n.*, m.full_name AS author_name FROM notices n LEFT JOIN members m ON m.id = n.author_id
      WHERE n.expires_on IS NULL OR n.expires_on >= ?
      ORDER BY n.pinned DESC, n.id DESC LIMIT 5
    `).all(today);
    const renewals = db.prepare(`
      SELECT r.*, m.full_name AS member_name, p.name AS plan_name
      FROM renewals r JOIN members m ON m.id = r.member_id JOIN plans p ON p.id = r.plan_id
      WHERE r.member_id = ? ORDER BY r.id DESC LIMIT 5
    `).all(req.user.id);
    const daysLeft = expires ? Math.round((Date.parse(expires) - Date.parse(today)) / 86_400_000) : null;

    res.json({
      profile: views.fullMember(req.user, today),
      membership: { expiresOn: expires, daysLeft, renewalDue: daysLeft === null || daysLeft <= 30 },
      latestNotices: notices.map(views.notice),
      recentRenewals: renewals.map((r) => views.renewal(r, config.currency)),
      plans: db.prepare('SELECT * FROM plans WHERE active = 1 ORDER BY duration_months').all()
        .map((p) => views.plan(p, config.currency)),
    });
  });

  router.get('/admin', auth.requireRole('admin'), (req, res) => {
    const today = v.today(config.timeZone);
    const count = (sql, ...params) => db.prepare(sql).get(...params).n;
    res.json({
      members: {
        total: count('SELECT COUNT(*) AS n FROM members'),
        active: count("SELECT COUNT(*) AS n FROM members WHERE status='active'"),
        pendingApproval: count("SELECT COUNT(*) AS n FROM members WHERE status='pending'"),
        currentMembership: count("SELECT COUNT(*) AS n FROM members WHERE status='active' AND membership_expires_on >= ?", today),
        expiringIn30Days: count(
          "SELECT COUNT(*) AS n FROM members WHERE status='active' AND membership_expires_on BETWEEN ? AND date(?, '+30 days')",
          today, today,
        ),
      },
      newEnquiries: count("SELECT COUNT(*) AS n FROM enquiries WHERE status='new'"),
      pendingRenewals: count("SELECT COUNT(*) AS n FROM renewals WHERE status='pending'"),
      approvedRevenueCents: count("SELECT COALESCE(SUM(amount_cents),0) AS n FROM renewals WHERE status='approved'"),
      currency: config.currency,
    });
  });

  return router;
};
