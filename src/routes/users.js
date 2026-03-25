const express = require('express');
const router  = express.Router();
const userDb  = require('../userDb');

// Only admins can manage users
function adminOnly(req, res, next) {
  if (req.session.role !== 'admin')
    return res.status(403).json({ error: 'Admin access required' });
  next();
}

router.get('/', adminOnly, (req, res) => {
  res.json(userDb.all());
});

router.get('/:id', adminOnly, (req, res) => {
  const user = userDb.getById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

router.post('/', adminOnly, (req, res) => {
  const { name, username, password, role, entities } = req.body;
  if (!name || !username || !password)
    return res.status(400).json({ error: 'name, username, password are required' });
  try {
    res.status(201).json(userDb.create(req.body));
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.put('/:id', adminOnly, (req, res) => {
  try {
    const updated = userDb.update(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(updated);
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.delete('/:id', adminOnly, (req, res) => {
  if (Number(req.params.id) === req.session.userId)
    return res.status(400).json({ error: 'Cannot delete yourself' });
  if (!userDb.delete(req.params.id))
    return res.status(404).json({ error: 'User not found' });
  res.json({ success: true });
});

module.exports = router;
