/**
 * Migration script: JSON files → PostgreSQL
 * Run once: node scripts/migrate.js
 */
require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const pool = require('../src/pgPool');

const DATA = path.join(__dirname, '../data');

async function migrate() {
  const client = await pool.connect();
  try {
    // ── Assets ─────────────────────────────────────────────
    const assetsFile = path.join(DATA, 'assets.json');
    if (fs.existsSync(assetsFile)) {
      const { records } = JSON.parse(fs.readFileSync(assetsFile, 'utf8'));
      let count = 0;
      for (const r of records) {
        await client.query(
          `INSERT INTO assets (id, entity, emp_code, username, designation, asset_type, asset_tag, status, remarks, previous_users, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (id) DO NOTHING`,
          [
            r.id, r.entity, r.emp_code || null, r.username, r.designation || '',
            r.asset_type, r.asset_tag || null, r.status || 'Stock', r.remarks || null,
            r.previous_users || [],
            r.created_at || new Date(), r.updated_at || new Date()
          ]
        );
        count++;
      }
      // Reset sequence to max id
      await client.query(`SELECT setval('assets_id_seq', COALESCE((SELECT MAX(id) FROM assets), 1))`);
      console.log(`  ✓ Assets:      ${count} records`);
    }

    // ── Accessories ─────────────────────────────────────────
    const accFile = path.join(DATA, 'accessories.json');
    if (fs.existsSync(accFile)) {
      const { records } = JSON.parse(fs.readFileSync(accFile, 'utf8'));
      let count = 0;
      for (const r of records) {
        await client.query(
          `INSERT INTO accessories (id, entity, username, designation, item_type, item_tag, status, remarks, previous_users, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO NOTHING`,
          [
            r.id, r.entity, r.username, r.designation || '',
            r.item_type, r.item_tag || null, r.status || 'Stock', r.remarks || null,
            r.previous_users || [],
            r.created_at || new Date(), r.updated_at || new Date()
          ]
        );
        count++;
      }
      await client.query(`SELECT setval('accessories_id_seq', COALESCE((SELECT MAX(id) FROM accessories), 1))`);
      console.log(`  ✓ Accessories: ${count} records`);
    }

    // ── Users ───────────────────────────────────────────────
    const usersFile = path.join(DATA, 'users.json');
    if (fs.existsSync(usersFile)) {
      const { records } = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
      let count = 0;
      for (const r of records) {
        await client.query(
          `INSERT INTO users (id, name, username, password, role, entities, active, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (username) DO NOTHING`,
          [
            r.id, r.name, r.username, r.password,
            r.role || 'user', r.entities || [], r.active !== false,
            r.created_at || new Date(), r.updated_at || new Date()
          ]
        );
        count++;
      }
      await client.query(`SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 1))`);
      console.log(`  ✓ Users:       ${count} records`);
    }

    // ── Labels ──────────────────────────────────────────────
    const labelsFile = path.join(DATA, 'labels.json');
    if (fs.existsSync(labelsFile)) {
      const labels = JSON.parse(fs.readFileSync(labelsFile, 'utf8'));
      let count = 0;
      const map = { entities: 'entity', assetTypes: 'asset_type', accessoryTypes: 'accessory_type' };
      for (const [key, category] of Object.entries(map)) {
        for (const name of (labels[key] || [])) {
          await client.query(
            'INSERT INTO labels (category, name) VALUES ($1,$2) ON CONFLICT DO NOTHING',
            [category, name]
          );
          count++;
        }
      }
      console.log(`  ✓ Labels:      ${count} entries`);
    }

    console.log('\n  Migration complete!\n');
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => {
  console.error('\n  ✗ Migration failed:', err.message);
  process.exit(1);
});
