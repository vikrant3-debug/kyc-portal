// frontend/src/components/KycStatusGate.jsx
// Guard for the customer KYC flow. A customer whose KYC is already APPROVED —
// or who has a request still UNDER PROCESS — must not be able to walk the flow
// again. The check is identity-level: the same verified Aadhaar is blocked even
// if the customer logs in with a different customer number (that account has no
// request of its own, but the Aadhaar identity does).

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { getKycStatus } from '../services/api';

export default function KycStatusGate({ children }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [block, setBlock] = useState(null); // { requestId, status, scope, customerNumber }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getKycStatus();
        if (cancelled) return;
        if (res.data?.canSubmit === false && res.data?.blockingRequest) {
          setBlock(res.data.blockingRequest);
        }
      } catch (err) {
        if (err.response?.status === 401) {
          navigate('/login', { replace: true });
          return;
        }
        // Status check unavailable: let the flow continue; the backend still
        // rejects the final submit, so this fails open only for the UX gate.
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => { cancelled = true; };
  }, [navigate]);

  if (checking) {
    return (
      <>
        <Navbar />
        <div className="center-page">
          <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
            <p className="subtitle" style={{ margin: 0 }}>Checking your KYC status...</p>
          </div>
        </div>
      </>
    );
  }

  if (block) {
    const approved = block.status === 'APPROVED';
    return (
      <>
        <Navbar />
        <div className="center-page">
          <div className="card" style={{ maxWidth: 480, textAlign: 'center' }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                backgroundColor: approved ? '#E6F4EA' : '#F0F5FA',
                color: approved ? '#137333' : '#2D5F9E',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 34,
                fontWeight: 'bold',
                margin: '0 auto 20px auto'
              }}
            >
              {approved ? '✓' : '⏳'}
            </div>

            <h1 className="title-lg" style={{ fontSize: 22 }}>
              {approved ? 'KYC Already Verified' : 'KYC Already Under Process'}
            </h1>
            <p className="subtitle" style={{ lineHeight: 1.6 }}>
              {approved
                ? 'Your Aadhaar is already KYC-verified and approved by KAIJS Bank. No further submission is needed.'
                : 'A KYC request linked to your Aadhaar is currently being reviewed by our team. You will be able to submit a new request only if it is rejected.'}
              {block.scope === 'IDENTITY' && !approved && (
                <span style={{ display: 'block', marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
                  (Linked to customer number {block.customerNumber}.)
                </span>
              )}
            </p>

            <div
              style={{
                background: '#F0F5FA',
                border: '1.5px dashed var(--primary-blue)',
                borderRadius: 'var(--radius-md)',
                padding: '14px 18px',
                margin: '0 0 20px 0'
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Request Reference ID
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary-blue)', marginTop: 6 }}>
                {block.requestId}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                Status: <strong>{block.status}</strong>
              </div>
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  sessionStorage.clear();
                  navigate('/login');
                }}
              >
                Back to Login
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  return children;
}
