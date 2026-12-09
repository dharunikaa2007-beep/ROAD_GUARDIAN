// middleware/auth.js
// Session-table auth. No JWT anywhere in this file: the cookie holds
// nothing but an opaque token, and every request looks that token up
// against the Sessions table to find out who's asking and what
// they're allowed to do.

const { pool } = require('../db/pool');

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'rg_session';

/**
 * Attaches req.user = { id, role } if the request carries a valid,
 * unexpired session cookie. Does NOT reject the request if there's
 * no session — use requireAuth for that. Useful for routes that
 * behave differently when logged in but don't require it.
 */
async function attachUserIfPresent(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return next();

    const [rows] = await pool.query(
      'SELECT AccountID, Role, ExpiresAt FROM Sessions WHERE Token = ? LIMIT 1',
      [token]
    );
    const session = rows[0];
    if (!session) return next();

    if (new Date(session.ExpiresAt).getTime() < Date.now()) {
      // Expired — clean it up so Sessions doesn't accumulate dead rows.
      await pool.query('DELETE FROM Sessions WHERE Token = ?', [token]);
      return next();
    }

    req.user = { id: session.AccountID, role: session.Role };
    next();
  } catch (err) {
    next(err);
  }
}

/** 401s any request without a valid session. */
function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated. Please log in.' });
  }
  next();
}

/**
 * 403s any authenticated request whose role isn't in the allowed
 * list. Always use requireAuth before this (or call requireAuth's
 * check is implied — this also 401s if req.user is missing).
 *
 * Usage: requireRole('admin')  or  requireRole('officer', 'admin')
 */
function requireRole(...allowedRoles) {
  return function (req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated. Please log in.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do that.' });
    }
    next();
  };
}

module.exports = { attachUserIfPresent, requireAuth, requireRole, COOKIE_NAME };
