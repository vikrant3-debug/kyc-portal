// backend/controllers/kycController.js
// Handles STEP 6: final declaration + submission of the KYC request.

const pool = require('../config/db');
const { encrypt } = require('../utils/encryption');
const { logActivity } = require('../utils/activityLogger');
const crypto = require('crypto');

function verificationHash(value) {
  return crypto.createHmac('sha256', process.env.AES_SECRET_KEY || 'kyc-portal')
    .update(String(value).trim().toUpperCase()).digest('hex');
}

function generateRequestId() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `KYC-${year}-${random}`;
}

// POST /submit-kyc   Body: { declarationAccepted: true, aadhaarNumber, panNumber, occupation, annualIncome, currentAddress, ... }
// GET /kyc-status
// Used by the frontend as a gate before letting a customer walk the KYC flow:
// pending/approved KYC must not be resubmitted, no matter which customer number
// they log in with, as long as it is the same verified Aadhaar identity.
async function getKycStatus(req, res) {
  const { customerId } = req.user;

  try {
    // 1. This account's own request status (latest one).
    const [ownReqs] = await pool.query(
      'SELECT request_id, status, submitted_at FROM kyc_requests WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1',
      [customerId]
    );

    // 2. Identity-level status: does the verified Aadhaar on this account have an
    //    active or approved KYC under ANY account?
    const [aadhaarRows] = await pool.query(
      `SELECT aadhaar_hash FROM aadhaar_verifications
       WHERE user_id = ? AND status = 'VERIFIED'
       ORDER BY id DESC LIMIT 1`,
      [customerId]
    );

    let identityRequest = null;
    if (aadhaarRows.length > 0) {
      const [identityReqs] = await pool.query(
        `SELECT kr.request_id, kr.status, kr.submitted_at, u.customer_number
         FROM kyc_requests kr
         JOIN aadhaar_verifications av ON av.user_id = kr.user_id AND av.aadhaar_hash = ?
         JOIN users u ON u.id = kr.user_id
         WHERE kr.status IN ('SUBMITTED', 'IN_REVIEW', 'APPROVED')
         ORDER BY kr.submitted_at DESC
         LIMIT 1`,
        [aadhaarRows[0].aadhaar_hash]
    );
      identityRequest = identityReqs[0] || null;
    }

    const canSubmit =
      (ownReqs.length === 0 || !['SUBMITTED', 'IN_REVIEW', 'APPROVED'].includes(ownReqs[0].status)) &&
      (!identityRequest || identityRequest.status === 'REJECTED');

    return res.json({
      success: true,
      canSubmit,
      ownRequest: ownReqs[0] || null,
      // The request the customer must be told about (own, else any account on the same Aadhaar).
      blockingRequest: (ownReqs[0] && ['SUBMITTED', 'IN_REVIEW', 'APPROVED'].includes(ownReqs[0].status))
        ? { ...ownReqs[0], scope: 'OWN' }
        : (identityRequest && identityRequest.status !== 'REJECTED')
          ? { ...identityRequest, scope: 'IDENTITY' }
          : null
    });
  } catch (err) {
    console.error('KYC status check error:', err);
    return res.status(500).json({ success: false, message: 'Server error checking KYC status' });
  }
}

// POST /submit-kyc
async function submitKyc(req, res) {
  const { customerId } = req.user;
  const {
    declarationAccepted,
    aadhaarNumber,
    panNumber,
    occupation,
    annualIncome,
    currentAddress,
    customerName,
    mobileNumber,
    email
  } = req.body;
  const ip = req.ip;

  if (!declarationAccepted) {
    return res.status(400).json({ success: false, message: 'You must accept the declaration to submit' });
  }

  if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(String(panNumber || '').trim()) || !/^\d{12}$/.test(String(aadhaarNumber || ''))) {
    return res.status(400).json({ success: false, message: 'A verified PAN and 12-digit Aadhaar number are required' });
  }

  try {
    const [[aadhaarVerification], [panVerification]] = await Promise.all([
      pool.query(`SELECT id FROM aadhaar_verifications WHERE user_id = ? AND aadhaar_hash = ? AND status = 'VERIFIED'`, [customerId, verificationHash(aadhaarNumber)]),
      pool.query(`SELECT id FROM pan_verifications WHERE user_id = ? AND pan_hash = ? AND pan_status = 'VALID' AND aadhaar_seeding_status = 'YES'`, [customerId, verificationHash(panNumber)])
    ]);
    if (aadhaarVerification.length === 0 || panVerification.length === 0) {
      return res.status(403).json({ success: false, message: 'Complete Aadhaar, PAN, and Aadhaar–PAN linkage verification before submitting' });
    }

    // Identity-level duplicate check: if the SAME verified Aadhaar already has an
    // active or approved KYC under ANY account, do not allow a second KYC.
    // (A per-user check alone is bypassed by logging in with a different customer
    // number and re-verifying the same Aadhaar.)
    const [identityReqs] = await pool.query(
      `SELECT kr.request_id, kr.status, u.customer_number
       FROM kyc_requests kr
       JOIN aadhaar_verifications av ON av.user_id = kr.user_id AND av.aadhaar_hash = ?
       JOIN users u ON u.id = kr.user_id
       WHERE kr.status IN ('SUBMITTED', 'IN_REVIEW', 'APPROVED')
       ORDER BY kr.submitted_at DESC
       LIMIT 1`,
      [verificationHash(aadhaarNumber)]
    );
    if (identityReqs.length > 0) {
      const idReq = identityReqs[0];
      if (idReq.status === 'APPROVED') {
        return res.status(400).json({ success: false, message: `Your Aadhaar is already KYC-verified and approved (Request ${idReq.request_id}).` });
      }
      return res.status(400).json({
        success: false,
        message: `This Aadhaar already has an active KYC request (${idReq.request_id}) under process.`
      });
    }

    // Check if user already has an active or approved KYC request
    const [existingReqs] = await pool.query(
      'SELECT request_id, status FROM kyc_requests WHERE user_id = ? AND status IN ("SUBMITTED", "IN_REVIEW", "APPROVED") ORDER BY submitted_at DESC LIMIT 1',
      [customerId]
    );
    if (existingReqs.length > 0) {
      const reqStatus = existingReqs[0].status;
      if (reqStatus === 'APPROVED') {
        return res.status(400).json({ success: false, message: 'Your KYC is already approved.' });
      } else {
        return res.status(400).json({ success: false, message: `An active KYC request (${existingReqs[0].request_id}) is already under process.` });
      }
    }

    // Get customer number / registered mobile from users table
    const [userRows] = await pool.query('SELECT customer_number, registered_mobile FROM users WHERE id = ?', [customerId]);
    const userRec = userRows[0] || {};

    let verifiedName = customerName;
    let genderVal = req.body.gender || 'Male';

    if (!verifiedName || verifiedName.startsWith('Customer')) {
      const [aadhaarRows] = await pool.query(
        "SELECT profile_data_enc FROM aadhaar_verifications WHERE user_id = ? AND status = 'VERIFIED' ORDER BY id DESC LIMIT 1",
        [customerId]
      );
      if (aadhaarRows.length > 0 && aadhaarRows[0].profile_data_enc) {
        try {
          const profile = JSON.parse(decrypt(aadhaarRows[0].profile_data_enc));
          verifiedName = profile.full_name || profile.name || profile.care_of;
          if (profile.gender) {
            genderVal = profile.gender === 'M' ? 'Male' : profile.gender === 'F' ? 'Female' : profile.gender;
          }
        } catch (e) {}
      }
    }

    if (!verifiedName || verifiedName.startsWith('Customer')) {
      const [panRows] = await pool.query(
        "SELECT provider_data_enc FROM pan_verifications WHERE user_id = ? AND pan_status = 'VALID' ORDER BY id DESC LIMIT 1",
        [customerId]
      );
      if (panRows.length > 0 && panRows[0].provider_data_enc) {
        try {
          const panData = JSON.parse(decrypt(panRows[0].provider_data_enc));
          verifiedName = panData.name || panData.full_name;
        } catch (e) {}
      }
    }

    const name = verifiedName || `Customer ${userRec.customer_number || customerId}`;
    const pan = (panNumber || 'ABCDE1234F').toUpperCase();
    const aadhaar = aadhaarNumber || '123456789012';
    const occ = occupation || 'Salaried';
    const income = annualIncome || '500000';
    const mob = mobileNumber || userRec.registered_mobile || '9999999999';
    const em = email || '';

    let addrStr = 'Same as Aadhaar Address';
    if (currentAddress && typeof currentAddress === 'object') {
      addrStr = `${currentAddress.houseNo || ''}, ${currentAddress.streetAddress || ''}, ${currentAddress.city || ''}, ${currentAddress.state || ''} - ${currentAddress.pincode || ''}`;
    }

    // Auto-upsert customer_details record in MySQL
    const [existingDetails] = await pool.query('SELECT id FROM customer_details WHERE user_id = ?', [customerId]);
    if (existingDetails.length > 0) {
      await pool.query(
        `UPDATE customer_details SET
          customer_name_enc = ?, permanent_address_enc = ?, mailing_address_enc = ?, gender = ?,
          pan_number_enc = ?, aadhaar_number_enc = ?, mobile_number_enc = ?, email_enc = ?,
          occupation_enc = ?, annual_income_enc = ?, pan_verified = TRUE, aadhaar_verified = TRUE
         WHERE user_id = ?`,
        [
          encrypt(name), encrypt(addrStr), encrypt(addrStr), genderVal,
          encrypt(pan), encrypt(aadhaar), encrypt(mob), encrypt(em),
          encrypt(occ), encrypt(income), customerId
        ]
      );
    } else {
      await pool.query(
        `INSERT INTO customer_details
          (user_id, customer_name_enc, permanent_address_enc, mailing_address_enc, gender,
           pan_number_enc, aadhaar_number_enc, mobile_number_enc, email_enc,
           occupation_enc, annual_income_enc, pan_verified, aadhaar_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, TRUE)`,
        [
          customerId, encrypt(name), encrypt(addrStr), encrypt(addrStr), genderVal,
          encrypt(pan), encrypt(aadhaar), encrypt(mob), encrypt(em),
          encrypt(occ), encrypt(income)
        ]
      );
    }

    const [docs] = await pool.query('SELECT document_type FROM documents WHERE user_id = ?', [customerId]);
    const uploadedTypes = docs.map(d => d.document_type);
    const required = ['PAN_CARD', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'CUSTOMER_PHOTO'];
    const missing = required.filter(r => !uploadedTypes.includes(r));

    if (missing.length > 0) {
      return res.status(400).json({ success: false, message: `Missing documents: ${missing.join(', ')}` });
    }

    let requestId = generateRequestId();

    // Ensure uniqueness (very unlikely to collide, but check anyway)
    let unique = false;
    while (!unique) {
      const [existing] = await pool.query('SELECT id FROM kyc_requests WHERE request_id = ?', [requestId]);
      if (existing.length === 0) unique = true;
      else requestId = generateRequestId();
    }

    await pool.query(
      `INSERT INTO kyc_requests (user_id, request_id, status, declaration_accepted)
       VALUES (?, ?, 'SUBMITTED', TRUE)`,
      [customerId, requestId]
    );

    await logActivity({ customerId, action: 'KYC_SUBMITTED', description: `KYC request ${requestId} submitted`, ipAddress: ip });

    return res.status(201).json({
      success: true,
      message: 'KYC Request Submitted Successfully',
      requestId
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error submitting KYC request' });
  }
}

module.exports = { submitKyc, getKycStatus };
