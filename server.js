const express = require('express');
const session = require('express-session');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(session({
  secret: 'assethub-secret-key-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 8 * 60 * 60 * 1000 }   // 8 hours
}));

app.use(express.static(path.join(__dirname, 'public')));

// Public auth routes
app.use('/api/auth', require('./src/routes/auth'));

// Protected routes
const guard = require('./src/middleware/auth');
app.use('/api/assets',       guard, require('./src/routes/assets'));
app.use('/api/accessories',  guard, require('./src/routes/accessories'));
app.use('/api/users',        guard, require('./src/routes/users'));
app.use('/api/entities',     guard, require('./src/routes/entities'));
app.use('/api/labels',       guard, require('./src/routes/labels'));

// SPA fallback
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
  const file = req.path === '/login' ? 'login.html' : 'index.html';
  res.sendFile(path.join(__dirname, 'public', file));
});

app.listen(PORT, () => {
  console.log(`\n  ✦ AssetHub running → http://localhost:${PORT}`);
  console.log(`  Default login: admin / admin123\n`);
});
