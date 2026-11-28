// models/User.js - Mongoose schema for users
// models/User.js - Simple JSON-file "database" for users (demo only)
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'users.json');

// Read all users from the JSON file (returns [] if the file does not exist yet)
async function readUsers() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    return raw.trim() ? JSON.parse(raw) : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

// Save all users back to the JSON file
async function writeUsers(users) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(users, null, 2));
}

// Remove the password hash before sending a user anywhere
function toPublic(user) {
  if (!user) return null;
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

async function findByEmail(email) {
  const users = await readUsers();
  return users.find((u) => u.email === email) || null;
}

async function findById(id) {
  const users = await readUsers();
  return users.find((u) => u._id === id) || null;
}

async function create({ name, email, passwordHash, role = 'user' }) {
  const users = await readUsers();
  const now = new Date().toISOString();

  const user = {
    _id: crypto.randomUUID(),
    name,
    email,
    passwordHash,
    role,
    createdAt: now,
    updatedAt: now,
  };

  users.push(user);
  await writeUsers(users);
  return user;
}

async function findAll() {
  const users = await readUsers();
  return users
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(toPublic);
}

async function deleteById(id) {
  const users = await readUsers();
  const index = users.findIndex((u) => u._id === id);
  if (index === -1) return false;

  users.splice(index, 1);
  await writeUsers(users);
  return true;
}

module.exports = { findByEmail, findById, create, findAll, deleteById, toPublic };