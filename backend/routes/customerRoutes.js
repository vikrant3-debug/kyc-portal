// backend/routes/customerRoutes.js

const express = require('express');
const router = express.Router();
const {
  requestPanVerification,
  confirmPanVerification,
  requestAadhaarVerification,
  confirmAadhaarVerification,
  saveCustomerDetails,
  updateCustomerDetails,
  getCustomerDetails
} = require('../controllers/customerController');
const { authMiddleware, requireOtpVerified } = require('../middleware/auth');

const protect = [authMiddleware, requireOtpVerified];

router.post('/verify-pan', protect, requestPanVerification);
router.post('/verify-pan/confirm', protect, confirmPanVerification);
router.post('/verify-aadhaar', protect, requestAadhaarVerification);
router.post('/verify-aadhaar/confirm', protect, confirmAadhaarVerification);

router.post('/customer-details', protect, saveCustomerDetails);
router.put('/customer-details', protect, updateCustomerDetails);
router.get('/customer-details', protect, getCustomerDetails);

module.exports = router;

