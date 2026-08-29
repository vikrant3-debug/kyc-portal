// backend/controllers/kycController.js
// Handles STEP 6: final declaration + submission of the KYC request.

const pool = require('../config/db');
const { logActivity } = require('../utils/activityLogger');

function generateRequestId() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `KYC-${year}-${random}`;
}

// POST /submit-kyc   Body: { declarationAccepted: true }
async function submitKyc(req, res) {
  const { customerId } = req.user;
  const { declarationAccepted } = req.body;
  const ip = req.ip;

  if (!declarationAccepted) {
    return res.status(400).json({ success: false, message: 'You must accept the declaration to submit' });
  }

  try {
    // Basic sanity checks: customer details + at least PAN & Aadhaar docs must exist
    const [details] = await pool.query('SELECT * FROM customer_details WHERE user_id = ?', [customerId]);
    if (details.length === 0) {
      return res.status(400).json({ success: false, message: 'Please complete your KYC details before submitting' });
    }

    const [docs] = await pool.query('SELECT document_type FROM documents WHERE user_id = ?', [customerId]);
    const uploadedTypes = docs.map(d => d.document_type);
    const required = ['PAN_CARD', 'AADHAAR_FRONT', 'AADHAAR_BACK'];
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

module.exports = { submitKyc };
