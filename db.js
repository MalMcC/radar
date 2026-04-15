/**
 * db.js — SQLite database setup for Radar
 * Schema: agents, users, seen_events, alerts
 */

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'radar.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDb() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      slug             TEXT    NOT NULL UNIQUE,
      name             TEXT    NOT NULL,
      logo_url         TEXT,
      active           INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS users (
      id                   INTEGER PRIMARY KEY AUTOINCREMENT,
      postcode             TEXT    NOT NULL,
      lat                  REAL,
      lon                  REAL,
      radius_km            REAL    NOT NULL DEFAULT 1.0,
      notifications_enabled INTEGER NOT NULL DEFAULT 1,
      referring_agent_id   INTEGER REFERENCES agents(id)
    );

    CREATE TABLE IF NOT EXISTS seen_events (
      source       TEXT    NOT NULL,
      external_id  TEXT    NOT NULL,
      user_id      INTEGER NOT NULL REFERENCES users(id),
      seen_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (source, external_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id),
      type        TEXT    NOT NULL,
      title       TEXT    NOT NULL,
      address     TEXT,
      detail      TEXT,
      source_url  TEXT,
      occurred_at TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed test user if none exist
  const userCount = db.prepare('SELECT COUNT(*) as n FROM users').get();
  if (userCount.n === 0) {
    db.prepare(`
      INSERT INTO users (postcode, radius_km, notifications_enabled)
      VALUES (?, ?, ?)
    `).run('BS1 4JT', 1, 1);
    console.log('[db] Seeded test user: BS1 4JT, radius 1km');
  }

  console.log('[db] Database ready at', DB_PATH);
  return db;
}

function hasSeen(source, externalId, userId) {
  const db = getDb();
  const row = db.prepare(
    'SELECT 1 FROM seen_events WHERE source=? AND external_id=? AND user_id=?'
  ).get(source, externalId, userId);
  return !!row;
}

function markSeen(source, externalId, userId) {
  const db = getDb();
  db.prepare(
    'INSERT OR IGNORE INTO seen_events (source, external_id, user_id) VALUES (?, ?, ?)'
  ).run(source, externalId, userId);
}

function createAlert({ userId, type, title, address, detail, sourceUrl, occurredAt }) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO alerts (user_id, type, title, address, detail, source_url, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(userId, type, title, address || null, detail || null, sourceUrl || null, occurredAt || null);
  return info.lastInsertRowid;
}

function getAllActiveUsers() {
  const db = getDb();
  return db.prepare('SELECT * FROM users WHERE notifications_enabled = 1').all();
}

function updateUserLatLon(userId, lat, lon) {
  const db = getDb();
  db.prepare('UPDATE users SET lat=?, lon=? WHERE id=?').run(lat, lon, userId);
}

module.exports = { initDb, getDb, hasSeen, markSeen, createAlert, getAllActiveUsers, updateUserLatLon };
