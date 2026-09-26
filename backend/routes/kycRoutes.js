// backend/routes/kycRoutes.js

const express = require('express');
const router = express.Router();
const { submitKyc, getKycStatus } = require('../controllers/kycController');
const { authMiddleware, requireOtpVerified } = require('../middleware/auth');

router.get('/kyc-status', authMiddleware, requireOtpVerified, getKycStatus);
router.post('/submit-kyc', authMiddleware, requireOtpVerified, submitKyc);

module.exports = router;
