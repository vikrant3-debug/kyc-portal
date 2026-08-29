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

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static access to uploaded documents
app.use('/uploads', express.static('uploads'));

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
