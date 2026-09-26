// frontend/src/pages/Login.jsx
// STEP 1: Login page - Customer Number, Mobile Number, T&C Checkbox, Captcha

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Captcha from '../components/Captcha';
import { getCaptcha, login } from '../services/api';

export default function Login() {
  const navigate = useNavigate();
  const [customerNumber, setCustomerNumber] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaText, setCaptchaText] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadCaptcha = async () => {
    try {
      const res = await getCaptcha();
      setCaptchaText(res.data.captchaText);
      setCaptchaToken(res.data.captchaToken);
      setCaptchaInput('');
    } catch (e) {
      setError('Unable to load captcha. Please check your connection.');
    }
  };

  useEffect(() => { loadCaptcha(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!customerNumber || !mobileNumber || !captchaInput) {
      setError('Please fill in all required fields');
      return;
    }

    if (!/^\d{8}$/.test(customerNumber)) {
      setError('Customer ID must be exactly 8 digits');
      return;
    }

    if (mobileNumber.length !== 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }

    if (!termsAccepted) {
      setError('You must accept the Terms and Conditions to receive an OTP');
      return;
    }

    setLoading(true);
    try {
      const res = await login({ customerNumber, mobileNumber, captchaInput, captchaToken, termsAccepted });
      sessionStorage.setItem('kyc_token', res.data.preAuthToken);
      sessionStorage.setItem('kyc_masked_mobile', res.data.maskedMobile || '');
      if (res.data.debugOtp) {
        console.log('[DEV] Login OTP:', res.data.debugOtp);
      }
      navigate('/verify-otp');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please check your details and try again.');
      loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="center-page">
        <div className="card" style={{ maxWidth: 420 }}>
          <h1 className="title-lg">Customer Login</h1>
          <p className="subtitle">Access your KYC Update Portal securely</p>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Customer Number</label>
              <input
                className="form-input"
                type="text"
                inputMode="numeric"
                value={customerNumber}
                onChange={(e) => setCustomerNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="8-digit customer ID"
                maxLength={8}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Mobile Number</label>
              <input
                className="form-input"
                type="tel"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                maxLength={10}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Captcha</label>
              <Captcha captchaText={captchaText} onRefresh={loadCaptcha} />
              <input
                className="form-input"
                type="text"
                value={captchaInput}
                onChange={(e) => setCaptchaInput(e.target.value)}
                placeholder="Enter the code shown above"
                autoComplete="off"
              />
            </div>

            <div className="form-group" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 12 }}>
              <input
                type="checkbox"
                id="terms"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                style={{ width: 18, height: 18, marginTop: 2, cursor: 'pointer' }}
              />
              <label htmlFor="terms" style={{ fontSize: 13, color: 'var(--text-dark)', cursor: 'pointer', lineHeight: '1.4' }}>
                I accept the <strong>Terms &amp; Conditions</strong> and consent to receive a One-Time Password (OTP) on the mobile number entered above for authentication.
              </label>
            </div>

            {error && <p className="error-text">{error}</p>}

            <button type="submit" className="btn btn-primary" disabled={loading || !termsAccepted} style={{ marginTop: 12 }}>
              {loading ? 'Sending OTP...' : 'Get OTP'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
