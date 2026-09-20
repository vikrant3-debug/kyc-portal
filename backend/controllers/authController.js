// backend/controllers/authController.js
// Handles STEP 1 (login) and STEP 2 (OTP verification) of the KYC flow.

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { generateOtp, getOtpExpiry, sendOtp } = require('../utils/otp');
const { logActivity } = require('../utils/activityLogger');
require('dotenv').config();

// POST /login
// Body: { customerNumber, mobileNumber, captchaToken, captchaInput, termsAccepted }
async function login(req, res) {
  const { customerNumber, mobileNumber, captchaInput, captchaToken, termsAccepted } = req.body;
  const ip = req.ip;

  if (!customerNumber || !mobileNumber || !captchaInput || !captchaToken) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  if (!termsAccepted) {
    return res.status(400).json({ success: false, message: 'You must accept the Terms and Conditions to proceed' });
  }

  // Captcha check
  try {
    const decodedCaptcha = jwt.verify(captchaToken, process.env.JWT_SECRET);
    if (decodedCaptcha.answer.toLowerCase() !== String(captchaInput).toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Incorrect captcha' });
    }
  } catch (e) {
    return res.status(400).json({ success: false, message: 'Captcha expired, please try again' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE customer_number = ? AND registered_mobile = ? AND is_active = TRUE',
      [customerNumber, mobileNumber]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid customer number or registered mobile number' });
    }

    const user = rows[0];

    // Check latest KYC request status for this user
    const [kycRows] = await pool.query(
      'SELECT request_id, status FROM kyc_requests WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1',
      [user.id]
    );

    if (kycRows.length > 0) {
      const latestKyc = kycRows[0];
      if (latestKyc.status === 'SUBMITTED' || latestKyc.status === 'IN_REVIEW') {
        return res.status(403).json({
          success: false,
          message: `You already have an active KYC request (${latestKyc.request_id}) currently under verification. Please wait for the bank to process your request.`
        });
      }
      if (latestKyc.status === 'APPROVED') {
        return res.status(403).json({
          success: false,
          message: `Your KYC verification is already completed and approved (Request ID: ${latestKyc.request_id}). No further action is required.`
        });
      }
    }

    // Generate + store login OTP
    const otpCode = generateOtp();
    const expiresAt = getOtpExpiry();

    await pool.query(
      `INSERT INTO otp (user_id, purpose, otp_code, expires_at) VALUES (?, 'LOGIN', ?, ?)`,
      [user.id, otpCode, expiresAt]
    );

    await sendOtp(user.registered_mobile, otpCode, 'LOGIN');
    await logActivity({ customerId: user.id, action: 'LOGIN', description: 'Customer login credentials verified, OTP sent', ipAddress: ip });

    // A short-lived pre-auth token identifies the user during OTP step only
    const preAuthToken = jwt.sign(
      { customerId: user.id, customerNumber: user.customer_number, otpVerified: false },
      process.env.JWT_SECRET,
      { expiresIn: '10m' }
    );

    return res.json({
      success: true,
      message: 'OTP sent to your registered mobile number',
      preAuthToken,
      maskedMobile: user.registered_mobile.replace(/(\d{2})\d{6}(\d{2})/, '$1XXXXXX$2'),
      ...(process.env.OTP_DEBUG_MODE === 'true' ? { debugOtp: otpCode } : {})
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error during login' });
  }
}


// POST /verify-login-otp
// Body: { otp }  Header: Authorization: Bearer <preAuthToken>
async function verifyLoginOtp(req, res) {
  const { otp } = req.body;
  const { customerId } = req.user;
  const ip = req.ip;

  if (!otp) {
    return res.status(400).json({ success: false, message: 'OTP is required' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT * FROM otp WHERE user_id = ? AND purpose = 'LOGIN' AND is_used = FALSE
       ORDER BY id DESC LIMIT 1`,
      [customerId]
    );

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No OTP found, please login again' });
    }

    const otpRecord = rows[0];

    if (new Date(otpRecord.expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired, please resend' });
    }

    if (otpRecord.otp_code !== String(otp)) {
      return res.status(400).json({ success: false, message: 'Incorrect OTP' });
    }

    await pool.query('UPDATE otp SET is_used = TRUE WHERE id = ?', [otpRecord.id]);

    const [userRows] = await pool.query('SELECT * FROM users WHERE id = ?', [customerId]);
    const user = userRows[0];

    const fullAccessToken = jwt.sign(
      { customerId: user.id, customerNumber: user.customer_number, otpVerified: true },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
    );

    await logActivity({ customerId: user.id, action: 'OTP_VERIFIED', description: 'Login OTP verified', ipAddress: ip });

    return res.json({ success: true, message: 'OTP verified', token: fullAccessToken });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error during OTP verification' });
  }
}

// POST /resend-login-otp   Header: Authorization: Bearer <preAuthToken>
async function resendLoginOtp(req, res) {
  const { customerId } = req.user;
  const ip = req.ip;

  try {
    const [userRows] = await pool.query('SELECT * FROM users WHERE id = ?', [customerId]);
    if (userRows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const user = userRows[0];

    const otpCode = generateOtp();
    const expiresAt = getOtpExpiry();

    await pool.query(
      `INSERT INTO otp (user_id, purpose, otp_code, expires_at) VALUES (?, 'LOGIN', ?, ?)`,
      [user.id, otpCode, expiresAt]
    );

    await sendOtp(user.registered_mobile, otpCode, 'LOGIN');
    await logActivity({ customerId: user.id, action: 'OTP_SENT', description: 'Login OTP resent', ipAddress: ip });

    return res.json({
      success: true,
      message: 'OTP resent',
      ...(process.env.OTP_DEBUG_MODE === 'true' ? { debugOtp: otpCode } : {})
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error resending OTP' });
  }
}

module.exports = { login, verifyLoginOtp, resendLoginOtp };
