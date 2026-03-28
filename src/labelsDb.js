const pool = require('./pgPool');

async function getList(category) {
  const { rows } = await pool.query(
    'SELECT name FROM labels WHERE category=$1 ORDER BY name',
    [category]
  );
  return rows.map(r => r.name);
}

function listOps(category) {
  return {
    async get() {
      return getList(category);
    },
    async add(name) {
      try {
        await pool.query('INSERT INTO labels (category, name) VALUES ($1,$2)', [category, name]);
      } catch (e) {
        if (e.code === '23505') throw new Error(`"${name}" already exists`);
        throw e;
      }
      return getList(category);
    },
    async rename(oldName, newName) {
      const dup = await pool.query(
        'SELECT 1 FROM labels WHERE category=$1 AND name=$2',
        [category, newName]
      );
      if (dup.rows.length) throw new Error(`"${newName}" already exists`);
      const { rowCount } = await pool.query(
        'UPDATE labels SET name=$1 WHERE category=$2 AND name=$3',
        [newName, category, oldName]
      );
      if (rowCount === 0) throw new Error('Not found');
      return getList(category);
    },
    async remove(name) {
      const { rowCount } = await pool.query(
        'DELETE FROM labels WHERE category=$1 AND name=$2',
        [category, name]
      );
      return rowCount > 0;
    }
  };
}

module.exports = {
  entities:       listOps('entity'),
  assetTypes:     listOps('asset_type'),
  accessoryTypes: listOps('accessory_type')
};
