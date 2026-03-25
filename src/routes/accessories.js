const express     = require('express');
const router      = express.Router();
const accessoryDb = require('../accessoryDb');

function canAccessEntity(req, entity) {
  if (req.user.role === 'admin') return true;
  return req.user.entities.includes(entity);
}

router.get('/stats', (req, res) => {
  const filter = {};
  if (req.user.role !== 'admin' && req.user.entities.length)
    filter.entities = req.user.entities;
  res.json(accessoryDb.stats(filter));
});

router.get('/', (req, res) => {
  const query = { ...req.query };
  if (req.user.role !== 'admin' && req.user.entities.length)
    query.entities = req.user.entities;
  res.json(accessoryDb.all(query));
});

router.get('/:id', (req, res) => {
  const item = accessoryDb.getById(req.params.id);
  if (!item) return res.status(404).json({ error: 'Accessory not found' });
  if (!canAccessEntity(req, item.entity))
    return res.status(403).json({ error: 'Access denied' });
  res.json(item);
});

router.post('/', (req, res) => {
  const { entity, username, designation, item_type } = req.body;
  if (!entity || !username || !designation || !item_type)
    return res.status(400).json({ error: 'entity, username, designation, item_type are required' });
  if (!canAccessEntity(req, entity))
    return res.status(403).json({ error: 'You can only create accessories for your assigned entities' });
  res.status(201).json(accessoryDb.insert(req.body));
});

router.put('/:id', (req, res) => {
  const existing = accessoryDb.getById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Accessory not found' });
  if (!canAccessEntity(req, existing.entity))
    return res.status(403).json({ error: 'Access denied' });
  if (req.body.entity && !canAccessEntity(req, req.body.entity))
    return res.status(403).json({ error: 'You cannot assign to that entity' });
  res.json(accessoryDb.update(req.params.id, req.body));
});

router.delete('/:id', (req, res) => {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: 'Only admins can delete accessories' });
  if (!accessoryDb.delete(req.params.id))
    return res.status(404).json({ error: 'Accessory not found' });
  res.json({ success: true });
});

module.exports = router;
