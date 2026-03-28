const express     = require('express');
const router      = express.Router();
const accessoryDb = require('../accessoryDb');

function canAccessEntity(req, entity) {
  if (req.user.role === 'admin') return true;
  return req.user.entities.includes(entity);
}

router.get('/stats', async (req, res) => {
  try {
    const filter = {};
    if (req.user.role !== 'admin' && req.user.entities.length)
      filter.entities = req.user.entities;
    res.json(await accessoryDb.stats(filter));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/', async (req, res) => {
  try {
    const query = { ...req.query };
    if (req.user.role !== 'admin' && req.user.entities.length)
      query.entities = req.user.entities;
    res.json(await accessoryDb.all(query));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const item = await accessoryDb.getById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Accessory not found' });
    if (!canAccessEntity(req, item.entity))
      return res.status(403).json({ error: 'Access denied' });
    res.json(item);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { entity, username, designation, item_type } = req.body;
    if (!entity || !username || !designation || !item_type)
      return res.status(400).json({ error: 'entity, username, designation, item_type are required' });
    if (!canAccessEntity(req, entity))
      return res.status(403).json({ error: 'You can only create accessories for your assigned entities' });
    res.status(201).json(await accessoryDb.insert(req.body));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const existing = await accessoryDb.getById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Accessory not found' });
    if (!canAccessEntity(req, existing.entity))
      return res.status(403).json({ error: 'Access denied' });
    if (req.body.entity && !canAccessEntity(req, req.body.entity))
      return res.status(403).json({ error: 'You cannot assign to that entity' });
    res.json(await accessoryDb.update(req.params.id, req.body));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    if (req.user.role !== 'admin')
      return res.status(403).json({ error: 'Only admins can delete accessories' });
    if (!await accessoryDb.delete(req.params.id))
      return res.status(404).json({ error: 'Accessory not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
