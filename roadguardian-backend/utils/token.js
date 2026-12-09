// utils/token.js
// Opaque random session tokens — deliberately NOT a JWT. A JWT
// encodes claims the client can decode; this is just a random key
// into the Sessions table, so revoking access is a single DELETE,
// no expiry-window workarounds needed.
const crypto = require('crypto');

function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex'); // 64 hex chars
}

module.exports = { generateSessionToken };
