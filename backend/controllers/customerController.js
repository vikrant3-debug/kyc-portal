// backend/controllers/customerController.js
// Handles STEP 3 (customer info + PAN/Aadhaar verification) and
// STEP 4 (change details / update) of the KYC flow.

const pool = require('../config/db');
const { encrypt, decrypt, maskValue } = require('../utils/encryption');
const { generateOtp, getOtpExpiry, sendOtp } = require('../utils/otp');
const { logActivity } = require('../utils/activityLogger');

// A real integration would call NSDL/UIDAI-linked services to resolve the
// mobile number registered against a PAN/Aadhaar. Here we simply reuse the
// customer's registered mobile number on file, since this is a demo/
// internship project without access to those government APIs.
async function getRegisteredMobileForUser(userId) {
  const [rows] = await pool.query('SELECT registered_mobile FROM users WHERE id = ?', [userId]);
  return rows.length ? rows[0].registered_mobile : null;
}

// POST /verify-pan   Body: { panNumber }
async function requestPanVerification(req, res) {
  const { customerId } = req.user;
  const { panNumber } = req.body;
  const ip = req.ip;

  if (!panNumber) {
    return res.status(400).json({ success: false, message: 'PAN number is required' });
  }

  try {
    const mobile = await getRegisteredMobileForUser(customerId);
    const otpCode = generateOtp();
    const expiresAt = getOtpExpiry();

    await pool.query(
      `INSERT INTO otp (user_id, purpose, otp_code, expires_at) VALUES (?, 'PAN_VERIFICATION', ?, ?)`,
      [customerId, otpCode, expiresAt]
    );

    await sendOtp(mobile, otpCode, 'PAN_VERIFICATION');
    await logActivity({ customerId, action: 'OTP_SENT', description: 'PAN verification OTP sent', ipAddress: ip });

    return res.json({
      success: true,
      message: 'OTP sent to mobile number linked with this PAN',
      maskedMobile: mobile ? mobile.replace(/(\d{2})\d{6}(\d{2})/, '$1XXXXXX$2') : null,
      ...(process.env.OTP_DEBUG_MODE === 'true' ? { debugOtp: otpCode } : {})
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error requesting PAN verification' });
  }
}

// POST /verify-pan/confirm   Body: { panNumber, otp }
async function confirmPanVerification(req, res) {
  const { customerId } = req.user;
  const { panNumber, otp } = req.body;
  const ip = req.ip;

  try {
    const [rows] = await pool.query(
      `SELECT * FROM otp WHERE user_id = ? AND purpose = 'PAN_VERIFICATION' AND is_used = FALSE
       ORDER BY id DESC LIMIT 1`,
      [customerId]
    );

    if (rows.length === 0) return res.status(400).json({ success: false, message: 'No OTP found, please request again' });

    const otpRecord = rows[0];
    if (new Date(otpRecord.expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired' });
    }
    if (otpRecord.otp_code !== String(otp)) {
      return res.status(400).json({ success: false, message: 'Incorrect OTP' });
    }

    await pool.query('UPDATE otp SET is_used = TRUE WHERE id = ?', [otpRecord.id]);
    await logActivity({ customerId, action: 'PAN_VERIFIED', description: 'PAN verified successfully', ipAddress: ip });

    return res.json({ success: true, message: 'PAN verified successfully', panNumber: panNumber.toUpperCase() });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error verifying PAN' });
  }
}

// POST /verify-aadhaar   Body: { aadhaarNumber }
async function requestAadhaarVerification(req, res) {
  const { customerId } = req.user;
  const { aadhaarNumber } = req.body;
  const ip = req.ip;

  if (!aadhaarNumber) {
    return res.status(400).json({ success: false, message: 'Aadhaar number is required' });
  }

  try {
    const mobile = await getRegisteredMobileForUser(customerId);
    const otpCode = generateOtp();
    const expiresAt = getOtpExpiry();

    await pool.query(
      `INSERT INTO otp (user_id, purpose, otp_code, expires_at) VALUES (?, 'AADHAAR_VERIFICATION', ?, ?)`,
      [customerId, otpCode, expiresAt]
    );

    await sendOtp(mobile, otpCode, 'AADHAAR_VERIFICATION');
    await logActivity({ customerId, action: 'OTP_SENT', description: 'Aadhaar verification OTP sent', ipAddress: ip });

    return res.json({
      success: true,
      message: 'OTP sent to mobile number linked with this Aadhaar',
      maskedMobile: mobile ? mobile.replace(/(\d{2})\d{6}(\d{2})/, '$1XXXXXX$2') : null,
      ...(process.env.OTP_DEBUG_MODE === 'true' ? { debugOtp: otpCode } : {})
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error requesting Aadhaar verification' });
  }
}

// POST /verify-aadhaar/confirm   Body: { aadhaarNumber, otp }
async function confirmAadhaarVerification(req, res) {
  const { customerId } = req.user;
  const { aadhaarNumber, otp } = req.body;
  const ip = req.ip;

  try {
    const [rows] = await pool.query(
      `SELECT * FROM otp WHERE user_id = ? AND purpose = 'AADHAAR_VERIFICATION' AND is_used = FALSE
       ORDER BY id DESC LIMIT 1`,
      [customerId]
    );

    if (rows.length === 0) return res.status(400).json({ success: false, message: 'No OTP found, please request again' });

    const otpRecord = rows[0];
    if (new Date(otpRecord.expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired' });
    }
    if (otpRecord.otp_code !== String(otp)) {
      return res.status(400).json({ success: false, message: 'Incorrect OTP' });
    }

    await pool.query('UPDATE otp SET is_used = TRUE WHERE id = ?', [otpRecord.id]);
    await logActivity({ customerId, action: 'AADHAAR_VERIFIED', description: 'Aadhaar verified successfully', ipAddress: ip });

    return res.json({ success: true, message: 'Aadhaar verified successfully', aadhaarNumber });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error verifying Aadhaar' });
  }
}

// POST /customer-details   (STEP 3 -> create or update the record; requires PAN + Aadhaar verified client-side)
async function saveCustomerDetails(req, res) {
  const { customerId } = req.user;
  const ip = req.ip;
  const {
    customerName, permanentAddress, mailingAddress, gender,
    panNumber, aadhaarNumber, mobileNumber, email,
    occupation, annualIncome
  } = req.body;

  if (!customerName || !permanentAddress || !mailingAddress || !gender ||
      !panNumber || !aadhaarNumber || !mobileNumber || !email || !occupation || !annualIncome) {
    return res.status(400).json({ success: false, message: 'All required fields must be filled' });
  }

  try {
    const [existing] = await pool.query('SELECT id FROM customer_details WHERE user_id = ?', [customerId]);

    if (existing.length > 0) {
      // If customer details already exist, update them smoothly instead of throwing 409 Conflict
      await pool.query(
        `UPDATE customer_details SET
          customer_name_enc = ?, permanent_address_enc = ?, mailing_address_enc = ?, gender = ?,
          pan_number_enc = ?, aadhaar_number_enc = ?, mobile_number_enc = ?, email_enc = ?,
          occupation_enc = ?, annual_income_enc = ?, pan_verified = TRUE, aadhaar_verified = TRUE
         WHERE user_id = ?`,
        [
          encrypt(customerName), encrypt(permanentAddress), encrypt(mailingAddress), gender,
          encrypt(panNumber.toUpperCase()), encrypt(aadhaarNumber),
          encrypt(mobileNumber), encrypt(email), encrypt(occupation), encrypt(String(annualIncome)),
          customerId
        ]
      );

      await logActivity({ customerId, action: 'CUSTOMER_INFO_SAVED', description: 'Customer KYC information updated', ipAddress: ip });
      return res.json({ success: true, message: 'Customer details updated successfully' });
    }

    await pool.query(
      `INSERT INTO customer_details
        (user_id, customer_name_enc, permanent_address_enc, mailing_address_enc, gender,
         pan_number_enc, aadhaar_number_enc, mobile_number_enc, email_enc,
         occupation_enc, annual_income_enc, pan_verified, aadhaar_verified)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, TRUE)`,
      [
        customerId,
        encrypt(customerName), encrypt(permanentAddress), encrypt(mailingAddress), gender,
        encrypt(panNumber.toUpperCase()), encrypt(aadhaarNumber),
        encrypt(mobileNumber), encrypt(email), encrypt(occupation), encrypt(String(annualIncome))
      ]
    );

    await logActivity({ customerId, action: 'CUSTOMER_INFO_SAVED', description: 'Customer KYC information saved', ipAddress: ip });

    return res.status(201).json({ success: true, message: 'Customer details saved successfully' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error saving customer details' });
  }
}


// PUT /customer-details   (STEP 4 -> edit everything except PAN & Aadhaar)
async function updateCustomerDetails(req, res) {
  const { customerId } = req.user;
  const ip = req.ip;
  const {
    customerName, permanentAddress, mailingAddress, gender,
    mobileNumber, email, occupation, annualIncome
  } = req.body;

  try {
    const [existing] = await pool.query('SELECT id FROM customer_details WHERE user_id = ?', [customerId]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'No customer details found, please complete step 3 first' });
    }

    await pool.query(
      `UPDATE customer_details SET
        customer_name_enc = ?, permanent_address_enc = ?, mailing_address_enc = ?, gender = ?,
        mobile_number_enc = ?, email_enc = ?, occupation_enc = ?, annual_income_enc = ?
       WHERE user_id = ?`,
      [
        encrypt(customerName), encrypt(permanentAddress), encrypt(mailingAddress), gender,
        encrypt(mobileNumber), encrypt(email), encrypt(occupation), encrypt(String(annualIncome)),
        customerId
      ]
    );

    await logActivity({ customerId, action: 'CUSTOMER_INFO_SAVED', description: 'Customer KYC information updated', ipAddress: ip });

    return res.json({ success: true, message: 'Customer details updated successfully' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error updating customer details' });
  }
}

// GET /customer-details   -> decrypted, for the authenticated customer only
async function getCustomerDetails(req, res) {
  const { customerId } = req.user;

  try {
    const [rows] = await pool.query('SELECT * FROM customer_details WHERE user_id = ?', [customerId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'No customer details found' });
    }

    const row = rows[0];
    return res.json({
      success: true,
      data: {
        customerName: decrypt(row.customer_name_enc),
        permanentAddress: decrypt(row.permanent_address_enc),
        mailingAddress: decrypt(row.mailing_address_enc),
        gender: row.gender,
        panNumber: decrypt(row.pan_number_enc),
        aadhaarNumber: decrypt(row.aadhaar_number_enc),
        mobileNumber: decrypt(row.mobile_number_enc),
        email: decrypt(row.email_enc),
        occupation: decrypt(row.occupation_enc),
        annualIncome: decrypt(row.annual_income_enc),
        panVerified: !!row.pan_verified,
        aadhaarVerified: !!row.aadhaar_verified
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error fetching customer details' });
  }
}


module.exports = {
  requestPanVerification,
  confirmPanVerification,
  requestAadhaarVerification,
  confirmAadhaarVerification,
  saveCustomerDetails,
  updateCustomerDetails,
  getCustomerDetails,
  maskValue
};
