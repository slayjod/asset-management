const express = require('express');
const router  = express.Router();
const db      = require('../db');

function canAccessEntity(req, entity) {
  if (req.user.role === 'admin') return true;
  return req.user.entities.includes(entity);
}

router.post('/bulk', (req, res) => {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: 'Admin only' });
  const { records } = req.body;
  if (!Array.isArray(records) || !records.length)
    return res.status(400).json({ error: 'No records provided' });

  const inserted = [], errors = [];
  records.forEach((r, i) => {
    const entity      = r.entity      || r.Entity      || r['Entity/Department'] || '';
    const username    = r.username    || r.Username    || '';
    const designation = r.designation || r.Designation || '';
    const asset_type  = r.asset_type  || r['Asset Type'] || r.AssetType || '';
    if (!entity || !username || !designation || !asset_type) {
      errors.push({ row: i + 2, error: 'Missing required fields (Entity, Username, Designation, Asset Type)' });
      return;
    }
    const raw_prev = r.previous_users || r['Previous Users'] || r.PreviousUsers || '';
    inserted.push(db.insert({
      entity, username, designation, asset_type,
      asset_tag:      r.asset_tag  || r['Asset Tag']  || null,
      status:         r.status     || r.Status        || 'Stock',
      remarks:        r.remarks    || r.Remarks        || null,
      previous_users: raw_prev ? String(raw_prev).split(',').map(s => s.trim()).filter(Boolean) : []
    }));
  });
  res.json({ inserted: inserted.length, errors });
});

router.get('/stats', (req, res) => {
  const filter = {};
  if (req.user.role !== 'admin' && req.user.entities.length)
    filter.entities = req.user.entities;
  res.json(db.stats(filter));
});

router.get('/', (req, res) => {
  const query = { ...req.query };
  if (req.user.role !== 'admin' && req.user.entities.length)
    query.entities = req.user.entities;
  res.json(db.all(query));
});

router.get('/:id', (req, res) => {
  const asset = db.getById(req.params.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found' });
  if (!canAccessEntity(req, asset.entity))
    return res.status(403).json({ error: 'Access denied' });
  res.json(asset);
});

router.post('/', (req, res) => {
  const { entity, username, designation, asset_type } = req.body;
  if (!entity || !username || !designation || !asset_type)
    return res.status(400).json({ error: 'entity, username, designation, asset_type are required' });
  if (!canAccessEntity(req, entity))
    return res.status(403).json({ error: 'You can only create assets for your assigned entities' });
  res.status(201).json(db.insert(req.body));
});

router.put('/:id', (req, res) => {
  const existing = db.getById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Asset not found' });
  if (!canAccessEntity(req, existing.entity))
    return res.status(403).json({ error: 'Access denied' });
  if (req.body.entity && !canAccessEntity(req, req.body.entity))
    return res.status(403).json({ error: 'You cannot assign to that entity' });
  res.json(db.update(req.params.id, req.body));
});

router.delete('/:id', (req, res) => {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: 'Only admins can delete assets' });
  if (!db.delete(req.params.id))
    return res.status(404).json({ error: 'Asset not found' });
  res.json({ success: true });
});

module.exports = router;
