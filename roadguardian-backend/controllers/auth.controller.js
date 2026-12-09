// controllers/auth.controller.js
const bcrypt = require('bcrypt');
const { pool } = require('../db/pool');
const { generateSessionToken } = require('../utils/token');
const { COOKIE_NAME } = require('../middleware/auth');

const SESSION_TTL_MS = Number(process.env.SESSION_TTL_HOURS || 168) * 60 * 60 * 1000;
const COOKIE_SECURE = process.env.SESSION_COOKIE_SECURE === 'true';

function cookieOptions(maxAgeMs) {
  return {
    httpOnly: true,
    secure: COOKIE_SECURE,
    // 'lax' works for a normal same-site or same-origin-via-proxy
    // setup. If the frontend and backend are on genuinely different
    // origins (different ports count) AND you need the cookie to
    // travel on a top-level navigation, you may need 'none' + secure
    // true (which also requires https). 'lax' + CORS credentials is
    // the right default for fetch() calls from your own frontend JS.
    sameSite: 'lax',
    maxAge: maxAgeMs,
    path: '/',
  };
}

// ---------- POST /api/auth/register ----------
// Citizens only. Officers/Admins are provisioned directly in the DB
// (db/seed.js, or an admin-only endpoint you add later) — there is
// deliberately no public "sign up as an officer" flow.
async function register(req, res) {
  const { name, email, phone, password, address } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    'INSERT INTO Users (Name, Email, Phone, PasswordHash, Address) VALUES (?,?,?,?,?)',
    [name, email, phone || null, passwordHash, address || null]
  );

  return res.status(201).json({ id: result.insertId, name, email, role: 'user' });
}

// ---------- POST /api/auth/login ----------
// One login form for all three roles. We look the email up in
// Users first, then Officer, and let whichever table matches decide
// the role — this matches the single login screen the frontend
// already has, rather than asking the person which account type
// they are.
async function login(req, res) {
  const { userId, password, rememberMe } = req.body;
  const email = (userId || '').trim().toLowerCase();
  if (!email || !password) {
    return res.status(400).json({ error: 'User ID and password are required.' });
  }

  // 1. Try citizens.
  const [userRows] = await pool.query(
    'SELECT UserID AS id, Name AS name, Email AS email, PasswordHash AS hash FROM Users WHERE LOWER(Email) = ? LIMIT 1',
    [email]
  );

  // 2. Try staff (officers + admins) if not a citizen.
  const [officerRows] = userRows.length
    ? [[]]
    : await pool.query(
        'SELECT OfficerID AS id, OfficerName AS name, Email AS email, PasswordHash AS hash, Role AS role FROM Officer WHERE LOWER(Email) = ? LIMIT 1',
        [email]
      );

  const account = userRows[0] || officerRows[0];
  const role = userRows[0] ? 'user' : officerRows[0]?.role;

  if (!account) {
    // Same generic message whether the email doesn't exist or the
    // password is wrong — don't tell an attacker which one failed.
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  const passwordOk = await bcrypt.compare(password, account.hash);
  if (!passwordOk) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  const token = generateSessionToken();
  const ttlMs = rememberMe ? SESSION_TTL_MS * 4 : SESSION_TTL_MS;
  const expiresAt = new Date(Date.now() + ttlMs);

  await pool.query(
    'INSERT INTO Sessions (Token, AccountID, Role, ExpiresAt, UserAgent, IPAddress) VALUES (?,?,?,?,?,?)',
    [token, account.id, role, expiresAt, req.get('user-agent') || null, req.ip]
  );

  res.cookie(COOKIE_NAME, token, cookieOptions(ttlMs));
  return res.json({ id: account.id, name: account.name, email: account.email, role });
}

// ---------- GET /api/auth/me ----------
async function me(req, res) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated.' });

  if (req.user.role === 'user') {
    const [rows] = await pool.query(
      'SELECT UserID AS id, Name AS name, Email AS email, Phone AS phone, Address AS address FROM Users WHERE UserID = ?',
      [req.user.id]
    );
    if (!rows[0]) return res.status(401).json({ error: 'Session no longer valid.' });
    return res.json({ ...rows[0], role: 'user' });
  }

  const [rows] = await pool.query(
    `SELECT o.OfficerID AS id, o.OfficerName AS name, o.Email AS email, o.Phone AS phone,
            o.Role AS role, o.Rating AS rating, d.DepartmentID AS departmentId, d.DepartmentName AS departmentName
     FROM Officer o LEFT JOIN Department d ON d.DepartmentID = o.DepartmentID
     WHERE o.OfficerID = ?`,
    [req.user.id]
  );
  if (!rows[0]) return res.status(401).json({ error: 'Session no longer valid.' });
  return res.json(rows[0]);
}

// ---------- POST /api/auth/logout ----------
async function logout(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    await pool.query('DELETE FROM Sessions WHERE Token = ?', [token]);
  }
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
}

module.exports = { register, login, me, logout };
