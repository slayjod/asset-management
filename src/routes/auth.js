const express = require('express');
const router  = express.Router();
const userDb  = require('../userDb');

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });

    const user = await userDb.getByUsername(username);
    if (!user || !user.active || !userDb.verify(password, user.password))
      return res.status(401).json({ error: 'Invalid credentials' });

    req.session.userId   = user.id;
    req.session.role     = user.role;
    req.session.entities = user.entities || [];

    res.json({ id: user.id, name: user.name, username: user.username, role: user.role, entities: user.entities });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

router.get('/me', async (req, res) => {
  try {
    if (!req.session || !req.session.userId)
      return res.status(401).json({ error: 'Not logged in' });
    const user = await userDb.getById(req.session.userId);
    if (!user || !user.active) return res.status(401).json({ error: 'User not found' });
    res.json({ id: user.id, name: user.name, username: user.username, role: user.role, entities: user.entities });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
