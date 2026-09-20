// frontend/src/pages/AadhaarPanLinkage.jsx
// Handles Aadhaar–PAN Linkage Status check step in the KYC workflow.
// Asks: "Is your Aadhaar linked with your PAN?"
// Yes -> Enables "Continue to Document Upload" button to proceed.
// No -> Blocks progression, disables Continue button, and shows mandatory linking alert message.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';

export default function AadhaarPanLinkage() {
  const navigate = useNavigate();
  const [isLinked, setIsLinked] = useState(null); // 'yes' | 'no' | null
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = sessionStorage.getItem('kyc_aadhaar_pan_linked');
    if (saved === 'true') {
      setIsLinked('yes');
    } else if (saved === 'false') {
      setIsLinked('no');
    }
  }, []);

  const handleContinue = () => {
    if (isLinked === 'yes') {
      sessionStorage.setItem('kyc_aadhaar_pan_linked', 'true');
      navigate('/upload-documents');
    }
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={4} />
        <div className="card" style={{ maxWidth: 540, margin: '0 auto' }}>
          <h1 className="title-lg">Aadhaar–PAN Linkage Status</h1>
          <p className="subtitle">Confirm the linkage status between your Aadhaar card and PAN card.</p>

          <div className="form-group" style={{ marginBottom: 24 }}>
            <label className="form-label" style={{ fontSize: 15, fontWeight: 600 }}>
              Is your Aadhaar linked with your PAN?
            </label>
            <div className="radio-group" style={{ display: 'flex', gap: 20, marginTop: 12 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '12px 24px',
                  borderRadius: 8,
                  border: isLinked === 'yes' ? '2px solid #2D5F9E' : '1px solid #D0D5DD',
                  backgroundColor: isLinked === 'yes' ? '#F0F5FA' : '#FFF',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                <input
                  type="radio"
                  name="isLinked"
                  value="yes"
                  checked={isLinked === 'yes'}
                  onChange={() => { setIsLinked('yes'); setError(''); }}
                />
                Yes
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '12px 24px',
                  borderRadius: 8,
                  border: isLinked === 'no' ? '2px solid #D92D20' : '1px solid #D0D5DD',
                  backgroundColor: isLinked === 'no' ? '#FEF3F2' : '#FFF',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                <input
                  type="radio"
                  name="isLinked"
                  value="no"
                  checked={isLinked === 'no'}
                  onChange={() => { setIsLinked('no'); setError(''); }}
                />
                No
              </label>
            </div>
          </div>

          {isLinked === 'no' && (
            <div
              className="card-grey"
              style={{
                marginTop: 20,
                backgroundColor: '#FEF3F2',
                borderColor: '#FECDCA',
                padding: '16px 20px'
              }}
            >
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <span style={{ fontSize: 20, lineHeight: 1, color: '#D92D20' }}>⚠️</span>
                <div>
                  <p style={{ margin: 0, color: '#B42318', fontWeight: 600, fontSize: 14, lineHeight: 1.5 }}>
                    Your Aadhaar is not linked with your PAN. Please complete the Aadhaar–PAN linking process before proceeding with KYC.
                  </p>
                  <p style={{ margin: '8px 0 0 0', color: '#B42318', fontSize: 13, lineHeight: 1.5 }}>
                    Please link your Aadhaar with your PAN and restart the KYC process to continue.
                  </p>
                </div>
              </div>
            </div>
          )}

          {isLinked === 'yes' && (
            <div
              className="card-grey"
              style={{
                marginTop: 20,
                backgroundColor: '#E8F5E9',
                borderColor: '#81C784',
                padding: '16px 20px'
              }}
            >
              <p style={{ margin: 0, color: '#2E7D32', fontWeight: 600, fontSize: 14 }}>
                ✓ Aadhaar–PAN linkage confirmed. You may now proceed to document upload.
              </p>
            </div>
          )}

          {error && <p className="error-text" style={{ marginTop: 16 }}>{error}</p>}

          <div className="btn-row" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/verify-pan')}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isLinked !== 'yes'}
              onClick={handleContinue}
              style={{
                opacity: isLinked !== 'yes' ? 0.5 : 1,
                cursor: isLinked !== 'yes' ? 'not-allowed' : 'pointer'
              }}
            >
              Continue to Document Upload
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
