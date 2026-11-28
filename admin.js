// routes/admin.js - Admin-only routes (role-based access demo)
// routes/admin.js - Admin-only routes (role-based access demo)
const express = require('express');
const User = require('../models/User');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Every route here requires a valid token AND the admin role
router.use(authenticate, authorize('admin'));

// ---------- GET /api/admin/users ----------
router.get('/users', async (req, res, next) => {
  try {
    const users = await User.findAll();
    res.json({ success: true, count: users.length, users });
  } catch (err) {
    next(err);
  }
});

// ---------- DELETE /api/admin/users/:id ----------
router.delete('/users/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    // Prevent an admin from deleting their own account
    if (req.user._id === id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }

    const deleted = await User.deleteById(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;