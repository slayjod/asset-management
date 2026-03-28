const express = require('express');
const router  = express.Router();
const db      = require('../db');

router.get('/', async (req, res) => {
  try { res.json(await db.uniqueEntities()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
