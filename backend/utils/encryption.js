// backend/utils/encryption.js
// AES-256-CBC encryption/decryption helpers for sensitive customer data.
// The key comes from .env (AES_SECRET_KEY) and must be 32 bytes long.

const crypto = require('crypto');
require('dotenv').config();

const ALGORITHM = 'aes-256-cbc';
const RAW_KEY = process.env.AES_SECRET_KEY || '';

// Derive a consistent 32-byte key regardless of the exact length typed in .env
const KEY = crypto.createHash('sha256').update(String(RAW_KEY)).digest();

function encrypt(text) {
  if (text === null || text === undefined) return null;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(String(text), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  // Store iv alongside ciphertext (iv:cipherText) so we can decrypt later
  return `${iv.toString('hex')}:${encrypted}`;
}

function decrypt(payload) {
  if (!payload) return null;
  const [ivHex, encryptedHex] = payload.split(':');
  if (!ivHex || !encryptedHex) return null;
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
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
