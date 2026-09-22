// backend/server.js
// KAIJS Bank KYC Update Portal - Express entry point

const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const customerRoutes = require('./routes/customerRoutes');
const documentRoutes = require('./routes/documentRoutes');
const kycRoutes = require('./routes/kycRoutes');
const activityLogRoutes = require('./routes/activityLogRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',').map((origin) => origin.trim()).filter(Boolean);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(cors({
  origin(origin, callback) {
    // Requests without an Origin are non-browser clients such as local health checks.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed by CORS policy'));
  },
  methods: ['GET', 'POST', 'PUT'],
  allowedHeaders: ['Authorization', 'Content-Type']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// KYC documents are intentionally not exposed as static files. Admin-only
// routes authorize every preview and download request.

app.get('/', (req, res) => {
  res.json({ success: true, message: 'KAIJS Bank KYC Portal API is running' });
});

app.use('/api/admin', adminRoutes);
app.use('/api', authRoutes);
app.use('/api', customerRoutes);
app.use('/api', documentRoutes);
app.use('/api', kycRoutes);
app.use('/api', activityLogRoutes);



// Multer / generic error handler
app.use((err, req, res, next) => {
  if (err) {
    console.error(err);
    return res.status(400).json({ success: false, message: err.message || 'Something went wrong' });
  }
  next();
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`KYC Portal backend running on http://localhost:${PORT}`);
});
