// backend/routes/activityLogRoutes.js

const express = require('express');
const router = express.Router();
const { getActivityLogs } = require('../controllers/activityLogController');
const { authMiddleware } = require('../middleware/auth');

router.get('/activity-logs', authMiddleware, getActivityLogs);

module.exports = router;
