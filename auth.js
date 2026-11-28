// routes/auth.js - Registration, login and current-user routes
// routes/auth.js - Registration, login and current-user routes
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Validate registration input and return a list of error messages
function validateRegistration({ name, email, password }) {
  const errors = [];

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.push('Name must be at least 2 characters long');
  }
  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    errors.push('Please provide a valid email address');
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.push('Password must be at least 6 characters long');
  }
  return errors;
}

// Create a short-lived JWT containing the user id and role
function generateToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
}

// ---------- POST /api/auth/register ----------
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const errors = validateRegistration({ name, email, password });
    if (errors.length > 0) {
      return res.status(400).json({ success: false, message: errors.join('. ') });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (await User.findByEmail(normalizedEmail)) {
      return res.status(409).json({ success: false, message: 'Email is already registered' });
    }

    // Hash the password with bcrypt before saving
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // SECURITY: the role is ALWAYS 'user'. Any role sent in req.body is ignored.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'user',
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please log in.',
      user: User.toPublic(user),
    });
  } catch (err) {
    next(err);
  }
});

// ---------- POST /api/auth/login ----------
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await User.findByEmail(String(email).trim().toLowerCase());

    // Same message for "no user" and "wrong password"
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(String(password), user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    res.json({
      success: true,
      message: 'Login successful',
      token: generateToken(user),
      user: User.toPublic(user),
    });
  } catch (err) {
    next(err);
  }
});

// ---------- GET /api/auth/me (PROTECTED) ----------
router.get('/me', authenticate, (req, res) => {
  res.json({ success: true, user: req.user });
});

module.exports = router;