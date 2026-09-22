// PAN verification provider integration. This module is server-only: the API
// key must never be bundled into React or sent to the browser.
require('dotenv').config();

const PAN_VERIFY_URL = process.env.PAN_VERIFY_URL;

function headers() {
  const apiKey = process.env.PAN_API_KEY;
  const keyHeader = process.env.PAN_API_KEY_HEADER || 'apiKey';
  if (!PAN_VERIFY_URL || !apiKey || apiKey === 'paste_pan_api_key_here') {
    throw new Error('PAN API is not configured. Add PAN_VERIFY_URL and PAN_API_KEY to backend/.env.');
  }
  return { 'Content-Type': 'application/json', [keyHeader]: apiKey };
}

async function verifyPanApi(panNumber) {
  const response = await fetch(PAN_VERIFY_URL, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ PAN_NO: panNumber })
  });
  const body = await response.json().catch(() => ({}));
  const data = body.data || {};
  if (!response.ok || String(body.code) !== '200') {
    throw new Error(body.message || `PAN provider returned ${response.status}`);
  }
  if (String(data.number || '').toUpperCase() !== panNumber) {
    throw new Error('PAN provider response did not match the submitted PAN number.');
  }
  if (String(data.panStatus || '').toLowerCase() !== 'valid') {
    throw new Error('This PAN is not valid according to the PAN provider.');
  }
  return data;
}

module.exports = { verifyPanApi };
