// backend/routes/kycRoutes.js

const express = require('express');
const router = express.Router();
const { submitKyc } = require('../controllers/kycController');
const { authMiddleware, requireOtpVerified } = require('../middleware/auth');

router.post('/submit-kyc', authMiddleware, requireOtpVerified, submitKyc);

module.exports = router;
