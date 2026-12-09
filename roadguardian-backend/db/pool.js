// db/pool.js
// Single shared MySQL connection pool. Every controller imports THIS
// file rather than opening its own connection. Because every setting
// here comes from process.env, pointing the whole backend at a MySQL
// server on a different computer is just an .env change — nothing in
// the application code needs to know or care where the DB physically is.

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
  // Only negotiate SSL if explicitly turned on — most local/LAN MySQL
  // setups don't have a cert configured and will fail the handshake
  // if you force SSL on unconditionally.
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
});

// Fails fast and loudly on boot if the remote DB is unreachable,
// instead of only surfacing the problem on the first real request.
async function verifyConnection() {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    console.log(`[db] connected to ${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`);
  } catch (err) {
    console.error('[db] could not connect to MySQL. Check DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME in .env');
    console.error('[db] underlying error:', err.message);
    throw err;
  }
}

module.exports = { pool, verifyConnection };
