const fs   = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '../data/labels.json');

const DEFAULTS = {
  entities:       [],
  assetTypes:     ['Laptop', 'Desktop', 'Monitor', 'Printer', 'UPS', 'Others'],
  accessoryTypes: ['Keyboard', 'Mouse', 'Headset', 'Webcam', 'USB Hub', 'Docking Station', 'External HDD', 'Others']
};

if (!fs.existsSync(FILE)) {
  if (!fs.existsSync(path.dirname(FILE))) fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(DEFAULTS, null, 2));
}

function read()    { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
function write(db) { fs.writeFileSync(FILE, JSON.stringify(db, null, 2)); }

function listOps(key) {
  return {
    get() { return read()[key]; },
    add(name) {
      const db = read();
      if (!db[key]) db[key] = [];
      if (db[key].includes(name)) throw new Error(`"${name}" already exists`);
      db[key].push(name);
      write(db);
      return db[key];
    },
    rename(oldName, newName) {
      const db = read();
      const idx = db[key].indexOf(oldName);
      if (idx === -1) throw new Error('Not found');
      if (db[key].includes(newName)) throw new Error(`"${newName}" already exists`);
      db[key][idx] = newName;
      write(db);
      return db[key];
    },
    remove(name) {
      const db = read();
      const idx = db[key].indexOf(name);
      if (idx === -1) return false;
      db[key].splice(idx, 1);
      write(db);
      return true;
    }
  };
}

module.exports = {
  entities:       listOps('entities'),
  assetTypes:     listOps('assetTypes'),
  accessoryTypes: listOps('accessoryTypes')
};
