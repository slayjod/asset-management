const fs   = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '../data/assets.json');

if (!fs.existsSync(FILE)) {
  if (!fs.existsSync(path.dirname(FILE))) fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ nextId: 1, records: [] }, null, 2));
}

function read()    { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
function write(db) { fs.writeFileSync(FILE, JSON.stringify(db, null, 2)); }
function now()     { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

const db = {
  all(filter = {}) {
    let { records } = read();
    const { search, type, status, entities } = filter;
    if (entities && entities.length) records = records.filter(r => entities.includes(r.entity));
    if (search) {
      const q = search.toLowerCase();
      records = records.filter(r =>
        r.entity.toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q) ||
        (r.asset_tag || '').toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q)
      );
    }
    if (type)   records = records.filter(r => r.asset_type === type);
    if (status) records = records.filter(r => r.status     === status);
    return [...records].reverse();
  },

  getById(id) { return read().records.find(r => r.id === Number(id)) || null; },

  insert(data) {
    const store = read();
    const record = {
      id:          store.nextId++,
      entity:      data.entity,
      username:    data.username,
      designation: data.designation,
      asset_type:  data.asset_type,
      asset_tag:      data.asset_tag      || null,
      status:         data.status         || 'Stock',
      remarks:        data.remarks        || null,
      previous_users: data.previous_users || [],
      created_at:     now(),
      updated_at:     now()
    };
    store.records.push(record);
    write(store);
    return record;
  },

  update(id, data) {
    const store = read();
    const idx = store.records.findIndex(r => r.id === Number(id));
    if (idx === -1) return null;
    store.records[idx] = { ...store.records[idx], ...data, updated_at: now() };
    write(store);
    return store.records[idx];
  },

  delete(id) {
    const store = read();
    const before = store.records.length;
    store.records = store.records.filter(r => r.id !== Number(id));
    if (store.records.length === before) return false;
    write(store);
    return true;
  },

  stats(filter = {}) {
    let { records } = read();
    if (filter.entities && filter.entities.length)
      records = records.filter(r => filter.entities.includes(r.entity));

    const byType = {}, byStatus = {};
    records.forEach(r => {
      byType[r.asset_type] = (byType[r.asset_type] || 0) + 1;
      byStatus[r.status]   = (byStatus[r.status]   || 0) + 1;
    });
    const count = s => records.filter(r => r.status === s).length;
    return {
      total:    records.length,
      assigned: count('Assigned'),
      stock:    count('Stock'),
      repair:   count('Need to Repair'),
      scrap:    count('Scrap'),
      byType:   Object.entries(byType).map(([type, count])     => ({ type, count })).sort((a,b)=>b.count-a.count),
      byStatus: Object.entries(byStatus).map(([status, count]) => ({ status, count }))
    };
  },

  uniqueEntities() {
    return [...new Set(read().records.map(r => r.entity))].sort();
  }
};

module.exports = db;
