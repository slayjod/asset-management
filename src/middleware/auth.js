module.exports = function guard(req, res, next) {
  if (!req.session || !req.session.userId)
    return res.status(401).json({ error: 'Unauthorized' });
  req.user = {
    id:       req.session.userId,
    role:     req.session.role     || 'user',
    entities: req.session.entities || []
  };
  next();
};
