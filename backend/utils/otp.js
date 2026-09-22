// backend/utils/otp.js
// OTP generation + simulated delivery.
//
// NOTE: No real SMS gateway is connected in this project yet.
// generateOtp() creates a 6-digit code and sendOtp() currently just logs it
// to the backend console (and, in OTP_DEBUG_MODE, returns it in the API
// response so you can test the flow end-to-end without a real SMS account).
//
// To go live: replace the body of sendOtp() with a call to your SMS
// provider (e.g. MSG91, Twilio) and set OTP_DEBUG_MODE=false in .env.

require('dotenv').config();
const crypto = require('crypto');

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000)); // cryptographically secure 6 digits
}

function getOtpExpiry() {
  const minutes = parseInt(process.env.OTP_EXPIRY_MINUTES || '2', 10);
  return new Date(Date.now() + minutes * 60 * 1000);
}

async function sendOtp(mobileNumber, otp, purpose = 'LOGIN') {
  // Simulated SMS send - replace with real provider integration.
  console.log(`[SIMULATED SMS] OTP for ${purpose} sent to ${mobileNumber}: ${otp}`);
  return true;
}

module.exports = { generateOtp, getOtpExpiry, sendOtp };
