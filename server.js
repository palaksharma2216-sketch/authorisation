// server.js - Main entry point of the application
// server.js - Main entry point (runs without MongoDB)
require('dotenv').config();

const path = require('path');
const express = require('express');

const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');

// Do not crash if JWT_SECRET is missing: use a demo secret and warn
if (!process.env.JWT_SECRET) {
  console.warn('⚠️  JWT_SECRET not set in .env. Using a demo secret (fine for local lab testing only).');
  process.env.JWT_SECRET = 'demo-only-secret-change-me';
}

const app = express();
const PORT = process.env.PORT || 5000;

// ---------- Global middleware ----------
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Routes ----------
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running (JSON file storage)' });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

// ---------- Central error handler ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Error:', err.message);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON in request body' });
  }

  const status = err.status || 500;
  const message = status >= 500 ? 'Something went wrong on the server' : err.message;
  res.status(status).json({ success: false, message });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log('📁 Users are stored in data/users.json');
});