// backend/controllers/captchaController.js
// The answer is deliberately retained server-side. A signed JWT is not a
// suitable CAPTCHA secret because JWT payloads are readable by the browser.
const crypto = require('crypto');

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no confusing chars like 0/O, 1/I
const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const challenges = new Map();

function generateCaptchaText(length = 5) {
  let text = '';
  for (let i = 0; i < length; i++) {
    text += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  }
  return text;
}

function purgeExpiredChallenges(now = Date.now()) {
  for (const [id, challenge] of challenges) {
    if (challenge.expiresAt <= now) challenges.delete(id);
  }
}

// GET /captcha
function getCaptcha(req, res) {
  purgeExpiredChallenges();
  const text = generateCaptchaText();
  const captchaToken = crypto.randomUUID();
  challenges.set(captchaToken, { answer: text, expiresAt: Date.now() + CAPTCHA_TTL_MS });

  return res.json({ success: true, captchaText: text, captchaToken });
}

function verifyCaptcha(captchaToken, captchaInput) {
  purgeExpiredChallenges();
  const challenge = challenges.get(captchaToken);
  // CAPTCHA challenges are one-use, whether the answer is right or wrong.
  challenges.delete(captchaToken);
  if (!challenge) return false;
  const expected = Buffer.from(challenge.answer.toUpperCase());
  const supplied = Buffer.from(String(captchaInput || '').trim().toUpperCase());
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}

module.exports = { getCaptcha, verifyCaptcha };
