// frontend/src/pages/SuccessPage.jsx
// Shown after successful submission, with the generated Request ID.

import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';

export default function SuccessPage() {
  const navigate = useNavigate();
  const requestId = sessionStorage.getItem('kyc_request_id') || 'KYC-2026-PENDING';

  const handleDone = () => {
    sessionStorage.clear();
    navigate('/login');
  };

  return (
    <>
      <Navbar />
      <div className="center-page" style={{ padding: '24px 16px', minHeight: 'calc(100vh - 65px)' }}>
        <div className="card" style={{ maxWidth: 480, width: '100%', margin: '0 auto', textAlign: 'center', padding: '36px 28px' }}>
          
          {/* Success Badge */}
          <div style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            backgroundColor: '#E6F4EA',
            color: '#137333',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 34,
            fontWeight: 'bold',
            margin: '0 auto 20px auto',
            boxShadow: '0 4px 12px rgba(19, 115, 51, 0.12)'
          }}>
            ✓
          </div>

          <h1 className="title-lg" style={{ fontSize: 22, color: 'var(--primary-blue)', marginBottom: 6 }}>
            KYC Request Submitted
          </h1>
          <p className="subtitle" style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 24, lineHeight: '1.5' }}>
            Your KYC update request has been successfully submitted and received by KAIJS Bank.
          </p>

          {/* Request ID Box */}
          <div style={{
            background: '#F0F5FA',
            border: '1.5px dashed var(--primary-blue)',
            borderRadius: 'var(--radius-md)',
            padding: '16px 20px',
            margin: '0 0 20px 0',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Your Request Reference ID
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-blue)', marginTop: 6, letterSpacing: '0.8px' }}>
              {requestId}
            </div>
          </div>

          {/* Done Button */}
          <button className="btn btn-primary" onClick={handleDone} style={{ width: '100%', height: 48, fontWeight: 600 }}>
            Done
          </button>
        </div>
      </div>
    </>
  );
}

