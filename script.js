// public/script.js - Frontend logic: routing, API calls, forms, admin panel
const API_BASE = '/api';
const TOKEN_KEY = 'portal_token';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Application state
const state = {
  token: localStorage.getItem(TOKEN_KEY),
  user: null,
};

// Shortcut for document.querySelector
const $ = (selector) => document.querySelector(selector);

// Pages and their access rules
const routes = {
  landing: {},
  register: { guestOnly: true },
  login: { guestOnly: true },
  dashboard: { protected: true },
  profile: { protected: true },
  admin: { protected: true, adminOnly: true },
};

// ================= HELPERS =================
function showMessage(el, text, type = 'error') {
  el.textContent = text;
  el.className = `message ${type}`;
  el.hidden = false;
}

function clearMessage(el) {
  el.textContent = '';
  el.hidden = true;
}

function setButtonLoading(button, isLoading, loadingText = 'Please wait...') {
  if (!button.dataset.originalText) {
    button.dataset.originalText = button.textContent;
  }
  button.disabled = isLoading;
  button.textContent = isLoading ? loadingText : button.dataset.originalText;
}

function formatDate(dateString) {
  if (!dateString) return '-';
  return new Date(dateString).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// Prevents user-entered text from being interpreted as HTML
function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value ?? '';
  return div.innerHTML;
}

// Wrapper around fetch: adds the JWT, parses JSON and handles errors
async function apiRequest(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  // Token expired or invalid while logged in: log out automatically
  if (response.status === 401 && state.token && !path.startsWith('/auth/login')) {
    handleUnauthorized(data.message);
    throw new Error(data.message || 'Your session has ended. Please log in again.');
  }

  if (!response.ok) {
    const error = new Error(data.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return data;
}

// ================= SESSION MANAGEMENT =================
function setSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem(TOKEN_KEY, token);
  updateUI();
}

function clearSession() {
  state.token = null;
  state.user = null;
  localStorage.removeItem(TOKEN_KEY);
  updateUI();
}

function handleUnauthorized(message) {
  clearSession();
  showMessage($('#loginMessage'), message || 'Your session has ended. Please log in again.', 'error');
  window.location.hash = '#login';
}

// Show or hide navbar items and fill in user details
function updateUI() {
  const loggedIn = Boolean(state.user);
  const isAdmin = loggedIn && state.user.role === 'admin';

  document.body.classList.toggle('is-auth', loggedIn);
  document.body.classList.toggle('is-guest', !loggedIn);
  document.body.classList.toggle('is-admin', isAdmin);

  if (!loggedIn) return;

  const { name, email, role, createdAt } = state.user;

  $('#welcomeName').textContent = name;
  $('#dashRole').textContent = role;
  $('#dashEmail').textContent = email;

  $('#profileName').textContent = name;
  $('#profileEmail').textContent = email;
  $('#profileRole').textContent = role;
  $('#profileJoined').textContent = formatDate(createdAt);
}

// ================= ROUTING (hash-based single-page app) =================
function getCurrentView() {
  const name = window.location.hash.replace('#', '') || 'landing';
  return Object.prototype.hasOwnProperty.call(routes, name) ? name : 'landing';
}

function showView(view) {
  document.querySelectorAll('.view').forEach((section) => {
    section.classList.toggle('active', section.id === `view-${view}`);
  });

  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.view === view);
  });

  $('#mainNav').classList.remove('open'); // close mobile menu
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function handleRoute() {
  const view = getCurrentView();
  const rule = routes[view];

  // Protected page without a logged-in user: send to login
  if (rule.protected && !state.user) {
    showMessage($('#loginMessage'), 'Please log in to access that page.', 'error');
    window.location.hash = '#login';
    showView('login');
    return;
  }

  // Login/register pages are not needed once logged in
  if (rule.guestOnly && state.user) {
    window.location.hash = '#dashboard';
    return;
  }

  // Admin page for a normal user: show access denied (the server also enforces this)
  if (rule.adminOnly && state.user.role !== 'admin') {
    showView('admin');
    showMessage($('#adminMessage'), 'Access denied. Only administrators can view this page.', 'error');
    $('#usersTableBody').innerHTML =
      '<tr><td colspan="5" class="center muted">You do not have permission to view users.</td></tr>';
    return;
  }

  showView(view);

  if (view === 'admin') {
    await loadUsers();
  }
}

// ================= AUTH ACTIONS =================
async function handleRegister(event) {
  event.preventDefault();

  const form = event.target;
  const messageEl = $('#registerMessage');
  const button = $('#registerBtn');
  clearMessage(messageEl);

  const name = $('#regName').value.trim();
  const email = $('#regEmail').value.trim();
  const password = $('#regPassword').value;

  // Client-side checks (the server validates again)
  if (name.length < 2) {
    return showMessage(messageEl, 'Name must be at least 2 characters long.', 'error');
  }
  if (!EMAIL_REGEX.test(email)) {
    return showMessage(messageEl, 'Please enter a valid email address.', 'error');
  }
  if (password.length < 6) {
    return showMessage(messageEl, 'Password must be at least 6 characters long.', 'error');
  }

  setButtonLoading(button, true, 'Creating account...');

  try {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });

    form.reset();
    showMessage($('#loginMessage'), data.message || 'Registration successful! Please log in.', 'success');
    window.location.hash = '#login';
    handleRoute();
  } catch (err) {
    showMessage(messageEl, err.message, 'error');
  } finally {
    setButtonLoading(button, false);
  }
}

async function handleLogin(event) {
  event.preventDefault();

  const form = event.target;
  const messageEl = $('#loginMessage');
  const button = $('#loginBtn');
  clearMessage(messageEl);

  const email = $('#loginEmail').value.trim();
  const password = $('#loginPassword').value;

  if (!email || !password) {
    return showMessage(messageEl, 'Please enter your email and password.', 'error');
  }

  setButtonLoading(button, true, 'Logging in...');

  try {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    setSession(data.token, data.user);
    form.reset();
    window.location.hash = '#dashboard';
    handleRoute();
  } catch (err) {
    showMessage(messageEl, err.message, 'error');
  } finally {
    setButtonLoading(button, false);
  }
}

function handleLogout() {
  clearSession();
  showMessage($('#loginMessage'), 'You have been logged out successfully.', 'success');
  window.location.hash = '#login';
  handleRoute();
}

// ================= ADMIN PANEL =================
async function loadUsers() {
  const tbody = $('#usersTableBody');
  tbody.innerHTML = '<tr><td colspan="5" class="center muted">Loading users...</td></tr>';

  try {
    const data = await apiRequest('/admin/users');
    renderUsers(data.users);
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="5" class="center muted">Could not load users.</td></tr>';
    showMessage($('#adminMessage'), err.message, 'error');
  }
}

function renderUsers(users) {
  const tbody = $('#usersTableBody');

  if (!users.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="center muted">No users found.</td></tr>';
    return;
  }

  tbody.innerHTML = users
    .map((user) => {
      const isSelf = user._id === state.user._id;
      return `
        <tr>
          <td>${escapeHtml(user.name)}${isSelf ? ' <small class="muted">(you)</small>' : ''}</td>
          <td>${escapeHtml(user.email)}</td>
          <td><span class="role-badge role-${escapeHtml(user.role)}">${escapeHtml(user.role)}</span></td>
          <td>${formatDate(user.createdAt)}</td>
          <td>
            <button
              class="btn btn-danger btn-small delete-btn"
              data-id="${escapeHtml(user._id)}"
              data-name="${escapeHtml(user.name)}"
              ${isSelf ? 'disabled' : ''}
            >Delete</button>
          </td>
        </tr>`;
    })
    .join('');
}

async function handleDeleteUser(button) {
  const { id, name } = button.dataset;

  if (!confirm(`Delete user "${name}"? This cannot be undone.`)) return;

  button.disabled = true;

  try {
    const data = await apiRequest(`/admin/users/${id}`, { method: 'DELETE' });
    showMessage($('#adminMessage'), data.message || 'User deleted successfully.', 'success');
    await loadUsers();
  } catch (err) {
    showMessage($('#adminMessage'), err.message, 'error');
    button.disabled = false;
  }
}

// ================= STARTUP =================
// If a token is saved in the browser, check that it is still valid
async function restoreSession() {
  if (!state.token) return;

  try {
    const data = await apiRequest('/auth/me');
    state.user = data.user;
    updateUI();
  } catch {
    clearSession();
  }
}

function init() {
  // Form and button events
  $('#loginForm').addEventListener('submit', handleLogin);
  $('#registerForm').addEventListener('submit', handleRegister);
  $('#logoutBtn').addEventListener('click', handleLogout);
  $('#refreshUsersBtn').addEventListener('click', loadUsers);
  $('#menuToggle').addEventListener('click', () => {
    $('#mainNav').classList.toggle('open');
  });

  // Delete button inside the admin table (event delegation)
  $('#usersTableBody').addEventListener('click', (event) => {
    const button = event.target.closest('.delete-btn');
    if (button) handleDeleteUser(button);
  });

  // Respond to navigation (links and back/forward buttons)
  window.addEventListener('hashchange', handleRoute);

  updateUI();
  restoreSession().then(handleRoute);
}

document.addEventListener('DOMContentLoaded', init);