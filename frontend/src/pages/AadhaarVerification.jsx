// frontend/src/pages/AadhaarVerification.jsx
// Dedicated Aadhaar Verification step right after Customer Login OTP.
// User enters 12-digit Aadhaar card number, requests OTP, verifies code in modal,
// and proceeds to document upload upon successful verification.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import OtpModal from '../components/OtpModal';
import { requestAadhaarVerification, confirmAadhaarVerification, getVerifiedAadhaarProfile } from '../services/api';

// The provider returns gender as a single letter (M/F); show it in full.
function genderLabel(gender) {
  if (gender === 'M') return 'Male';
  if (gender === 'F') return 'Female';
  return gender || '';
}

// Flatten the provider's structured Aadhaar address into display lines.
function addressLines(address) {
  if (!address) return [];
  return [
    address.house,
    address.loc,
    address.street,
    address.landmark,
    address.vtc,
    address.subdist,
    address.dist,
    address.state,
    address.zip || address.pc,
    address.country
  ].filter(Boolean);
}

function Field({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontWeight: 600, color: 'var(--text-dark)', wordBreak: 'break-word' }}>{value || '—'}</div>
    </div>
  );
}

export default function AadhaarVerification() {
  const navigate = useNavigate();
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [profile, setProfile] = useState(null);
  const [maskedMobile, setMaskedMobile] = useState('');
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem('verified_aadhaar_number');
    if (saved) {
      setAadhaarNumber(saved);
      setIsVerified(true);

      // Show the stored profile immediately, then refresh it from the server
      // so the photo (not kept in sessionStorage) is available again too.
      try {
        const stored = JSON.parse(sessionStorage.getItem('verified_aadhaar_profile') || 'null');
        if (stored) setProfile(stored);
      } catch {}
      getVerifiedAadhaarProfile()
        .then((res) => {
          const fullProfile = res.data.profile || null;
          if (!fullProfile) return;
          setProfile(fullProfile);
          const { profile_image, ...profileWithoutImage } = fullProfile;
          sessionStorage.setItem('verified_aadhaar_profile', JSON.stringify(profileWithoutImage));
        })
        .catch(() => {}); // fall back to whatever is already displayed
    }
  }, []);

  const handleAadhaarChange = (e) => {
    setError('');
    const raw = e.target.value.replace(/\D/g, '');
    if (raw.length <= 12) {
      setAadhaarNumber(raw);
    }
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');

    if (!aadhaarNumber || aadhaarNumber.length !== 12) {
      setError('Please enter a valid 12-digit Aadhaar Card Number');
      return;
    }

    setLoading(true);
    try {
      const response = await requestAadhaarVerification(aadhaarNumber);
      setMaskedMobile(response.data.maskedMobile || '');
      if (response.data.debugOtp) console.log('[DEV] Aadhaar OTP:', response.data.debugOtp);
      setIsOtpSent(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send OTP for Aadhaar verification');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (otp) => {
    setOtpError('');
    try {
      const res = await confirmAadhaarVerification(aadhaarNumber, otp);
      setProfile(res.data.profile || null);
      // Keep the small, non-image part available while the customer progresses.
      // The complete provider response (including the photo) is encrypted and retained on the backend.
      const { profile_image, ...profileWithoutImage } = res.data.profile || {};
      sessionStorage.setItem('verified_aadhaar_profile', JSON.stringify(profileWithoutImage));
      setIsVerified(true);
      setIsOtpSent(false);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'OTP verification failed');
    }
  };

  const handleResendOtp = async () => {
    setOtpError('');
    try {
      await requestAadhaarVerification(aadhaarNumber);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Could not resend OTP');
    }
  };

  const handleContinue = () => {
    sessionStorage.setItem('verified_aadhaar_number', aadhaarNumber);
    navigate('/address-verification');
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={1} />
        <div className="card" style={{ maxWidth: 500, margin: '0 auto' }}>
          <h1 className="title-lg">Aadhaar Card Verification</h1>
          <p className="subtitle">
            Enter your 12-digit Aadhaar Card number below. The OTP will be sent by the Aadhaar provider to the mobile number linked with it.
          </p>

          <form onSubmit={handleSendOtp}>
            <div className="form-group">
              <label className="form-label">Aadhaar Card Number</label>
              <div className="input-row">
                <input
                  className="form-input"
                  type="text"
                  value={aadhaarNumber}
                  onChange={handleAadhaarChange}
                  maxLength={12}
                  disabled={isVerified || loading}
                  placeholder="Enter 12-digit Aadhaar card number"
                  autoComplete="off"
                />
                {isVerified ? (
                  <span className="badge-verified">✓ Verified</span>
                ) : (
                  <button
                    type="submit"
                    className="btn-outline-small"
                    disabled={loading || aadhaarNumber.length !== 12}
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
                  ✓ Aadhaar Card authenticated successfully. Click Continue to proceed to address verification.
                </p>
              </div>
            )}

            {isVerified && profile && (
              <div className="card-grey" style={{ marginTop: 16 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15, color: '#244D86' }}>Verified Aadhaar Details</h3>
                <div style={{ display: 'flex', gap: 16 }}>
                  {profile.profile_image ? (
                    <img
                      src={profile.profile_image}
                      alt="Aadhaar photo"
                      style={{ width: 84, height: 104, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border-grey)', flexShrink: 0 }}
                    />
                  ) : (
                    <div
                      style={{ width: 84, height: 104, borderRadius: 10, border: '1px solid var(--border-grey)', background: '#EAF1FB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, fontWeight: 700, color: '#244D86', flexShrink: 0 }}
                    >
                      {(profile.full_name || '?').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                    <Field label="Name" value={profile.full_name} />
                    <Field label="Date of Birth" value={profile.dob} />
                    <Field label="Gender" value={genderLabel(profile.gender)} />
                  </div>
                </div>
                <div style={{ borderTop: '1px solid var(--border-grey)', marginTop: 12, paddingTop: 10 }}>
                  <Field label="Address (as per Aadhaar)" value={addressLines(profile.address).join(', ')} />
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              disabled={!isVerified}
              onClick={handleContinue}
              style={{ marginTop: 24 }}
            >
              Continue to Address Verification
            </button>
          </form>
        </div>
      </div>

      {isOtpSent && (
        <OtpModal
          title="Aadhaar Verification OTP"
          subtitle={maskedMobile ? `OTP sent to mobile ${maskedMobile}` : 'OTP sent to mobile linked with Aadhaar'}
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
