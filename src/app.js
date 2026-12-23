const express = require('express');
const path = require('node:path');
const { openDb } = require('./db');
const { requireAuth } = require('./auth');
const { fileStore } = require('./upload');
const { createMailer } = require('./mailer');

function createApp(config, { mailer = createMailer(config) } = {}) {
  const db = openDb(config.dataDir);
  const files = fileStore(config.dataDir);
  const deps = { db, config, files, mailer };
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  // Serves the built React app (web/dist) when it exists
  app.use(express.static(path.join(__dirname, '../web/dist')));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', require('./routes/auth')(deps));
  app.use('/api/public', require('./routes/public')(deps));

  // Everything below needs a logged-in, active member (including images)
  app.use('/api', requireAuth(db));
  app.use('/api/files', express.static(files.dir, { index: false, fallthrough: false, cacheControl: false }));
  app.use('/api/members', require('./routes/members')(deps));
  app.use('/api/notices', require('./routes/notices')(deps));
  app.use('/api/plans', require('./routes/plans')(deps));
  app.use('/api/renewals', require('./routes/renewals')(deps));
  app.use('/api/dashboard', require('./routes/dashboard')(deps));
  app.use('/api/gallery', require('./routes/gallery')(deps));
  app.use('/api/enquiries', require('./routes/enquiries')(deps));

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    const message = status >= 500 ? 'Server error' : status === 404 ? 'Not found' : err.message;
    res.status(status).json({ error: message });
  });

  return { app, db };
}

module.exports = { createApp };
