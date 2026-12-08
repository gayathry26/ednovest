const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const apiRoutes = require('./routes');
const db = require('./config/database');
const { HttpError } = require('./utils/httpError');

const app = express();

const allowedOrigins = String(process.env.CORS_ORIGIN || 'http://localhost:5000,http://localhost:5173,http://localhost:3000')
  .split(',')
  .map((s) => s.trim());

app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, true);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Health Check verifying live XAMPP MySQL schoolerp connection
app.get('/api/health', async (req, res, next) => {
  try {
    const info = await db.testConnection();
    res.json({
      success: true,
      service: 'edvonest-backend',
      stack: 'Node.js + Express.js + mysql2 (Native SQL)',
      database: info.db,
      server_time: info.server_time,
    });
  } catch (err) {
    next(err);
  }
});

// Mount all REST API routes
app.use('/api', apiRoutes);

// 404 Handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: `Endpoint not found: ${req.method} ${req.originalUrl}` });
});

// Serve React frontend (single-port mode: frontend + backend API on one port)
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  app.use((req, res) => {
    res.status(404).json({ success: false, error: 'Frontend not built. Run: npm run build' });
  });
}

// Centralized Error Handler (including MySQL error code handling)
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, error: err.message, details: err.details || undefined });
  }
  if (err && err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, error: 'Duplicate record violates a unique constraint', sqlMessage: err.sqlMessage });
  }
  if (err && (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2')) {
    return res.status(400).json({ success: false, error: 'Foreign key constraint violation: invalid or referenced ID', sqlMessage: err.sqlMessage });
  }
  console.error('[API Error]', err);
  res.status(500).json({ success: false, error: err?.message || 'Internal Server Error' });
});

module.exports = app;
