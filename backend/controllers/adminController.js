// backend/controllers/adminController.js
// Handles Admin authentication with OTP, KYC requests management,
// document viewing, status updates, and security IP audit logging.

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const pool = require('../config/db');
const { generateOtp, getOtpExpiry, sendOtp } = require('../utils/otp');
const { encrypt, decrypt, maskValue } = require('../utils/encryption');
const { logActivity } = require('../utils/activityLogger');
require('dotenv').config();

// POST /api/admin/login
// Body: { username, password }
async function adminLogin(req, res) {
  const { username, password } = req.body;
  const ip = req.ip;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password are required' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM admins WHERE username = ? AND is_active = TRUE', [username]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
    }

    const admin = rows[0];
    const matches = await bcrypt.compare(password, admin.password_hash);
    if (!matches) {
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
    }

    const otpCode = generateOtp();
    const expiresAt = getOtpExpiry();

    await pool.query(
      `INSERT INTO otp (user_id, admin_id, purpose, otp_code, expires_at) VALUES (NULL, ?, 'ADMIN_LOGIN', ?, ?)`,
      [admin.id, otpCode, expiresAt]
    );

    await sendOtp(admin.mobile_number, otpCode, 'ADMIN_LOGIN');
    await logActivity({ adminId: admin.id, action: 'ADMIN_LOGIN_INIT', description: `Admin login initiated from IP: ${ip}`, ipAddress: ip });

    const adminPreAuthToken = jwt.sign(
      { adminId: admin.id, username: admin.username, role: 'ADMIN', otpVerified: false },
      process.env.JWT_SECRET,
      { expiresIn: '10m' }
    );

    return res.json({
      success: true,
      message: 'OTP sent to registered admin mobile number',
      adminPreAuthToken,
      maskedMobile: admin.mobile_number.replace(/(\d{2})\d{6}(\d{2})/, '$1XXXXXX$2'),
      ...(process.env.OTP_DEBUG_MODE === 'true' ? { debugOtp: otpCode } : {})
    });
  } catch (err) {
    console.error('Admin login error:', err);
    return res.status(500).json({ success: false, message: 'Server error during admin login' });
  }
}

// POST /api/admin/verify-otp
// Body: { otp }  Header: Authorization: Bearer <adminPreAuthToken>
async function verifyAdminOtp(req, res) {
  const { otp } = req.body;
  const { adminId } = req.user; // set by authMiddleware
  const ip = req.ip;

  if (!otp) {
    return res.status(400).json({ success: false, message: 'OTP is required' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT * FROM otp WHERE admin_id = ? AND purpose = 'ADMIN_LOGIN' AND is_used = FALSE
       ORDER BY id DESC LIMIT 1`,
      [adminId]
    );

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No OTP found. Please login again.' });
    }

    const otpRecord = rows[0];
    if (new Date(otpRecord.expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired, please resend' });
    }

    if (otpRecord.otp_code !== String(otp)) {
      return res.status(400).json({ success: false, message: 'Incorrect OTP' });
    }

    await pool.query('UPDATE otp SET is_used = TRUE WHERE id = ?', [otpRecord.id]);

    const [adminRows] = await pool.query('SELECT * FROM admins WHERE id = ?', [adminId]);
    const admin = adminRows[0];

    const adminAccessToken = jwt.sign(
      { adminId: admin.id, username: admin.username, role: 'ADMIN', otpVerified: true },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
    );

    await logActivity({ adminId: admin.id, action: 'ADMIN_LOGIN_SUCCESS', description: `Admin session authenticated from IP: ${ip}`, ipAddress: ip });

    return res.json({
      success: true,
      message: 'Admin authenticated successfully',
      token: adminAccessToken,
      username: admin.username
    });
  } catch (err) {
    console.error('Admin OTP verification error:', err);
    return res.status(500).json({ success: false, message: 'Server error during admin OTP verification' });
  }
}

// POST /api/admin/resend-otp
async function resendAdminOtp(req, res) {
  const { adminId } = req.user;
  const ip = req.ip;

  try {
    const [rows] = await pool.query('SELECT * FROM admins WHERE id = ?', [adminId]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Admin not found' });
    const admin = rows[0];

    const otpCode = generateOtp();
    const expiresAt = getOtpExpiry();

    await pool.query(
      `INSERT INTO otp (user_id, admin_id, purpose, otp_code, expires_at) VALUES (NULL, ?, 'ADMIN_LOGIN', ?, ?)`,
      [admin.id, otpCode, expiresAt]
    );

    await sendOtp(admin.mobile_number, otpCode, 'ADMIN_LOGIN');
    await logActivity({ adminId: admin.id, action: 'ADMIN_OTP_RESENT', description: 'Admin login OTP resent', ipAddress: ip });

    return res.json({
      success: true,
      message: 'OTP resent to admin mobile number',
      ...(process.env.OTP_DEBUG_MODE === 'true' ? { debugOtp: otpCode } : {})
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error resending admin OTP' });
  }
}

// Helper function to mask email strings (e.g. parthtest@gmail.com -> p***t@gmail.com)
function maskEmailStr(email) {
  if (!email || !email.includes('@')) return '***@***.com';
  const [name, domain] = email.split('@');
  if (name.length <= 2) return `${name[0]}***@${domain}`;
  return `${name[0]}***${name[name.length - 1]}@${domain}`;
}

// GET /api/admin/kyc-requests
async function getKycRequests(req, res) {
  const { adminId } = req.admin;
  const ip = req.ip;

  try {
    const [requests] = await pool.query(
      `SELECT r.id, r.request_id, r.user_id, r.status, r.declaration_accepted, r.submitted_at,
              u.customer_number, u.registered_mobile
       FROM kyc_requests r
       JOIN users u ON r.user_id = u.id
       ORDER BY r.submitted_at DESC`
    );

    // Fetch customer details and documents for each request
    const fullRequests = [];
    for (const reqItem of requests) {
      // 1. Fetch verified full_name from Aadhaar verification records
      let aadhaarFullName = null;
      let aadhaarGender = 'Male';
      const [aadhaarRows] = await pool.query(
        "SELECT profile_data_enc FROM aadhaar_verifications WHERE user_id = ? AND status = 'VERIFIED' ORDER BY id DESC LIMIT 1",
        [reqItem.user_id]
      );
      if (aadhaarRows.length > 0 && aadhaarRows[0].profile_data_enc) {
        try {
          const profile = JSON.parse(decrypt(aadhaarRows[0].profile_data_enc));
          aadhaarFullName = profile.full_name || profile.name || profile.care_of || null;
          if (profile.gender) {
            aadhaarGender = profile.gender === 'M' ? 'Male' : profile.gender === 'F' ? 'Female' : profile.gender;
          }
        } catch (e) {}
      }

      // 2. Fetch verified PAN name as fallback
      let panFullName = null;
      const [panRows] = await pool.query(
        "SELECT provider_data_enc FROM pan_verifications WHERE user_id = ? AND pan_status = 'VALID' ORDER BY id DESC LIMIT 1",
        [reqItem.user_id]
      );
      if (panRows.length > 0 && panRows[0].provider_data_enc) {
        try {
          const panData = JSON.parse(decrypt(panRows[0].provider_data_enc));
          panFullName = panData.name || panData.full_name || null;
        } catch (e) {}
      }

      const [detailsRows] = await pool.query('SELECT * FROM customer_details WHERE user_id = ?', [reqItem.user_id]);
      let customerDetails = null;

      // Definitive full name: Aadhaar full_name takes top priority
      let storedName = detailsRows.length > 0 ? decrypt(detailsRows[0].customer_name_enc) : null;
      if (storedName && (storedName.startsWith('Customer ') || storedName.startsWith('Customer'))) {
        storedName = null;
      }

      const definitiveFullName = aadhaarFullName || panFullName || storedName || `Customer ${reqItem.customer_number}`;

      // Automatically sync the verified name back into customer_details in DB
      if ((aadhaarFullName || panFullName) && detailsRows.length > 0) {
        await pool.query('UPDATE customer_details SET customer_name_enc = ? WHERE user_id = ?', [encrypt(definitiveFullName), reqItem.user_id]);
      }

      if (detailsRows.length > 0) {
        const row = detailsRows[0];
        const rawPan = decrypt(row.pan_number_enc);
        const rawAadhaar = decrypt(row.aadhaar_number_enc);
        const rawMobile = decrypt(row.mobile_number_enc);

        customerDetails = {
          customerName: definitiveFullName,
          permanentAddress: decrypt(row.permanent_address_enc),
          mailingAddress: decrypt(row.mailing_address_enc),
          gender: row.gender || aadhaarGender,
          panNumber: maskValue(rawPan, 3, 2),
          aadhaarNumber: maskValue(rawAadhaar, 2, 4),
          mobileNumber: maskValue(rawMobile, 2, 2),
          occupation: decrypt(row.occupation_enc),
          annualIncome: decrypt(row.annual_income_enc)
        };
      } else {
        customerDetails = {
          customerName: definitiveFullName,
          permanentAddress: 'As per Aadhaar Card',
          mailingAddress: 'As per Aadhaar Card',
          gender: aadhaarGender,
          panNumber: 'N/A',
          aadhaarNumber: 'N/A',
          mobileNumber: maskValue(reqItem.registered_mobile, 2, 2),
          occupation: 'N/A',
          annualIncome: 'N/A'
        };
      }

      // Fetch only the LATEST document for each document_type to avoid duplicates
      const [docRows] = await pool.query(
        `SELECT d1.id, d1.document_type, d1.file_path, d1.mime_type, d1.file_size, d1.uploaded_at
         FROM documents d1
         INNER JOIN (
           SELECT MAX(id) as max_id FROM documents WHERE user_id = ? GROUP BY document_type
         ) d2 ON d1.id = d2.max_id
         ORDER BY d1.id ASC`,
        [reqItem.user_id]
      );

      fullRequests.push({
        id: reqItem.id,
        requestId: reqItem.request_id,
        userId: reqItem.user_id,
        customerNumber: reqItem.customer_number,
        registeredMobile: maskValue(reqItem.registered_mobile, 2, 2),
        status: reqItem.status,
        declarationAccepted: !!reqItem.declaration_accepted,
        submittedAt: reqItem.submitted_at,
        customerDetails,
        documents: docRows
      });
    }

    // Clean retrieval without redundant polling log clutter
    return res.json({ success: true, requests: fullRequests });
  } catch (err) {
    console.error('Error fetching KYC requests for admin:', err);
    return res.status(500).json({ success: false, message: 'Server error fetching KYC requests' });
  }
}

// GET /api/admin/documents/:filename
// Serves image file for previewing
async function viewDocumentFile(req, res) {
  const { adminId } = req.admin;
  const { filename } = req.params;
  const ip = req.ip;

  try {
    if (path.basename(filename) !== filename) {
      return res.status(400).json({ success: false, message: 'Invalid document filename' });
    }
    const [records] = await pool.query('SELECT id, mime_type FROM documents WHERE file_path = ? LIMIT 1', [filename]);
    if (records.length === 0) {
      return res.status(404).json({ success: false, message: 'Document record not found' });
    }
    const uploadsDir = path.join(__dirname, '..', 'uploads');
    const filePath = path.join(uploadsDir, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Document file not found' });
    }

    await logActivity({ adminId, action: 'ADMIN_VIEW_DOCUMENT', description: `Admin viewed document file: ${filename}`, ipAddress: ip });
    if (records[0]?.mime_type) {
      res.setHeader('Content-Type', records[0].mime_type);
    }
    return res.sendFile(filePath);
  } catch (err) {
    console.error('Error serving document file to admin:', err);
    return res.status(500).json({ success: false, message: 'Server error retrieving document' });
  }
}

// GET /api/admin/documents/:filename/download
// Downloads document file and strictly logs ADMIN_DOWNLOAD_DOCUMENT
async function downloadDocumentFile(req, res) {
  const { adminId } = req.admin;
  const { filename } = req.params;
  const ip = req.ip;

  try {
    if (path.basename(filename) !== filename) {
      return res.status(400).json({ success: false, message: 'Invalid document filename' });
    }
    const [records] = await pool.query('SELECT id FROM documents WHERE file_path = ? LIMIT 1', [filename]);
    if (records.length === 0) {
      return res.status(404).json({ success: false, message: 'Document record not found' });
    }
    const uploadsDir = path.join(__dirname, '..', 'uploads');
    const filePath = path.join(uploadsDir, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Document file not found' });
    }

    await logActivity({
      adminId,
      action: 'ADMIN_DOWNLOAD_DOCUMENT',
      description: `Admin downloaded document file: ${filename}`,
      ipAddress: ip
    });

    return res.download(filePath, filename);
  } catch (err) {
    console.error('Error downloading document file:', err);
    return res.status(500).json({ success: false, message: 'Server error downloading document' });
  }
}

// POST /api/admin/log-action
// Dedicated API for UI-triggered admin actions (e.g. Review clicked, Full view opened)
async function logAdminAction(req, res) {
  const { adminId } = req.admin;
  const { action, description, customerId } = req.body;
  const ip = req.ip;

  if (!action) {
    return res.status(400).json({ success: false, message: 'Action name is required' });
  }

  try {
    await logActivity({
      adminId,
      customerId: customerId || null,
      action,
      description: description || `Admin executed ${action}`,
      ipAddress: ip
    });

    return res.json({ success: true, message: 'Action logged' });
  } catch (err) {
    console.error('Error logging admin action:', err);
    return res.status(500).json({ success: false, message: 'Failed to record audit log' });
  }
}

// PUT /api/admin/kyc-requests/:id/status
// Body: { status } ('APPROVED' | 'REJECTED' | 'IN_REVIEW' | 'SUBMITTED')
async function updateKycStatus(req, res) {
  const { adminId } = req.admin;
  const { id } = req.params;
  const { status } = req.body;
  const ip = req.ip;

  const validStatuses = ['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status value' });
  }

  try {
    const [rows] = await pool.query('SELECT request_id, user_id FROM kyc_requests WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'KYC request not found' });
    }

    const requestItem = rows[0];
    await pool.query('UPDATE kyc_requests SET status = ? WHERE id = ?', [status, id]);

    await logActivity({
      adminId,
      customerId: requestItem.user_id,
      action: 'ADMIN_UPDATE_STATUS',
      description: `Admin updated Application ${requestItem.request_id} status to ${status}`,
      ipAddress: ip
    });

    return res.json({ success: true, message: `Status updated to ${status}` });
  } catch (err) {
    console.error('Error updating KYC request status:', err);
    return res.status(500).json({ success: false, message: 'Server error updating status' });
  }
}

// GET /api/admin/activity-logs
// Returns entire security audit trail showing exact IP addresses
async function getAuditLogs(req, res) {
  try {
    const [logs] = await pool.query(
      `SELECT l.id, l.customer_id, l.admin_id, l.actor_type, l.action, l.description, l.ip_address, l.created_at,
              u.customer_number, a.username AS admin_username
       FROM activity_logs l
       LEFT JOIN users u ON l.customer_id = u.id
       LEFT JOIN admins a ON l.admin_id = a.id
       ORDER BY l.id DESC
       LIMIT 100`
    );

    return res.json({ success: true, logs });
  } catch (err) {
    console.error('Error fetching audit logs:', err);
    return res.status(500).json({ success: false, message: 'Server error fetching audit logs' });
  }
}

module.exports = {
  adminLogin,
  verifyAdminOtp,
  resendAdminOtp,
  getKycRequests,
  viewDocumentFile,
  downloadDocumentFile,
  logAdminAction,
  updateKycStatus,
  getAuditLogs
};
