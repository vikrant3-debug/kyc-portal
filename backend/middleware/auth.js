// backend/middleware/auth.js
// Verifies JWT sent in the Authorization header: "Bearer <token>"

const jwt = require('jsonwebtoken');
require('dotenv').config();

function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access token missing' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { customerId, customerNumber, otpVerified }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

// Extra guard for routes that must only be accessible after OTP verification
function requireOtpVerified(req, res, next) {
  if (!req.user || !req.user.otpVerified) {
    return res.status(403).json({ success: false, message: 'OTP verification required' });
  }
  next();
}

// Guard for admin-only routes
function adminAuthMiddleware(req, res, next) {
  let token = req.query.token;
  if (!token) {
    const authHeader = req.headers['authorization'];
    token = authHeader && authHeader.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Admin access token missing' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.role !== 'ADMIN' || !decoded.otpVerified) {
      return res.status(403).json({ success: false, message: 'Admin authorization required' });
    }
    req.admin = decoded; // { adminId, username, role: 'ADMIN', adminRole: 'SUPER_ADMIN'|'KYC_ADMIN', otpVerified: true }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired admin token' });
  }
}

// Role guard layered on top of adminAuthMiddleware, e.g. requireRole('SUPER_ADMIN').
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Admin authentication required' });
    }
    if (!roles.includes(req.admin.adminRole)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to perform this action' });
    }
    next();
  };
}

module.exports = { authMiddleware, requireOtpVerified, adminAuthMiddleware, requireRole };

