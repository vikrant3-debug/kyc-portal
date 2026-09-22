// backend/controllers/customerController.js
// Handles STEP 3 (customer info + PAN/Aadhaar verification) and
// STEP 4 (change details / update) of the KYC flow.

const pool = require('../config/db');
const crypto = require('crypto');
const { encrypt, decrypt, maskValue } = require('../utils/encryption');
const { generateOtp, getOtpExpiry, sendOtp } = require('../utils/otp');
const { logActivity } = require('../utils/activityLogger');

function aadhaarHash(aadhaarNumber) {
  // A keyed hash lets us bind the provider request to the same Aadhaar without
  // retaining the raw number in a searchable database column.
  return crypto.createHmac('sha256', process.env.AES_SECRET_KEY || 'kyc-portal').update(aadhaarNumber).digest('hex');
}

function panHash(panNumber) {
  return crypto.createHmac('sha256', process.env.AES_SECRET_KEY || 'kyc-portal')
    .update(String(panNumber).trim().toUpperCase()).digest('hex');
}

// Used only by the remaining simulated login OTP flow.
async function getRegisteredMobileForUser(userId) {
  const [rows] = await pool.query('SELECT registered_mobile FROM users WHERE id = ?', [userId]);
  return rows.length ? rows[0].registered_mobile : null;
}

// POST /verify-pan   Body: { panNumber }. PAN verification is provider-based;
// there is no local PAN OTP step.
async function requestPanVerification(req, res) {
  const { customerId } = req.user;
  const { panNumber } = req.body;
  const ip = req.ip;

  if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(String(panNumber || '').trim())) {
    return res.status(400).json({ success: false, message: 'Enter a valid PAN number (e.g. ABCDE1234F)' });
  }

  try {
    const normalizedPan = String(panNumber).trim().toUpperCase();
    const { verifyPanApi } = require('../services/panService');
    const providerData = await verifyPanApi(normalizedPan);
    const aadhaarSeedingStatus = String(providerData.aadhaarSeedingStatus || '').trim().toUpperCase();

    await pool.query(
      `INSERT INTO pan_verifications
       (user_id, pan_hash, pan_status, aadhaar_seeding_status, provider_data_enc, verified_at)
       VALUES (?, ?, 'VALID', ?, ?, NOW())
       ON DUPLICATE KEY UPDATE pan_hash = VALUES(pan_hash), pan_status = 'VALID',
         aadhaar_seeding_status = VALUES(aadhaar_seeding_status),
         provider_data_enc = VALUES(provider_data_enc), verified_at = NOW()`,
      [customerId, panHash(normalizedPan), aadhaarSeedingStatus, encrypt(JSON.stringify(providerData))]
    );
    await logActivity({ customerId, action: 'PAN_VERIFIED', description: `PAN verified through provider; Aadhaar linkage: ${aadhaarSeedingStatus || 'UNKNOWN'}`, ipAddress: ip });

    return res.json({
      success: true,
      message: 'PAN verified successfully',
      panNumber: normalizedPan,
      aadhaarSeedingStatus: providerData.aadhaarSeedingStatus,
      name: providerData.name || null
    });
  } catch (err) {
    console.error('PAN verification error:', err.message);
    return res.status(400).json({ success: false, message: err.message || 'Could not verify PAN' });
  }
}

// GET /aadhaar-pan-linkage -> status returned by the verified PAN provider.
async function getAadhaarPanLinkage(req, res) {
  const { customerId } = req.user;
  try {
    const [rows] = await pool.query(
      `SELECT aadhaar_seeding_status FROM pan_verifications
       WHERE user_id = ? AND pan_status = 'VALID' LIMIT 1`, [customerId]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Verify your PAN before checking linkage status' });
    const status = rows[0].aadhaar_seeding_status;
    return res.json({ success: true, aadhaarSeedingStatus: status, isLinked: status === 'YES' });
  } catch (err) {
    console.error('PAN linkage status error:', err);
    return res.status(500).json({ success: false, message: 'Could not load PAN linkage status' });
  }
}

// POST /confirm-aadhaar-pan-linkage  Body: { linked: true }
// The declaration is stored server-side so final submission cannot be forged
// simply by editing browser sessionStorage.
async function confirmAadhaarPanLinkage(req, res) {
  const { customerId } = req.user;
  const { linked } = req.body;
  if (linked !== true) {
    return res.status(400).json({ success: false, message: 'Aadhaar–PAN linkage must be confirmed to continue' });
  }
  try {
    await pool.query(
      `INSERT INTO aadhaar_pan_linkage (user_id, is_linked, confirmed_at)
       VALUES (?, TRUE, NOW())
       ON DUPLICATE KEY UPDATE is_linked = TRUE, confirmed_at = NOW()`,
      [customerId]
    );
    await logActivity({ customerId, action: 'AADHAAR_PAN_LINKAGE_CONFIRMED', description: 'Customer confirmed Aadhaar–PAN linkage', ipAddress: req.ip });
    return res.json({ success: true, message: 'Aadhaar–PAN linkage confirmed' });
  } catch (err) {
    console.error('Aadhaar–PAN linkage confirmation error:', err);
    return res.status(500).json({ success: false, message: 'Could not save Aadhaar–PAN linkage confirmation' });
  }
}

// POST /verify-aadhaar   Body: { aadhaarNumber }
async function requestAadhaarVerification(req, res) {
  const { customerId } = req.user;
  const { aadhaarNumber } = req.body;
  const ip = req.ip;

  if (!aadhaarNumber || !/^\d{12}$/.test(aadhaarNumber)) {
    return res.status(400).json({ success: false, message: 'Valid 12-digit Aadhaar number is required' });
  }

  try {
    const { sendAadhaarOtpApi } = require('../services/aadhaarService');
    const apiRes = await sendAadhaarOtpApi(aadhaarNumber);

    if (!apiRes.success) {
      return res.status(400).json({
        success: false,
        message: apiRes.message || 'Failed to send OTP to Aadhaar-linked mobile'
      });
    }

    const expiresAt = getOtpExpiry();
    const requestId = apiRes.requestId;

    // Save the provider-issued ID on the server, bound to this user and Aadhaar.
    // The browser never needs to receive or be trusted with that ID.
    await pool.query(
      `INSERT INTO aadhaar_verifications (user_id, aadhaar_hash, request_id, status, expires_at)
       VALUES (?, ?, ?, 'OTP_SENT', ?)
       ON DUPLICATE KEY UPDATE aadhaar_hash = VALUES(aadhaar_hash), request_id = VALUES(request_id),
         profile_data_enc = NULL, status = 'OTP_SENT', expires_at = VALUES(expires_at), verified_at = NULL`,
      [customerId, aadhaarHash(aadhaarNumber), requestId, expiresAt]
    );

    await logActivity({
      customerId,
      action: 'OTP_SENT',
      description: 'Aadhaar verification OTP sent through provider',
      ipAddress: ip
    });

    return res.json({
      success: true,
      message: 'OTP sent to the mobile number linked with your Aadhaar Card'
    });
  } catch (err) {
    console.error('Aadhaar request error:', err.message);
    return res.status(err.providerStatus ? 400 : 502).json({
      success: false,
      message: err.message || 'Could not contact the Aadhaar provider. Please try again.'
    });
  }
}

// GET /aadhaar-profile -> verified profile previously returned by the provider.
async function getVerifiedAadhaarProfile(req, res) {
  const { customerId } = req.user;
  try {
    const [rows] = await pool.query(
      `SELECT profile_data_enc, verified_at FROM aadhaar_verifications
       WHERE user_id = ? AND status = 'VERIFIED' LIMIT 1`,
      [customerId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'No verified Aadhaar profile found' });
    }
    return res.json({
      success: true,
      profile: JSON.parse(decrypt(rows[0].profile_data_enc)),
      verifiedAt: rows[0].verified_at
    });
  } catch (err) {
    console.error('Aadhaar profile read error:', err);
    return res.status(500).json({ success: false, message: 'Could not load the verified Aadhaar profile' });
  }
}

// POST /verify-aadhaar/confirm   Body: { aadhaarNumber, otp }
async function confirmAadhaarVerification(req, res) {
  const { customerId } = req.user;
  const { aadhaarNumber, otp } = req.body;
  const ip = req.ip;

  if (!otp) {
    return res.status(400).json({ success: false, message: 'OTP is required' });
  }

  try {
    if (!aadhaarNumber || !/^\d{12}$/.test(aadhaarNumber)) {
      return res.status(400).json({ success: false, message: 'Valid 12-digit Aadhaar number is required' });
    }

    const [rows] = await pool.query(
      `SELECT * FROM aadhaar_verifications
       WHERE user_id = ? AND aadhaar_hash = ? AND status = 'OTP_SENT' LIMIT 1`,
      [customerId, aadhaarHash(aadhaarNumber)]
    );

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No active OTP request found, please request again' });
    }

    const verification = rows[0];
    if (new Date(verification.expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired, please request a new OTP' });
    }

    const { verifyAadhaarOtpApi } = require('../services/aadhaarService');
    // CLIENT_ID is the exact request_id returned by the generate-otp endpoint.
    const verifyRes = await verifyAadhaarOtpApi(verification.request_id, otp);

    if (!verifyRes.success) {
      return res.status(400).json({
        success: false,
        message: verifyRes.message || 'Incorrect or invalid OTP entered'
      });
    }

    await pool.query(
      `UPDATE aadhaar_verifications
       SET status = 'VERIFIED', profile_data_enc = ?, verified_at = NOW() WHERE id = ?`,
      [encrypt(JSON.stringify(verifyRes.profileData)), verification.id]
    );

    // Save actual full_name directly from verified Aadhaar profile into customer_details
    const profileObj = verifyRes.profileData || {};
    const extractedFullName = profileObj.full_name || profileObj.name || (profileObj.data && profileObj.data.full_name) || null;
    const extractedGender = profileObj.gender === 'F' ? 'Female' : profileObj.gender === 'M' ? 'Male' : (profileObj.gender || 'Male');

    if (extractedFullName) {
      const [existingCd] = await pool.query('SELECT id FROM customer_details WHERE user_id = ?', [customerId]);
      if (existingCd.length > 0) {
        await pool.query(
          'UPDATE customer_details SET customer_name_enc = ?, gender = ?, aadhaar_verified = TRUE WHERE user_id = ?',
          [encrypt(extractedFullName), extractedGender, customerId]
        );
      } else {
        await pool.query(
          `INSERT INTO customer_details (user_id, customer_name_enc, permanent_address_enc, mailing_address_enc, gender,
            pan_number_enc, aadhaar_number_enc, mobile_number_enc, email_enc, occupation_enc, annual_income_enc, aadhaar_verified)
           VALUES (?, ?, '', '', ?, '', '', '', '', '', '', TRUE)`,
          [customerId, encrypt(extractedFullName), extractedGender]
        );
      }
    }

    await logActivity({
      customerId,
      action: 'AADHAAR_VERIFIED',
      description: `Aadhaar verified successfully through provider; Name: ${extractedFullName || 'N/A'}`,
      ipAddress: ip
    });

    return res.json({
      success: true,
      message: 'Aadhaar verified successfully',
      aadhaarNumber,
      profile: verifyRes.profileData
    });
  } catch (err) {
    console.error('Aadhaar verify error:', err.message);
    return res.status(err.providerStatus ? 400 : 502).json({
      success: false,
      message: err.message || 'Could not verify Aadhaar with the provider. Please try again.'
    });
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
  getAadhaarPanLinkage,
  requestAadhaarVerification,
  confirmAadhaarVerification,
  confirmAadhaarPanLinkage,
  getVerifiedAadhaarProfile,
  saveCustomerDetails,
  updateCustomerDetails,
  getCustomerDetails,
  maskValue
};
