// frontend/src/pages/SuccessPage.jsx
// Shown after successful submission, with the generated Request ID.

import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';

export default function SuccessPage() {
  const navigate = useNavigate();
  const requestId = sessionStorage.getItem('kyc_request_id');

  const handleDone = () => {
    sessionStorage.clear();
    navigate('/login');
  };

  return (
    <>
      <Navbar />
      <div className="center-page">
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="success-icon">✓</div>
          <h1 className="title-lg">KYC Request Submitted Successfully</h1>
          <p className="subtitle">Your request has been received and is being processed.</p>

          <div className="request-id-box">
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Your Request ID</div>
            <div className="id">{requestId}</div>
          </div>

          <button className="btn btn-primary" onClick={handleDone}>Done</button>
        </div>
      </div>
    </>
  );
}
