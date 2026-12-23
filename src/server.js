const { createApp } = require('./app');
const { hashPassword } = require('./auth');
const v = require('./utils');

const env = process.env;
const config = {
  port: Number(env.PORT) || 3000,
  dataDir: env.DATA_DIR || './data',
  currency: env.CURRENCY || 'NZD',
  timeZone: env.APP_TIMEZONE || 'Pacific/Auckland',
  allowRegistration: env.ALLOW_SELF_REGISTRATION !== 'false',
  production: env.NODE_ENV === 'production',
  authRateLimit: 20,
  enquiryRateLimit: 5,
  trustProxy: env.TRUST_PROXY === 'true',
  societyName: env.SOCIETY_NAME || 'Whanganui Nepalese Society Inc.',
  societyNameLocal: env.SOCIETY_NAME_LOCAL ?? 'वाङ्गानुइ नेपाली समाज इन्कर्पोरेटेड',
  notifyEmail: env.NOTIFY_EMAIL || env.ADMIN_EMAIL,
  smtp: env.SMTP_HOST ? {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.MAIL_FROM || env.SMTP_USER,
  } : null,
};

async function ensureAdmin(db) {
  if (db.prepare("SELECT 1 FROM members WHERE role='admin'").get()) return;
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD === 'change-this-long-password') {
    console.warn('No admin yet. Set ADMIN_EMAIL and your own ADMIN_PASSWORD in .env, then restart.');
    return;
  }
  const email = v.email(env.ADMIN_EMAIL);
  const hash = await hashPassword(v.password(env.ADMIN_PASSWORD));
  db.prepare("INSERT INTO members (full_name, email, password_hash, role, status) VALUES (?,?,?,'admin','active')")
    .run(env.ADMIN_NAME || 'Society Admin', email, hash);
  console.log(`Admin created: ${email}`);
}

async function main() {
  v.today(config.timeZone); // fail fast on a bad time zone
  const { app, db } = createApp(config);
  await ensureAdmin(db);
  const server = app.listen(config.port, (err) => {
    if (err) throw err;
    console.log(`API running on http://localhost:${config.port}`);
  });

  // Docker stops containers with SIGTERM: finish requests, then close the database
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => {
      server.close(() => {
        db.close();
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 8000).unref();
    });
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
