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
const { verifyCaptcha } = require('./captchaController');
require('dotenv').config();

// POST /api/admin/login
// Body: { username, password, captchaInput, captchaToken }
async function adminLogin(req, res) {
  const { username, password, captchaInput, captchaToken } = req.body;
  const ip = req.ip;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password are required' });
  }

  // CAPTCHA is checked before any credential lookup so automated attempts are
  // rejected without revealing whether the submitted credentials are valid.
  if (!captchaInput || !captchaToken) {
    return res.status(400).json({ success: false, message: 'Please enter the captcha code shown' });
  }
  if (!verifyCaptcha(captchaToken, captchaInput)) {
    return res.status(400).json({ success: false, message: 'Incorrect or expired captcha. Please try again.' });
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
      { adminId: admin.id, username: admin.username, role: 'ADMIN', adminRole: admin.admin_role || 'KYC_ADMIN', otpVerified: false },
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
      { adminId: admin.id, username: admin.username, role: 'ADMIN', adminRole: admin.admin_role || 'KYC_ADMIN', otpVerified: true },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
    );

    await logActivity({ adminId: admin.id, action: 'ADMIN_LOGIN_SUCCESS', description: `Admin session authenticated from IP: ${ip}`, ipAddress: ip });

    return res.json({
      success: true,
      message: 'Admin authenticated successfully',
      token: adminAccessToken,
      username: admin.username,
      adminRole: admin.admin_role || 'KYC_ADMIN'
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
// Returns the LATEST 50 applications, optionally bounded by a submitted-date
// range (?fromDate=&toDate=, YYYY-MM-DD, max span 30 days) so large archives
// are browsed instead of dumped.
const KYC_LIST_LIMIT = 50;
const KYC_LIST_MAX_RANGE_DAYS = 30;

async function getKycRequests(req, res) {
  const { adminId } = req.admin;
  const ip = req.ip;
  const { fromDate, toDate } = req.query;

  // Validate the optional date window before touching the database.
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  let rangeStart = null;
  let rangeEnd = null;
  if (fromDate && DATE_RE.test(fromDate)) rangeStart = `${fromDate} 00:00:00`;
  if (toDate && DATE_RE.test(toDate)) rangeEnd = `${toDate} 23:59:59`;
  if ((fromDate && !rangeStart) || (toDate && !rangeEnd)) {
    return res.status(400).json({ success: false, message: 'Invalid date format, expected YYYY-MM-DD' });
  }
  if (rangeStart && rangeEnd) {
    const spanDays = (new Date(rangeEnd) - new Date(rangeStart)) / (24 * 60 * 60 * 1000);
    if (spanDays < 0) {
      return res.status(400).json({ success: false, message: 'From date must be on or before the To date' });
    }
    if (spanDays > KYC_LIST_MAX_RANGE_DAYS) {
      return res.status(400).json({ success: false, message: 'Date range cannot exceed 30 days' });
    }
  }

  const where = [];
  const params = [];
  if (rangeStart) { where.push('r.submitted_at >= ?'); params.push(rangeStart); }
  if (rangeEnd) { where.push('r.submitted_at <= ?'); params.push(rangeEnd); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  try {
    const [requests] = await pool.query(
      `SELECT r.id, r.request_id, r.user_id, r.status, r.rejection_reason, r.declaration_accepted, r.submitted_at,
              u.customer_number, u.registered_mobile
       FROM kyc_requests r
       JOIN users u ON r.user_id = u.id
       ${whereSql}
       ORDER BY r.submitted_at DESC
       LIMIT ${KYC_LIST_LIMIT}`,
      params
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
          // Full values are shown in the review popup so the admin can verify
          // digits against the uploaded document images before approving.
          panNumber: rawPan,
          aadhaarNumber: rawAadhaar,
          mobileNumber: rawMobile,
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
          mobileNumber: reqItem.registered_mobile,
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
        rejectionReason: reqItem.rejection_reason || null,
        declarationAccepted: !!reqItem.declaration_accepted,
        submittedAt: reqItem.submitted_at,
        customerDetails,
        documents: docRows
      });
    }

    // Clean retrieval without redundant polling log clutter
    return res.json({
      success: true,
      requests: fullRequests,
      limitedTo: KYC_LIST_LIMIT,
      fromDate: rangeStart ? rangeStart.slice(0, 10) : null,
      toDate: rangeEnd ? rangeEnd.slice(0, 10) : null
    });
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
const REJECTION_REASONS = ['INVALID_DOCUMENT', 'INVALID_CUSTOMER'];

async function updateKycStatus(req, res) {
  const { adminId } = req.admin;
  const { id } = req.params;
  const { status, rejectionReason } = req.body;
  const ip = req.ip;

  const validStatuses = ['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status value' });
  }

  // A rejection must always carry one of the fixed reasons; other transitions
  // must not carry a stale reason from a previous rejection.
  if (status === 'REJECTED') {
    if (!rejectionReason || !REJECTION_REASONS.includes(rejectionReason)) {
      return res.status(400).json({ success: false, message: 'Please select a rejection reason (Invalid document or Invalid customer)' });
    }
  }

  try {
    const [rows] = await pool.query('SELECT request_id, user_id FROM kyc_requests WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'KYC request not found' });
    }

    const requestItem = rows[0];
    const reasonValue = status === 'REJECTED' ? rejectionReason : null;
    await pool.query('UPDATE kyc_requests SET status = ?, rejection_reason = ? WHERE id = ?', [status, reasonValue, id]);

    await logActivity({
      adminId,
      customerId: requestItem.user_id,
      action: 'ADMIN_UPDATE_STATUS',
      description: `Admin updated Application ${requestItem.request_id} status to ${status}` +
        (status === 'REJECTED' ? ` (Reason: ${rejectionReason})` : ''),
      ipAddress: ip
    });

    return res.json({ success: true, message: `Status updated to ${status}` });
  } catch (err) {
    console.error('Error updating KYC request status:', err);
    return res.status(500).json({ success: false, message: 'Server error updating status' });
  }
}

// GET /api/admin/activity-logs
// Server-side pagination + filters (date range, action type) so the browser
// never loads the whole audit trail at once.
// SUPER_ADMIN sees every log; KYC_ADMIN sees only their own audit trail.
// Query params: page, pageSize (10-100), fromDate, toDate (YYYY-MM-DD), action (ALL|VIEW|DOWNLOAD|REVIEW|STATUS|AUTH)
async function getAuditLogs(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(10, parseInt(req.query.pageSize, 10) || 20));
  const { fromDate, toDate, action } = req.query;

  const where = [];
  const params = [];

  // Role scoping: a KYC admin is limited to actions performed by their own account.
  if (req.admin.adminRole !== 'SUPER_ADMIN') {
    where.push('l.admin_id = ?');
    params.push(req.admin.adminId);
  }

  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    where.push('l.created_at >= ?');
    params.push(`${fromDate} 00:00:00`);
  }
  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    where.push('l.created_at <= ?');
    params.push(`${toDate} 23:59:59`);
  }

  switch (action) {
    case 'VIEW':
      where.push('l.action = ?');
      params.push('ADMIN_VIEW_DOCUMENT');
      break;
    case 'DOWNLOAD':
      where.push('l.action = ?');
      params.push('ADMIN_DOWNLOAD_DOCUMENT');
      break;
    case 'REVIEW':
      where.push('l.action = ?');
      params.push('ADMIN_REVIEW_APPLICATION');
      break;
    case 'STATUS':
      where.push('l.action = ?');
      params.push('ADMIN_UPDATE_STATUS');
      break;
    case 'AUTH':
      where.push('(l.action LIKE ? OR l.action LIKE ?)');
      params.push('%LOGIN%', '%OTP%');
      break;
    default:
      break; // ALL
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  try {
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM activity_logs l ${whereSql}`,
      params
    );

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const [logs] = await pool.query(
      `SELECT l.id, l.customer_id, l.admin_id, l.actor_type, l.action, l.description, l.ip_address, l.created_at,
              u.customer_number, a.username AS admin_username
       FROM activity_logs l
       LEFT JOIN users u ON l.customer_id = u.id
       LEFT JOIN admins a ON l.admin_id = a.id
       ${whereSql}
       ORDER BY l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return res.json({ success: true, logs, total, page: safePage, pageSize, totalPages, scope: req.admin.adminRole === 'SUPER_ADMIN' ? 'ALL' : 'OWN' });
  } catch (err) {
    console.error('Error fetching audit logs:', err);
    return res.status(500).json({ success: false, message: 'Server error fetching audit logs' });
  }
}

// GET /api/admin/users   (SUPER_ADMIN only)
// Lists all admin users with their role and active status.
async function getAdminUsers(req, res) {
  try {
    const [admins] = await pool.query(
      `SELECT id, username, full_name, mobile_number, admin_role, is_active, created_at
       FROM admins ORDER BY id ASC`
    );
    return res.json({ success: true, admins });
  } catch (err) {
    console.error('Error listing admin users:', err);
    return res.status(500).json({ success: false, message: 'Server error listing admin users' });
  }
}

// POST /api/admin/users   (SUPER_ADMIN only)
// Body: { username, password, fullName, mobileNumber, role }
// Creates a new KYC admin (or super admin) who then logs in through the same
// username + password + mobile OTP flow as any other admin.
async function createAdminUser(req, res) {
  const { adminId } = req.admin;
  const ip = req.ip;
  const { username, password, fullName, mobileNumber, role } = req.body;

  if (!username || !password || !mobileNumber) {
    return res.status(400).json({ success: false, message: 'Username, password and mobile number are required' });
  }
  if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(String(username).trim())) {
    return res.status(400).json({ success: false, message: 'Username must be 3-50 characters (letters, numbers, dot, dash, underscore)' });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
  }
  if (!/^\d{10}$/.test(String(mobileNumber).trim())) {
    return res.status(400).json({ success: false, message: 'Mobile number must be exactly 10 digits' });
  }
  const normalizedRole = role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'KYC_ADMIN';

  try {
    const passwordHash = await bcrypt.hash(String(password), 10);
    await pool.query(
      `INSERT INTO admins (username, password_hash, mobile_number, full_name, admin_role)
       VALUES (?, ?, ?, ?, ?)`,
      [String(username).trim(), passwordHash, String(mobileNumber).trim(), fullName ? String(fullName).trim() : null, normalizedRole]
    );

    await logActivity({
      adminId,
      action: 'ADMIN_USER_CREATED',
      description: `Admin user '${String(username).trim()}' created with role ${normalizedRole}`,
      ipAddress: ip
    });

    return res.status(201).json({ success: true, message: `Admin user '${String(username).trim()}' created with role ${normalizedRole}` });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'That username is already taken' });
    }
    console.error('Error creating admin user:', err);
    return res.status(500).json({ success: false, message: 'Server error creating admin user' });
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
  getAuditLogs,
  getAdminUsers,
  createAdminUser
};
