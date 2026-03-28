const pool = require('./pgPool');

const accessoryDb = {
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
      where.push(`(LOWER(entity) LIKE $${n} OR LOWER(username) LIKE $${n} OR LOWER(COALESCE(item_tag,'')) LIKE $${n} OR LOWER(designation) LIKE $${n})`);
    }
    if (type) {
      params.push(type);
      where.push(`item_type = $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`status = $${params.length}`);
    }

    const sql = `SELECT * FROM accessories${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
    const { rows } = await pool.query(sql, params);
    return rows;
  },

  async getById(id) {
    const { rows } = await pool.query('SELECT * FROM accessories WHERE id = $1', [Number(id)]);
    return rows[0] || null;
  },

  async insert(data) {
    const { rows } = await pool.query(
      `INSERT INTO accessories (entity, username, designation, item_type, item_tag, status, remarks, previous_users)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        data.entity,
        data.username,
        data.designation   || '',
        data.item_type,
        data.item_tag      || null,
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
      `UPDATE accessories
       SET entity=$1, username=$2, designation=$3, item_type=$4,
           item_tag=$5, status=$6, remarks=$7, previous_users=$8, updated_at=NOW()
       WHERE id=$9 RETURNING *`,
      [
        m.entity,
        m.username,
        m.designation   || '',
        m.item_type,
        m.item_tag      || null,
        m.status        || 'Stock',
        m.remarks       || null,
        m.previous_users || [],
        Number(id)
      ]
    );
    return rows[0];
  },

  async delete(id) {
    const { rowCount } = await pool.query('DELETE FROM accessories WHERE id = $1', [Number(id)]);
    return rowCount > 0;
  },

  async stats(filter = {}) {
    const params = [];
    let where = '';
    if (filter.entities && filter.entities.length) {
      params.push(filter.entities);
      where = ' WHERE entity = ANY($1)';
    }
    const { rows } = await pool.query(`SELECT * FROM accessories${where}`, params);

    const byType = {}, byStatus = {};
    rows.forEach(r => {
      byType[r.item_type] = (byType[r.item_type] || 0) + 1;
      byStatus[r.status]  = (byStatus[r.status]  || 0) + 1;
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
  }
};

module.exports = accessoryDb;
