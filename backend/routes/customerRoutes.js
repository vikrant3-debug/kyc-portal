// backend/routes/customerRoutes.js

const express = require('express');
const router = express.Router();
const {
  requestPanVerification,
  getAadhaarPanLinkage,
  requestAadhaarVerification,
  confirmAadhaarVerification,
  confirmAadhaarPanLinkage,
  getVerifiedAadhaarProfile,
  saveCustomerDetails,
  updateCustomerDetails,
  getCustomerDetails
} = require('../controllers/customerController');
const { authMiddleware, requireOtpVerified } = require('../middleware/auth');

const protect = [authMiddleware, requireOtpVerified];

router.post('/verify-pan', protect, requestPanVerification);
router.get('/aadhaar-pan-linkage', protect, getAadhaarPanLinkage);
router.post('/verify-aadhaar', protect, requestAadhaarVerification);
router.post('/verify-aadhaar/confirm', protect, confirmAadhaarVerification);
router.post('/confirm-aadhaar-pan-linkage', protect, confirmAadhaarPanLinkage);
router.get('/aadhaar-profile', protect, getVerifiedAadhaarProfile);

router.post('/customer-details', protect, saveCustomerDetails);
router.put('/customer-details', protect, updateCustomerDetails);
router.get('/customer-details', protect, getCustomerDetails);

module.exports = router;
