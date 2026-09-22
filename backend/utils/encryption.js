// backend/utils/encryption.js
// AES-256-GCM encryption/decryption helpers for sensitive customer data.
// Existing CBC values remain readable to allow a safe rollout.

const crypto = require('crypto');
require('dotenv').config();

const ALGORITHM = 'aes-256-gcm';
const RAW_KEY = process.env.AES_SECRET_KEY || '';

// Derive a consistent 32-byte key regardless of the exact length typed in .env
const KEY = crypto.createHash('sha256').update(String(RAW_KEY)).digest();

function encrypt(text) {
  if (text === null || text === undefined) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(String(text), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `v2:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted}`;
}

function decrypt(payload) {
  if (!payload) return null;
  const parts = String(payload).split(':');
  try {
    if (parts[0] === 'v2') {
      const [, ivHex, tagHex, encryptedHex] = parts;
      if (!ivHex || !tagHex || !encryptedHex) return null;
      const decipher = crypto.createDecipheriv(ALGORITHM, KEY, Buffer.from(ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      return decipher.update(encryptedHex, 'hex', 'utf8') + decipher.final('utf8');
    }
    // Legacy AES-CBC payload: iv:ciphertext. Keep only for migration reads.
    const [ivHex, encryptedHex] = parts;
    if (!ivHex || !encryptedHex) return null;
    const decipher = crypto.createDecipheriv('aes-256-cbc', KEY, Buffer.from(ivHex, 'hex'));
    return decipher.update(encryptedHex, 'hex', 'utf8') + decipher.final('utf8');
  } catch {
    return null;
  }
}

// Masks a decrypted value for admin views, e.g. PAN "ABCDE1234F" -> "ABCXXXXX4F"
function maskValue(value, visibleStart = 2, visibleEnd = 2) {
  if (!value) return '';
  const str = String(value);
  if (str.length <= visibleStart + visibleEnd) return 'X'.repeat(str.length);
  const start = str.slice(0, visibleStart);
  const end = str.slice(-visibleEnd);
  const masked = 'X'.repeat(str.length - visibleStart - visibleEnd);
  return `${start}${masked}${end}`;
}

module.exports = { encrypt, decrypt, maskValue };
