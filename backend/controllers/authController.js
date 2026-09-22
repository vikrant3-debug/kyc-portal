// backend/controllers/authController.js
// Handles STEP 1 (login) and STEP 2 (OTP verification) of the KYC flow.

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { generateOtp, getOtpExpiry, sendOtp } = require('../utils/otp');
const { logActivity } = require('../utils/activityLogger');
const { verifyCaptcha } = require('./captchaController');
require('dotenv').config();

// POST /login
// Any customer number + 10-digit mobile can log in. There is no upstream bank
// customer lookup, so the submitted pair is captured locally at login.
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

  // Basic input hygiene (this does NOT restrict who can log in - any customer number
  // and mobile number in a valid format is accepted).
  const custNo = String(customerNumber).trim().toUpperCase();
  const mobile = String(mobileNumber).trim();

  if (!/^[A-Z0-9_-]{3,50}$/.test(custNo)) {
    return res.status(400).json({ success: false, message: 'Customer number must be 3-50 characters (letters, numbers, - or _ only)' });
  }
  if (!/^\d{10}$/.test(mobile)) {
    return res.status(400).json({ success: false, message: 'Mobile number must be exactly 10 digits' });
  }

  if (!verifyCaptcha(captchaToken, captchaInput)) {
    return res.status(400).json({ success: false, message: 'Incorrect or expired captcha' });
  }

  try {
    // Find the customer, or register them automatically if this is their first visit.
    // There is no bank API to validate a customer number or a "registered" mobile,
    // so a later login for the same customer number updates the stored mobile too.
    let [rows] = await pool.query('SELECT * FROM users WHERE customer_number = ?', [custNo]);

    if (rows.length === 0) {
      try {
        const [result] = await pool.query(
          'INSERT INTO users (customer_number, registered_mobile) VALUES (?, ?)',
          [custNo, mobile]
        );
        rows = [{ id: result.insertId, customer_number: custNo, registered_mobile: mobile, is_active: 1 }];
        await logActivity({ customerId: result.insertId, action: 'CUSTOMER_REGISTERED', description: 'New customer record created at first login', ipAddress: ip });
      } catch (insertErr) {
        // Two requests for the same new customer number at the same time: the second
        // insert hits the UNIQUE constraint, so just read the row the first one created.
        if (insertErr.code !== 'ER_DUP_ENTRY') throw insertErr;
        [rows] = await pool.query('SELECT * FROM users WHERE customer_number = ?', [custNo]);
      }
    }

    const user = rows[0];

    // Do not require a pre-existing mobile match: the portal has no customer-data API
    // against which to validate it. Keep the latest submitted number for OTP delivery.
    if (user.registered_mobile !== mobile) {
      await pool.query('UPDATE users SET registered_mobile = ?, is_active = TRUE WHERE id = ?', [mobile, user.id]);
      user.registered_mobile = mobile;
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
      message: 'OTP sent to the mobile number entered',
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
