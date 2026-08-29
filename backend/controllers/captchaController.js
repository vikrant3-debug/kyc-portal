// backend/controllers/captchaController.js
// Very simple text-based captcha (no external image library dependency,
// keeping this project's dependency list small per the "avoid unnecessary
// libraries" requirement). Generates a short random string, signs the
// answer into a short-lived JWT so the server stays stateless, and returns
// both to the client. The frontend renders the text on a distorted canvas.

const jwt = require('jsonwebtoken');
require('dotenv').config();

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no confusing chars like 0/O, 1/I

function generateCaptchaText(length = 5) {
  let text = '';
  for (let i = 0; i < length; i++) {
    text += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  }
  return text;
}

// GET /captcha
function getCaptcha(req, res) {
  const text = generateCaptchaText();

  const captchaToken = jwt.sign({ answer: text }, process.env.JWT_SECRET, { expiresIn: '5m' });

  return res.json({ success: true, captchaText: text, captchaToken });
}

module.exports = { getCaptcha };
