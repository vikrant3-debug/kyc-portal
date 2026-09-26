// backend/routes/adminRoutes.js

const express = require('express');
const router = express.Router();
const {
  adminLogin,
  verifyAdminOtp,
  resendAdminOtp,
  getKycRequests,
  viewDocumentFile,
  downloadDocumentFile,
  logAdminAction,
  updateKycStatus,
  getAuditLogs,
  getAdminUsers,
  createAdminUser
} = require('../controllers/adminController');
const { authMiddleware, adminAuthMiddleware, requireRole } = require('../middleware/auth');

// Auth routes (unprotected / pre-auth)
router.post('/login', adminLogin);
router.post('/verify-otp', authMiddleware, verifyAdminOtp);
router.post('/resend-otp', authMiddleware, resendAdminOtp);

// Protected Admin Portal routes
router.get('/kyc-requests', adminAuthMiddleware, getKycRequests);
router.get('/documents/:filename', adminAuthMiddleware, viewDocumentFile);
router.get('/documents/:filename/download', adminAuthMiddleware, downloadDocumentFile);
router.post('/log-action', adminAuthMiddleware, logAdminAction);
router.put('/kyc-requests/:id/status', adminAuthMiddleware, updateKycStatus);
router.get('/activity-logs', adminAuthMiddleware, getAuditLogs);

// Super-admin-only management routes
router.get('/users', adminAuthMiddleware, requireRole('SUPER_ADMIN'), getAdminUsers);
router.post('/users', adminAuthMiddleware, requireRole('SUPER_ADMIN'), createAdminUser);

module.exports = router;

