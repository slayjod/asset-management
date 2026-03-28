const pool = require('./pgPool');

const db = {
  async all(filter = {}) {
    const { search, type, status, entities } = filter;
    const params = [];
    const where  = [];

    if (entities && entities.length) {
      params.push(entities);
      where.push(`entity = ANY($${params.length})`);
    }
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      const n = params.length;
      where.push(`(LOWER(entity) LIKE $${n} OR LOWER(username) LIKE $${n} OR LOWER(COALESCE(asset_tag,'')) LIKE $${n} OR LOWER(designation) LIKE $${n})`);
    }
    if (type) {
      params.push(type);
      where.push(`asset_type = $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`status = $${params.length}`);
    }

    const sql = `SELECT * FROM assets${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
    const { rows } = await pool.query(sql, params);
    return rows;
  },

  async getById(id) {
    const { rows } = await pool.query('SELECT * FROM assets WHERE id = $1', [Number(id)]);
    return rows[0] || null;
  },

  async insert(data) {
    const { rows } = await pool.query(
      `INSERT INTO assets (entity, emp_code, username, designation, asset_type, asset_tag, status, remarks, previous_users)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        data.entity,
        data.emp_code      || null,
        data.username,
        data.designation   || '',
        data.asset_type,
        data.asset_tag     || null,
        data.status        || 'Stock',
        data.remarks       || null,
        data.previous_users || []
      ]
    );
    return rows[0];
  },

  async update(id, data) {
    const existing = await this.getById(id);
    if (!existing) return null;
    const m = { ...existing, ...data };
    const { rows } = await pool.query(
      `UPDATE assets
       SET entity=$1, emp_code=$2, username=$3, designation=$4, asset_type=$5,
           asset_tag=$6, status=$7, remarks=$8, previous_users=$9, updated_at=NOW()
       WHERE id=$10 RETURNING *`,
      [
        m.entity,
        m.emp_code      || null,
        m.username,
        m.designation   || '',
        m.asset_type,
        m.asset_tag     || null,
        m.status        || 'Stock',
        m.remarks       || null,
        m.previous_users || [],
        Number(id)
      ]
    );
    return rows[0];
  },

  async delete(id) {
    const { rowCount } = await pool.query('DELETE FROM assets WHERE id = $1', [Number(id)]);
    return rowCount > 0;
  },

  async stats(filter = {}) {
    const params = [];
    let where = '';
    if (filter.entities && filter.entities.length) {
      params.push(filter.entities);
      where = ' WHERE entity = ANY($1)';
    }
    const { rows } = await pool.query(`SELECT * FROM assets${where}`, params);

    const byType = {}, byStatus = {};
    rows.forEach(r => {
      byType[r.asset_type] = (byType[r.asset_type] || 0) + 1;
      byStatus[r.status]   = (byStatus[r.status]   || 0) + 1;
    });
    const count = s => rows.filter(r => r.status === s).length;
    return {
      total:    rows.length,
      assigned: count('Assigned'),
      stock:    count('Stock'),
      repair:   count('Need to Repair'),
      scrap:    count('Scrap'),
      byType:   Object.entries(byType).map(([type, count])     => ({ type, count })).sort((a,b) => b.count - a.count),
      byStatus: Object.entries(byStatus).map(([status, count]) => ({ status, count }))
    };
  },

  async uniqueEntities() {
    const { rows } = await pool.query('SELECT DISTINCT entity FROM assets ORDER BY entity');
    return rows.map(r => r.entity);
  }
};

module.exports = db;
