// server.js
// Entry point. Run with: npm start  (or npm run dev for auto-restart)

require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const { verifyConnection } = require('./db/pool');
const { attachUserIfPresent } = require('./middleware/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const complaintsRoutes = require('./routes/complaints.routes');
const referenceRoutes = require('./routes/reference.routes');
const dashboardRoutes = require('./routes/dashboard.routes');

const app = express();

// ---------- CORS ----------
// credentials:true is required for the session cookie to be sent
// with cross-origin fetch() calls. CORS_ORIGIN must be the EXACT
// origin the frontend is served from (see .env.example).
app.use(cors({
  origin: process.env.CORS_ORIGIN,
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve uploaded complaint images statically, e.g. GET /uploads/xyz.jpg
app.use('/uploads', express.static(path.join(__dirname, process.env.UPLOAD_DIR || 'uploads')));

// Reads the session cookie (if any) on every request and attaches
// req.user — individual routes then decide whether req.user is
// required (requireAuth) and which roles are allowed (requireRole).
app.use(attachUserIfPresent);

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintsRoutes);
app.use('/api', referenceRoutes); // /api/categories, /api/statuses, /api/departments, /api/officers
app.use('/api/dashboard', dashboardRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;

async function start() {
  await verifyConnection(); // fails fast if the remote DB isn't reachable
  app.listen(PORT, () => {
    console.log(`[server] RoadGuardian API listening on http://localhost:${PORT}`);
    console.log(`[server] CORS_ORIGIN = ${process.env.CORS_ORIGIN}`);
  });
}

start().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});
