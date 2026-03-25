const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');

const FILE = path.join(__dirname, '../data/users.json');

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

function read() {
  return JSON.parse(fs.readFileSync(FILE, 'utf8'));
}

function write(db) {
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
}

function now() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// Seed default admin on first run
if (!fs.existsSync(FILE)) {
  const db = {
    nextId: 2,
    records: [{
      id: 1,
      name: 'Administrator',
      username: 'admin',
      password: hashPassword('admin123'),
      role: 'admin',
      entities: [],           // empty = access to all (admin only)
      active: true,
      created_at: now(),
      updated_at: now()
    }]
  };
  if (!fs.existsSync(path.dirname(FILE))) fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
}

const userDb = {
  all() {
    return read().records.map(u => ({ ...u, password: undefined }));
  },

  getById(id) {
    const u = read().records.find(r => r.id === Number(id));
    if (!u) return null;
    return { ...u, password: undefined };
  },

  getByUsername(username) {
    return read().records.find(r => r.username === username) || null;
  },

  create(data) {
    const store = read();
    if (store.records.find(r => r.username === data.username))
      throw new Error('Username already exists');
    const record = {
      id:         store.nextId++,
      name:       data.name,
      username:   data.username,
      password:   hashPassword(data.password),
      role:       data.role || 'user',
      entities:   data.entities || [],
      active:     true,
      created_at: now(),
      updated_at: now()
    };
    store.records.push(record);
    write(store);
    return { ...record, password: undefined };
  },

  update(id, data) {
    const store = read();
    const idx = store.records.findIndex(r => r.id === Number(id));
    if (idx === -1) return null;
    const existing = store.records[idx];

    // Username uniqueness check (excluding self)
    if (data.username && data.username !== existing.username) {
      if (store.records.find(r => r.username === data.username))
        throw new Error('Username already exists');
    }

    const updated = {
      ...existing,
      name:       data.name       ?? existing.name,
      username:   data.username   ?? existing.username,
      role:       data.role       ?? existing.role,
      entities:   data.entities   ?? existing.entities,
      active:     data.active     !== undefined ? data.active : existing.active,
      updated_at: now()
    };
    if (data.password) updated.password = hashPassword(data.password);
    store.records[idx] = updated;
    write(store);
    return { ...updated, password: undefined };
  },

  delete(id) {
    const store = read();
    const idx = store.records.findIndex(r => r.id === Number(id));
    if (idx === -1) return false;
    store.records.splice(idx, 1);
    write(store);
    return true;
  },

  verify: verifyPassword
};

module.exports = userDb;
