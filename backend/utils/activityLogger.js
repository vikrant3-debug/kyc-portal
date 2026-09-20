// backend/utils/activityLogger.js
// Central helper to write to the activity_logs table for audit compliance.

const pool = require('../config/db');

function formatClientIp(reqOrIp) {
  let ip = typeof reqOrIp === 'string' ? reqOrIp : (
    reqOrIp?.headers?.['x-forwarded-for'] ||
    reqOrIp?.socket?.remoteAddress ||
    reqOrIp?.ip ||
    '127.0.0.1'
  );

  if (typeof ip === 'string') {
    if (ip.includes(',')) {
      ip = ip.split(',')[0].trim();
    }
    if (ip === '::1' || ip === '127.0.0.1' || ip === '::ffff:127.0.0.1' || ip.includes('127.0.0.1')) {
      return '127.0.0.1 (Localhost / Office LAN)';
    }
    if (ip.startsWith('::ffff:')) {
      ip = ip.substring(7);
    }
  }
  return ip || '127.0.0.1 (Localhost / Office LAN)';
}

/**
 * @param {Object} opts
 * @param {number|null} opts.customerId
 * @param {number|null} opts.adminId
 * @param {string} opts.action - e.g. 'LOGIN', 'OTP_SENT', 'ADMIN_VIEW_DOCUMENT', 'ADMIN_DOWNLOAD_DOCUMENT', 'ADMIN_REVIEW_APPLICATION'
 * @param {string} opts.description
 * @param {string|Object} opts.ipAddress
 */
async function logActivity({ customerId = null, adminId = null, action, description = '', ipAddress = '' }) {
  try {
    const formattedIp = formatClientIp(ipAddress);
    const actorType = adminId ? 'ADMIN' : 'CUSTOMER';
    await pool.query(
      `INSERT INTO activity_logs (customer_id, admin_id, actor_type, action, description, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [customerId, adminId, actorType, action, description, formattedIp]
    );
  } catch (err) {
    // Logging must never break the main request flow
    console.error('Failed to write activity log:', err.message);
  }
}

module.exports = { logActivity, formatClientIp };


