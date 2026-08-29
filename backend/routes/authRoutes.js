// backend/routes/authRoutes.js

const express = require('express');
const router = express.Router();
const { login, verifyLoginOtp, resendLoginOtp } = require('../controllers/authController');
const { getCaptcha } = require('../controllers/captchaController');
const { authMiddleware } = require('../middleware/auth');

router.get('/captcha', getCaptcha);
router.post('/login', login);
router.post('/verify-login-otp', authMiddleware, verifyLoginOtp);
router.post('/resend-login-otp', authMiddleware, resendLoginOtp);

module.exports = router;
