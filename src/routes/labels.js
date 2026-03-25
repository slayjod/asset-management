const express  = require('express');
const router   = express.Router();
const labelsDb = require('../labelsDb');

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

function makeRoutes(section) {
  return {
    getAll: (req, res) => res.json(labelsDb[section].get()),
    add:    (req, res) => {
      try   { res.json(labelsDb[section].add((req.body.name || '').trim())); }
      catch (e) { res.status(409).json({ error: e.message }); }
    },
    rename: (req, res) => {
      try   { res.json(labelsDb[section].rename(decodeURIComponent(req.params.name), (req.body.name || '').trim())); }
      catch (e) { res.status(409).json({ error: e.message }); }
    },
    remove: (req, res) => {
      if (!labelsDb[section].remove(decodeURIComponent(req.params.name)))
        return res.status(404).json({ error: 'Not found' });
      res.json({ success: true });
    }
  };
}

['entities', 'assetTypes', 'accessoryTypes'].forEach(section => {
  const path = '/' + section.replace(/([A-Z])/g, '-$1').toLowerCase();
  const r    = makeRoutes(section);
  router.get   (path,       r.getAll);
  router.post  (path,       adminOnly, r.add);
  router.put   (path + '/:name', adminOnly, r.rename);
  router.delete(path + '/:name', adminOnly, r.remove);
});

module.exports = router;
