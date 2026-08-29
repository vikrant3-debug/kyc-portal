// frontend/src/components/OtpModal.jsx
// Reusable OTP entry popup. Used for login OTP, PAN verification OTP,
// and Aadhaar verification OTP (STEP 2 and STEP 3 flows).

import { useEffect, useRef, useState } from 'react';

const OTP_LENGTH = 6;

export default function OtpModal({
  title = 'Verify OTP',
  subtitle,
  expirySeconds = 120,
  onVerify,      // (otpString) => Promise
  onResend,      // () => Promise
  onCancel,
  errorMessage
}) {
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [secondsLeft, setSecondsLeft] = useState(expirySeconds);
  const [submitting, setSubmitting] = useState(false);
  const inputRefs = useRef([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleChange = (idx, value) => {
    if (!/^\d?$/.test(value)) return;
    const next = [...digits];
    next[idx] = value;
    setDigits(next);
    if (value && idx < OTP_LENGTH - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const otp = digits.join('');
    if (otp.length !== OTP_LENGTH) return;
    setSubmitting(true);
    try {
      await onVerify(otp);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setDigits(Array(OTP_LENGTH).fill(''));
    setSecondsLeft(expirySeconds);
    await onResend();
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="modal-overlay">
      <div className="modal-box">
        <h3 className="title-lg" style={{ fontSize: 18 }}>{title}</h3>
        {subtitle && <p className="subtitle">{subtitle}</p>}

        <div className="otp-input-boxes">
          {digits.map((d, idx) => (
            <input
              key={idx}
              ref={(el) => (inputRefs.current[idx] = el)}
              className="otp-box"
              inputMode="numeric"
              maxLength={1}
              value={d}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
            />
          ))}
        </div>

        {errorMessage && <p className="error-text">{errorMessage}</p>}

        <p className="otp-timer">
          {secondsLeft > 0 ? `OTP expires in ${mm}:${ss}` : 'OTP expired'}
        </p>

        <button
          className="otp-resend"
          disabled={secondsLeft > 0}
          onClick={handleResend}
        >
          Resend OTP
        </button>

        <div className="btn-row">
          <button className="btn btn-outline" onClick={onCancel}>Cancel</button>
          <button
            className="btn btn-primary"
            disabled={digits.join('').length !== OTP_LENGTH || submitting || secondsLeft <= 0}
            onClick={handleVerify}
          >
            {submitting ? 'Verifying...' : 'Verify OTP'}
          </button>
        </div>
      </div>
    </div>
  );
}
