// backend/routes/documentRoutes.js

const express = require('express');
const router = express.Router();
const { uploadDocuments } = require('../controllers/documentController');
const { authMiddleware, requireOtpVerified } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.post(
  '/upload-documents',
  authMiddleware,
  requireOtpVerified,
  upload.fields([
    { name: 'panCard', maxCount: 1 },
    { name: 'aadhaarFront', maxCount: 1 },
    { name: 'aadhaarBack', maxCount: 1 },
    { name: 'customerPhoto', maxCount: 1 }
  ]),
  uploadDocuments
);

module.exports = router;
