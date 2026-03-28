const express = require('express');
const router  = express.Router();
const userDb  = require('../userDb');

function adminOnly(req, res, next) {
  if (req.session.role !== 'admin')
    return res.status(403).json({ error: 'Admin access required' });
  next();
}

router.get('/', adminOnly, async (req, res) => {
  try { res.json(await userDb.all()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', adminOnly, async (req, res) => {
  try {
    const user = await userDb.getById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', adminOnly, async (req, res) => {
  const { name, username, password } = req.body;
  if (!name || !username || !password)
    return res.status(400).json({ error: 'name, username, password are required' });
  try {
    res.status(201).json(await userDb.create(req.body));
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    const updated = await userDb.update(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(updated);
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.delete('/:id', adminOnly, async (req, res) => {
  try {
    if (Number(req.params.id) === req.session.userId)
      return res.status(400).json({ error: 'Cannot delete yourself' });
    if (!await userDb.delete(req.params.id))
      return res.status(404).json({ error: 'User not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
