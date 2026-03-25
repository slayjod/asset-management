const express = require('express');
const router  = express.Router();
const userDb  = require('../userDb');

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Username and password required' });

  const user = userDb.getByUsername(username);
  if (!user || !user.active || !userDb.verify(password, user.password))
    return res.status(401).json({ error: 'Invalid credentials' });

  req.session.userId   = user.id;
  req.session.role     = user.role;
  req.session.entities = user.entities || [];

  res.json({ id: user.id, name: user.name, username: user.username, role: user.role, entities: user.entities });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

router.get('/me', (req, res) => {
  if (!req.session || !req.session.userId)
    return res.status(401).json({ error: 'Not logged in' });
  const user = userDb.getById(req.session.userId);
  if (!user || !user.active) return res.status(401).json({ error: 'User not found' });
  res.json({ id: user.id, name: user.name, username: user.username, role: user.role, entities: user.entities });
});

module.exports = router;
