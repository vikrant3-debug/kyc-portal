// frontend/src/pages/PanVerification.jsx
// Dedicated PAN Verification step after Address Verification.
// User enters 10-character PAN number, requests OTP, verifies in modal,
// and proceeds to document upload.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import OtpModal from '../components/OtpModal';
import { requestPanVerification, confirmPanVerification } from '../services/api';

export default function PanVerification() {
  const navigate = useNavigate();
  const [panNumber, setPanNumber] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [maskedMobile, setMaskedMobile] = useState('');
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem('verified_pan_number');
    if (saved) {
      setPanNumber(saved);
      setIsVerified(true);
    }
  }, []);

  const handlePanChange = (e) => {
    setError('');
    const val = e.target.value.toUpperCase();
    if (val.length <= 10) {
      setPanNumber(val);
    }
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');

    if (!panNumber || panNumber.length !== 10) {
      setError('Please enter a valid 10-character PAN Number (e.g. ABCDE1234F)');
      return;
    }

    setLoading(true);
    try {
      const res = await requestPanVerification(panNumber);
      setMaskedMobile(res.data.maskedMobile || '');
      if (res.data.debugOtp) console.log('[DEV] PAN OTP:', res.data.debugOtp);
      setIsOtpSent(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send OTP for PAN verification');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (otp) => {
    setOtpError('');
    try {
      await confirmPanVerification(panNumber, otp);
      setIsVerified(true);
      setIsOtpSent(false);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'OTP verification failed');
    }
  };

  const handleResendOtp = async () => {
    setOtpError('');
    try {
      const res = await requestPanVerification(panNumber);
      if (res.data.debugOtp) console.log('[DEV] Resent PAN OTP:', res.data.debugOtp);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Could not resend OTP');
    }
  };

  const handleContinue = () => {
    sessionStorage.setItem('verified_pan_number', panNumber);
    navigate('/aadhaar-pan-link');
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={3} />
        <div className="card" style={{ maxWidth: 500, margin: '0 auto' }}>
          <h1 className="title-lg">PAN Card Verification</h1>
          <p className="subtitle">
            Enter your 10-character Permanent Account Number (PAN) to receive an authentication OTP.
          </p>

          <form onSubmit={handleSendOtp}>
            <div className="form-group">
              <label className="form-label">PAN Number</label>
              <div className="input-row">
                <input
                  className="form-input"
                  type="text"
                  value={panNumber}
                  onChange={handlePanChange}
                  maxLength={10}
                  disabled={isVerified || loading}
                  placeholder="e.g. ABCDE1234F"
                  autoComplete="off"
                  style={{ textTransform: 'uppercase' }}
                />
                {isVerified ? (
                  <span className="badge-verified">✓ Verified</span>
                ) : (
                  <button
                    type="submit"
                    className="btn-outline-small"
                    disabled={loading || panNumber.length !== 10}
                  >
                    {loading ? 'Sending...' : 'Send OTP'}
                  </button>
                )}
              </div>
            </div>

            {error && <p className="error-text">{error}</p>}

            {isVerified && (
              <div className="card-grey" style={{ marginTop: 16, backgroundColor: '#E8F5E9', borderColor: '#81C784' }}>
                <p style={{ margin: 0, color: '#2E7D32', fontWeight: 600, fontSize: 14 }}>
                  ✓ PAN Card authenticated successfully. Click Continue to proceed to Aadhaar–PAN linkage verification.
                </p>
              </div>
            )}

          <div className="btn-row" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/address-verification')}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isVerified}
              onClick={handleContinue}
            >
              Continue to Linkage Status
            </button>
          </div>
          </form>
        </div>
      </div>

      {isOtpSent && (
        <OtpModal
          title="PAN Verification OTP"
          subtitle={maskedMobile ? `OTP sent to mobile ${maskedMobile}` : 'OTP sent to mobile linked with PAN'}
          expirySeconds={120}
          onVerify={handleVerifyOtp}
          onResend={handleResendOtp}
          onCancel={() => setIsOtpSent(false)}
          errorMessage={otpError}
        />
      )}
    </>
  );
}
