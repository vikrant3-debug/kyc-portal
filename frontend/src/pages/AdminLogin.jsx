// frontend/src/pages/AdminLogin.jsx
// Admin authentication page with Username, Password, and Mobile OTP modal.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import OtpModal from '../components/OtpModal';
import { adminLogin, verifyAdminOtp, resendAdminOtp } from '../services/api';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [maskedMobile, setMaskedMobile] = useState('');
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username || !password) {
      setError('Please enter both username and password');
      return;
    }

    setLoading(true);
    try {
      const res = await adminLogin(username, password);
      sessionStorage.setItem('admin_pre_auth_token', res.data.adminPreAuthToken);
      sessionStorage.setItem('admin_token', res.data.adminPreAuthToken); // transient for OTP route
      setMaskedMobile(res.data.maskedMobile || '');
      if (res.data.debugOtp) console.log('[DEV] Admin Login OTP:', res.data.debugOtp);
      setShowOtpModal(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Admin login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (otp) => {
    setOtpError('');
    try {
      const res = await verifyAdminOtp(otp);
      sessionStorage.removeItem('admin_pre_auth_token');
      sessionStorage.setItem('admin_token', res.data.token);
      sessionStorage.setItem('admin_username', res.data.username);
      setShowOtpModal(false);
      navigate('/admin/dashboard');
    } catch (err) {
      setOtpError(err.response?.data?.message || 'OTP verification failed');
    }
  };

  const handleResendOtp = async () => {
    setOtpError('');
    try {
      const res = await resendAdminOtp();
      if (res.data.debugOtp) console.log('[DEV] Admin Resent OTP:', res.data.debugOtp);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Could not resend OTP');
    }
  };

  return (
    <>
      <Navbar />
      <div className="center-page">
        <div className="card" style={{ maxWidth: 400 }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <span style={{
              background: '#2D5F9E', color: '#fff', fontSize: 11, fontWeight: 700,
              padding: '4px 10px', borderRadius: 12, letterSpacing: '0.5px'
            }}>
              ADMIN PORTAL
            </span>
          </div>

          <h1 className="title-lg" style={{ textAlign: 'center', marginBottom: 20 }}>Admin Sign In</h1>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Admin Username</label>
              <input
                className="form-input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter admin username"
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                className="form-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
              />
            </div>

            {error && <p className="error-text">{error}</p>}

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: 12 }}>
              {loading ? 'Authenticating...' : 'Sign In with Mobile OTP'}
            </button>
          </form>
        </div>
      </div>

      {showOtpModal && (
        <OtpModal
          title="Admin Verification OTP"
          subtitle={`OTP sent to registered admin mobile ${maskedMobile}`}
          expirySeconds={120}
          onVerify={handleVerifyOtp}
          onResend={handleResendOtp}
          onCancel={() => setShowOtpModal(false)}
          errorMessage={otpError}
        />
      )}
    </>
  );
}
