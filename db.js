const { Pool } = require('pg')

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('railway') 
    ? { rejectUnauthorized: false } 
    : false
})

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS agents (
      id SERIAL PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      logo_url TEXT NOT NULL,
      active BOOLEAN DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      postcode TEXT NOT NULL,
      lat DOUBLE PRECISION,
      lon DOUBLE PRECISION,
      radius_km DOUBLE PRECISION DEFAULT 1.0,
      notifications_enabled BOOLEAN DEFAULT true,
      referring_agent_id INTEGER REFERENCES agents(id),
      created_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS seen_events (
      id SERIAL PRIMARY KEY,
      source TEXT NOT NULL,
      external_id TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id),
      seen_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE(source, external_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id),
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      address TEXT,
      detail TEXT,
      source_url TEXT,
      occurred_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT now()
    );
  `)

  // Seed test user if none exist
  const { rows } = await pool.query('SELECT COUNT(*) FROM users')
  if (parseInt(rows[0].count) === 0) {
    await pool.query(
      `INSERT INTO users (postcode, radius_km, notifications_enabled) VALUES ($1, $2, $3)`,
      ['BS1 4JT', 1.0, true]
    )
    console.log('[db] Seeded test user: BS1 4JT')
  }

  console.log('[db] Schema ready')
}

async function getUsers() {
  const { rows } = await pool.query('SELECT * FROM users WHERE notifications_enabled = true')
  return rows
}

async function hasSeenEvent(source, externalId, userId) {
  const { rows } = await pool.query(
    'SELECT 1 FROM seen_events WHERE source=$1 AND external_id=$2 AND user_id=$3',
    [source, externalId, userId]
  )
  return rows.length > 0
}

async function markEventSeen(source, externalId, userId) {
  await pool.query(
    'INSERT INTO seen_events (source, external_id, user_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
    [source, externalId, userId]
  )
}

async function saveAlert(alert) {
  await pool.query(
    `INSERT INTO alerts (user_id, type, title, address, detail, source_url, occurred_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [alert.userId, alert.type, alert.title, alert.address, alert.detail, alert.sourceUrl, alert.occurredAt]
  )
}

async function updateUserGeo(userId, lat, lon) {
  await pool.query('UPDATE users SET lat=$1, lon=$2 WHERE id=$3', [lat, lon, userId])
}

module.exports = { init, getUsers, hasSeenEvent, markEventSeen, saveAlert, updateUserGeo, pool }
