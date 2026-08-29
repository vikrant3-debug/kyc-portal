// backend/middleware/upload.js
// Multer config for KYC document uploads (PAN card, Aadhaar front/back).
// Restricts to jpg/jpeg/png and 5 MB max size.

const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const customerId = req.user ? req.user.customerId : 'unknown';
    const timestamp = Date.now();
    const ext = path.extname(file.originalname).toLowerCase();
    // e.g. 12_PAN_1720000000000.jpg
    const docType = file.fieldname; // panCard | aadhaarFront | aadhaarBack
    cb(null, `${customerId}_${docType}_${timestamp}${ext}`);
  }
});

const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];

function fileFilter(req, file, cb) {
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only JPG, JPEG and PNG files are allowed'));
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB
});

module.exports = upload;
