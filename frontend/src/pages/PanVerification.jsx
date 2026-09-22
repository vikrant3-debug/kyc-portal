// frontend/src/pages/PanVerification.jsx
// Dedicated PAN Verification step after Address Verification.
// User enters 10-character PAN number, requests OTP, verifies in modal,
// and proceeds to document upload.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { requestPanVerification } from '../services/api';

export default function PanVerification() {
  const navigate = useNavigate();
  const [panNumber, setPanNumber] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePanChange = (e) => {
    setError('');
    const val = e.target.value.toUpperCase();
    if (val.length <= 10) {
      setPanNumber(val);
    }
  };

  const handleVerifyPan = async (e) => {
    if (e) e.preventDefault();
    setError('');

    if (!panNumber || panNumber.length !== 10) {
      setError('Please enter a valid 10-character PAN Number (e.g. ABCDE1234F)');
      return;
    }

    setLoading(true);
    try {
      const res = await requestPanVerification(panNumber);
      sessionStorage.setItem('verified_pan_number', res.data.panNumber);
      sessionStorage.setItem('kyc_aadhaar_pan_linked', String(String(res.data.aadhaarSeedingStatus || '').toUpperCase() === 'YES'));
      navigate('/aadhaar-pan-link');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not verify PAN. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={3} />
        <div className="card" style={{ maxWidth: 500, margin: '0 auto' }}>
          <h1 className="title-lg">PAN Card Verification</h1>
          <p className="subtitle">
            Enter your 10-character Permanent Account Number (PAN). We will verify it securely with the PAN provider.
          </p>

          <form onSubmit={handleVerifyPan}>
            <div className="form-group">
              <label className="form-label">PAN Number</label>
              <div className="input-row">
                <input
                  className="form-input"
                  type="text"
                  value={panNumber}
                  onChange={handlePanChange}
                  maxLength={10}
                  disabled={loading}
                  placeholder="e.g. ABCDE1234F"
                  autoComplete="off"
                  style={{ textTransform: 'uppercase' }}
                />
                <button
                  type="submit"
                  className="btn-outline-small"
                  disabled={loading || panNumber.length !== 10}
                >
                  {loading ? 'Verifying...' : 'Verify PAN'}
                </button>
              </div>
            </div>

            {error && <p className="error-text">{error}</p>}

          <div className="btn-row" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/address-verification')}
            >
              Back
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading || panNumber.length !== 10}>
              {loading ? 'Verifying PAN...' : 'Verify PAN & Continue'}
            </button>
          </div>
          </form>
        </div>
      </div>
    </>
  );
}
