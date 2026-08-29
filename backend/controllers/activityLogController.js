// backend/controllers/activityLogController.js
// GET /activity-logs -> returns the authenticated customer's own activity log

const pool = require('../config/db');

async function getActivityLogs(req, res) {
  const { customerId } = req.user;

  try {
    const [rows] = await pool.query(
      `SELECT action, description, ip_address, created_at
       FROM activity_logs
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 100`,
      [customerId]
    );

    return res.json({ success: true, logs: rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error fetching activity logs' });
  }
}

module.exports = { getActivityLogs };
