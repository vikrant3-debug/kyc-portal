// backend/utils/activityLogger.js
// Central helper to write to the activity_logs table for audit compliance.

const pool = require('../config/db');

/**
 * @param {Object} opts
 * @param {number|null} opts.customerId
 * @param {number|null} opts.adminId
 * @param {string} opts.action - e.g. 'LOGIN', 'OTP_SENT', 'ADMIN_VIEW_DOCUMENT'
 * @param {string} opts.description
 * @param {string} opts.ipAddress
 */
async function logActivity({ customerId = null, adminId = null, action, description = '', ipAddress = '' }) {
  try {
    await pool.query(
      `INSERT INTO activity_logs (customer_id, admin_id, action, description, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [customerId, adminId, action, description, ipAddress]
    );
  } catch (err) {
    // Logging must never break the main request flow
    console.error('Failed to write activity log:', err.message);
  }
}

module.exports = { logActivity };

