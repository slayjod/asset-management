const pool   = require('./pgPool');
const crypto = require('crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const attempt = crypto.scryptSync(password, salt, 64).toString('hex');
  return attempt === hash;
}

function strip(u) {
  if (!u) return null;
  const { password: _, ...rest } = u;
  return rest;
}

const userDb = {
  async all() {
    const { rows } = await pool.query('SELECT * FROM users ORDER BY id');
    return rows.map(strip);
  },

  async getById(id) {
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [Number(id)]);
    return strip(rows[0]);
  },

  async getByUsername(username) {
    const { rows } = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    return rows[0] || null;   // returns with password (needed for verify)
  },

  async create(data) {
    const { rows } = await pool.query(
      `INSERT INTO users (name, username, password, role, entities, active)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        data.name,
        data.username,
        hashPassword(data.password),
        data.role     || 'user',
        data.entities || [],
        true
      ]
    );
    return strip(rows[0]);
  },

  async update(id, data) {
    const existing = await pool.query('SELECT * FROM users WHERE id = $1', [Number(id)]);
    if (!existing.rows.length) return null;
    const e = existing.rows[0];

    const name     = data.name     ?? e.name;
    const username = data.username ?? e.username;
    const role     = data.role     ?? e.role;
    const entities = data.entities ?? e.entities;
    const active   = data.active   !== undefined ? data.active : e.active;
    const password = data.password ? hashPassword(data.password) : e.password;

    const { rows } = await pool.query(
      `UPDATE users SET name=$1, username=$2, password=$3, role=$4, entities=$5, active=$6, updated_at=NOW()
       WHERE id=$7 RETURNING *`,
      [name, username, password, role, entities, active, Number(id)]
    );
    return strip(rows[0]);
  },

  async delete(id) {
    const { rowCount } = await pool.query('DELETE FROM users WHERE id = $1', [Number(id)]);
    return rowCount > 0;
  },

  verify: verifyPassword
};

module.exports = userDb;
