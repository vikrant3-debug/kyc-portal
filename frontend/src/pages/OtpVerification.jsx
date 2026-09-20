// frontend/src/pages/OtpVerification.jsx
// STEP 2: OTP Verification page (full page version, not just the modal,
// so it also works as a standalone route with Verify / Resend / Cancel).

import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import Navbar from '../components/Navbar';
import OtpModal from '../components/OtpModal';
import { verifyLoginOtp, resendLoginOtp } from '../services/api';

export default function OtpVerification() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const maskedMobile = sessionStorage.getItem('kyc_masked_mobile');

  const handleVerify = async (otp) => {
    setError('');
    try {
      const res = await verifyLoginOtp(otp);
      sessionStorage.setItem('kyc_token', res.data.token); // upgrade to full-access token
      navigate('/verify-aadhaar');
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed');
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      const res = await resendLoginOtp();
      if (res.data.debugOtp) console.log('[DEV] Resent OTP:', res.data.debugOtp);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not resend OTP');
    }
  };

  const handleCancel = () => {
    sessionStorage.clear();
    navigate('/login');
  };

  return (
    <>
      <Navbar />
      <div className="center-page">
        <OtpModal
          title="Verify OTP"
          subtitle={maskedMobile ? `OTP sent to ${maskedMobile}` : 'OTP sent to your registered mobile number'}
          expirySeconds={120}
          onVerify={handleVerify}
          onResend={handleResend}
          onCancel={handleCancel}
          errorMessage={error}
        />
      </div>
    </>
  );
}
