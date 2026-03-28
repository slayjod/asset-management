const express = require('express');
const router  = express.Router();
const path    = require('path');
const XLSX    = require('xlsx');
const db      = require('../db');

const TEMPLATE = path.join(__dirname, '../../Asset Handove Form.xlsx');

function canAccessEntity(req, entity) {
  if (req.user.role === 'admin') return true;
  return req.user.entities.includes(entity);
}

router.post('/bulk', async (req, res) => {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: 'Admin only' });
  const { records } = req.body;
  if (!Array.isArray(records) || !records.length)
    return res.status(400).json({ error: 'No records provided' });

  const inserted = [], errors = [];
  for (const [i, r] of records.entries()) {
    const entity      = r.entity      || r.Entity      || r['Entity/Department'] || '';
    const username    = r.username    || r.Username    || '';
    const designation = r.designation || r.Designation || '';
    const asset_type  = r.asset_type  || r['Asset Type'] || r.AssetType || '';
    if (!entity || !username || !designation || !asset_type) {
      errors.push({ row: i + 2, error: 'Missing required fields' });
      continue;
    }
    const emp_code = r.emp_code || r['Emp. Code'] || r.EmpCode || null;
    const raw_prev = r.previous_users || r['Previous Users'] || r.PreviousUsers || '';
    try {
      const record = await db.insert({
        entity, emp_code, username, designation, asset_type,
        asset_tag:      r.asset_tag || r['Asset Tag'] || null,
        status:         r.status    || r.Status       || 'Stock',
        remarks:        r.remarks   || r.Remarks      || null,
        previous_users: raw_prev ? String(raw_prev).split(',').map(s => s.trim()).filter(Boolean) : []
      });
      inserted.push(record);
    } catch (err) {
      errors.push({ row: i + 2, error: err.message });
    }
  }
  res.json({ inserted: inserted.length, errors });
});

router.get('/stats', async (req, res) => {
  try {
    const filter = {};
    if (req.user.role !== 'admin' && req.user.entities.length)
      filter.entities = req.user.entities;
    res.json(await db.stats(filter));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/', async (req, res) => {
  try {
    const query = { ...req.query };
    if (req.user.role !== 'admin' && req.user.entities.length)
      query.entities = req.user.entities;
    res.json(await db.all(query));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const asset = await db.getById(req.params.id);
    if (!asset) return res.status(404).json({ error: 'Asset not found' });
    if (!canAccessEntity(req, asset.entity))
      return res.status(403).json({ error: 'Access denied' });
    res.json(asset);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { entity, username, designation, asset_type } = req.body;
    if (!entity || !username || !designation || !asset_type)
      return res.status(400).json({ error: 'entity, username, designation, asset_type are required' });
    if (!canAccessEntity(req, entity))
      return res.status(403).json({ error: 'You can only create assets for your assigned entities' });
    res.status(201).json(await db.insert(req.body));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const existing = await db.getById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Asset not found' });
    if (!canAccessEntity(req, existing.entity))
      return res.status(403).json({ error: 'Access denied' });
    if (req.body.entity && !canAccessEntity(req, req.body.entity))
      return res.status(403).json({ error: 'You cannot assign to that entity' });
    res.json(await db.update(req.params.id, req.body));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id/handover', async (req, res) => {
  try {
    const asset = await db.getById(req.params.id);
    if (!asset) return res.status(404).json({ error: 'Asset not found' });
    if (!canAccessEntity(req, asset.entity))
      return res.status(403).json({ error: 'Access denied' });

    const wb = XLSX.readFile(TEMPLATE);
    // Use Sheet1 (blank template) as base
    const templateSheet = wb.Sheets['Sheet1'];
    if (!templateSheet) return res.status(500).json({ error: 'Template sheet not found' });

    // Clone sheet to avoid mutating template
    const ws = JSON.parse(JSON.stringify(templateSheet));

    const set = (cell, value) => {
      if (!ws[cell]) ws[cell] = {};
      ws[cell].v = value;
      ws[cell].t = typeof value === 'number' ? 'n' : 's';
      delete ws[cell].f; // remove any formula
    };

    const today = new Date();
    const dateStr = `${today.getDate().toString().padStart(2,'0')}/${(today.getMonth()+1).toString().padStart(2,'0')}/${today.getFullYear()}`;

    // Fill employee details
    set('E4', asset.username || '');
    set('K4', asset.designation || '');
    set('E5', asset.emp_code || '');
    set('K5', asset.entity || '');
    set('E6', asset.entity || '');
    set('K6', dateStr);

    // Fill asset row
    set('B10', asset.asset_type || '');
    set('F10', asset.asset_tag  || '');
    set('I10', 1);
    set('J10', asset.asset_tag  || '');
    set('L10', asset.remarks    || '');

    // Clear rows 11, 12 asset data from template
    ['B11','F11','I11','J11','L11','B12','F12','I12','J12','L12'].forEach(c => {
      if (ws[c]) { ws[c].v = ''; ws[c].t = 's'; }
    });

    const newWb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(newWb, ws, 'Handover Form');

    const buf = XLSX.write(newWb, { type: 'buffer', bookType: 'xlsx' });
    const filename = `Handover_${(asset.username || 'asset').replace(/\s+/g,'_')}_${asset.asset_tag || asset.id}.xlsx`;

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    if (req.user.role !== 'admin')
      return res.status(403).json({ error: 'Only admins can delete assets' });
    if (!await db.delete(req.params.id))
      return res.status(404).json({ error: 'Asset not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
