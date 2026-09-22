// Aadhaar OTP provider integration. This module is intentionally server-only so
// the provider key never reaches the React application or the browser.
require('dotenv').config();

const GENERATE_OTP_URL = process.env.AADHAAR_GENERATE_OTP_URL || '';
const SUBMIT_OTP_URL = process.env.AADHAAR_SUBMIT_OTP_URL || '';
const PROVIDER_TIMEOUT_MS = 15000;

function providerHeaders(apiKey) {
  const keyHeader = process.env.AADHAAR_API_KEY_HEADER || 'apiKey';
  if (!apiKey || apiKey === 'your_aadhaar_api_key_here') {
    throw new Error('Aadhaar API is not configured. Add both Aadhaar API keys to backend/.env.');
  }

  return { 'Content-Type': 'application/json', [keyHeader]: apiKey };
}

async function readResponse(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || (body.code && Number(body.code) !== 200)) {
    const message = body.message || body.data?.status_message || body.data?.result?.message || `Aadhaar provider returned ${response.status}`;
    const error = new Error(message);
    error.providerStatus = response.status;
    throw error;
  }
  return body;
}

async function postToProvider(url, apiKey, body) {
  // A connection reset is usually a transient upstream/TLS interruption. Retry
  // once; provider-declared failures (for example, an invalid OTP) are never retried.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const signal = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: providerHeaders(apiKey),
        body: JSON.stringify(body),
        signal
      });
      return await readResponse(response);
    } catch (err) {
      const transient = err.name === 'TimeoutError' || err.name === 'AbortError' ||
        ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN'].includes(err.cause?.code);
      if (attempt === 0 && transient) continue;
      if (transient) throw new Error('Aadhaar provider is temporarily unavailable. Please try again in a few minutes.');
      throw err;
    }
  }
}

// POST { AADHAR_NO: "XXXXXXXXXXXX" } -> request_id
async function sendAadhaarOtpApi(aadhaarNumber) {
  const body = await postToProvider(
    GENERATE_OTP_URL,
    process.env.AADHAAR_GENERATE_OTP_API_KEY,
    { AADHAR_NO: aadhaarNumber }
  );
  const result = body.data?.result || body.result || body.data || {};
  const requestId = result.request_id;

  if (!requestId || result.otp_sent === false) {
    throw new Error(body.message || 'The Aadhaar provider did not return an OTP request ID.');
  }
  return { success: true, requestId, providerResult: result };
}

// POST { CLIENT_ID: "<request_id>", OTP: "123456" } -> verified Aadhaar profile
async function verifyAadhaarOtpApi(requestId, otp) {
  const body = await postToProvider(
    SUBMIT_OTP_URL,
    process.env.AADHAAR_SUBMIT_OTP_API_KEY,
    { CLIENT_ID: requestId, OTP: String(otp).trim() }
  );
  return { success: true, profileData: body.data || body.result || body };
}

module.exports = { sendAadhaarOtpApi, verifyAadhaarOtpApi };
