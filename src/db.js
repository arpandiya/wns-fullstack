const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function openDb(dataDir) {
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'society.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      address TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin','committee','member')),
      designation TEXT,
      photo TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended')),
      membership_expires_on TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      image TEXT,
      pinned INTEGER NOT NULL DEFAULT 0,
      expires_on TEXT,
      author_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      duration_months INTEGER NOT NULL CHECK (duration_months > 0),
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      description TEXT,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS renewals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES members(id),
      plan_id INTEGER NOT NULL REFERENCES plans(id),
      amount_cents INTEGER NOT NULL,
      duration_months INTEGER NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','bank_transfer','card','other')),
      payment_reference TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
      period_start TEXT,
      period_end TEXT,
      reviewed_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- A member can only have one request waiting for review
    CREATE UNIQUE INDEX IF NOT EXISTS one_pending_renewal
      ON renewals(member_id) WHERE status = 'pending';

    CREATE TABLE IF NOT EXISTS gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      image TEXT NOT NULL,
      caption TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('membership','enquiry')),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','handled')),
      email_status TEXT NOT NULL DEFAULT 'sending' CHECK (email_status IN ('sending','sent','failed','not_configured')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Columns added after the first release. Nothing becomes public until someone ticks it.
  addColumn(db, 'members', 'is_executive', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'members', 'display_order', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'notices', 'is_public', 'INTEGER NOT NULL DEFAULT 0');

  if (db.prepare('SELECT COUNT(*) AS n FROM plans').get().n === 0) {
    const add = db.prepare('INSERT INTO plans (name, duration_months, price_cents, description) VALUES (?,?,?,?)');
    add.run('Monthly', 1, 1000, 'Sample plan - edit price');
    add.run('Half-yearly', 6, 5500, 'Sample plan - edit price');
    add.run('Annual', 12, 10000, 'Sample plan - edit price');
  }
  return db;
}

function addColumn(db, table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = { openDb, transaction };
