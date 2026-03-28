const pool   = require('./pgPool');
const crypto = require('crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

async function initDb() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS assets (
        id             SERIAL PRIMARY KEY,
        entity         TEXT NOT NULL,
        emp_code       TEXT,
        username       TEXT NOT NULL,
        designation    TEXT NOT NULL DEFAULT '',
        asset_type     TEXT NOT NULL,
        asset_tag      TEXT,
        status         TEXT NOT NULL DEFAULT 'Stock',
        remarks        TEXT,
        previous_users TEXT[] DEFAULT '{}',
        created_at     TIMESTAMP DEFAULT NOW(),
        updated_at     TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS accessories (
        id             SERIAL PRIMARY KEY,
        entity         TEXT NOT NULL,
        username       TEXT NOT NULL,
        designation    TEXT NOT NULL DEFAULT '',
        item_type      TEXT NOT NULL,
        item_tag       TEXT,
        status         TEXT NOT NULL DEFAULT 'Stock',
        remarks        TEXT,
        previous_users TEXT[] DEFAULT '{}',
        created_at     TIMESTAMP DEFAULT NOW(),
        updated_at     TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS users (
        id         SERIAL PRIMARY KEY,
        name       TEXT NOT NULL,
        username   TEXT UNIQUE NOT NULL,
        password   TEXT NOT NULL,
        role       TEXT NOT NULL DEFAULT 'user',
        entities   TEXT[] DEFAULT '{}',
        active     BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS labels (
        id       SERIAL PRIMARY KEY,
        category TEXT NOT NULL,
        name     TEXT NOT NULL,
        UNIQUE(category, name)
      );
    `);

    // Seed default admin if no users exist
    const { rows } = await client.query('SELECT COUNT(*) FROM users');
    if (Number(rows[0].count) === 0) {
      await client.query(
        `INSERT INTO users (name, username, password, role, entities, active)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        ['Administrator', 'admin', hashPassword('admin123'), 'admin', [], true]
      );
      console.log('  Seeded default admin user (admin / admin123)');
    }

    // Seed default label values if labels table is empty
    const { rows: labelRows } = await client.query('SELECT COUNT(*) FROM labels');
    if (Number(labelRows[0].count) === 0) {
      const defaults = [
        ['asset_type',      'Laptop'],
        ['asset_type',      'Desktop'],
        ['asset_type',      'Monitor'],
        ['asset_type',      'Printer'],
        ['asset_type',      'UPS'],
        ['asset_type',      'Others'],
        ['accessory_type',  'Keyboard'],
        ['accessory_type',  'Mouse'],
        ['accessory_type',  'Headset'],
        ['accessory_type',  'Webcam'],
        ['accessory_type',  'USB Hub'],
        ['accessory_type',  'Docking Station'],
        ['accessory_type',  'External HDD'],
        ['accessory_type',  'Others']
      ];
      for (const [category, name] of defaults) {
        await client.query(
          'INSERT INTO labels (category, name) VALUES ($1,$2) ON CONFLICT DO NOTHING',
          [category, name]
        );
      }
    }

    console.log('  Database schema ready');
  } finally {
    client.release();
  }
}

module.exports = initDb;
