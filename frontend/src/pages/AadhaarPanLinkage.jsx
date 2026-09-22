// frontend/src/pages/AadhaarPanLinkage.jsx
// Handles Aadhaar–PAN Linkage Status check step in the KYC workflow.
// Asks: "Is your Aadhaar linked with your PAN?"
// Yes -> Enables "Continue to Document Upload" button to proceed.
// No -> Blocks progression, disables Continue button, and shows mandatory linking alert message.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { getAadhaarPanLinkage } from '../services/api';

export default function AadhaarPanLinkage() {
  const navigate = useNavigate();
  const [isLinked, setIsLinked] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadLinkage = async () => {
      try {
        const response = await getAadhaarPanLinkage();
        const linked = !!response.data.isLinked;
        setIsLinked(linked ? 'yes' : 'no');
        sessionStorage.setItem('kyc_aadhaar_pan_linked', String(linked));
      } catch (err) {
        setError(err.response?.data?.message || 'Could not load Aadhaar–PAN linkage status.');
      } finally {
        setLoading(false);
      }
    };
    loadLinkage();
  }, []);

  const handleContinue = () => {
    if (isLinked !== 'yes') return;
    navigate('/upload-documents');
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={4} />
        <div className="card" style={{ maxWidth: 540, margin: '0 auto' }}>
          <h1 className="title-lg">Aadhaar–PAN Linkage Status</h1>
          <p className="subtitle">Status is retrieved directly from your verified PAN record.</p>

          {loading && <p className="subtitle">Checking Aadhaar–PAN linkage status...</p>}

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
                    Your Aadhaar is not linked with your PAN. Please visit your bank or the official linking service to complete the Aadhaar–PAN linking process before proceeding with KYC.
                  </p>
                  <p style={{ margin: '8px 0 0 0', color: '#B42318', fontSize: 13, lineHeight: 1.5 }}>
                    Once linked, start the KYC process again and verify your PAN.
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
                ✓ Aadhaar–PAN linkage is confirmed by the PAN provider. You may now proceed to document upload.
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
              disabled={isLinked !== 'yes' || loading}
              onClick={handleContinue}
              style={{
                opacity: isLinked !== 'yes' || loading ? 0.5 : 1,
                cursor: isLinked !== 'yes' || loading ? 'not-allowed' : 'pointer'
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
