// frontend/src/pages/ReviewConfirm.jsx
// Displays a complete review of all entered details (Address, Personal/KYC, Uploaded Documents)
// before final submission. Reads actual session data from current KYC flow.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';

export default function ReviewConfirm() {
  const navigate = useNavigate();
  const [activePreviewDoc, setActivePreviewDoc] = useState(null);

  const isAddressSame = sessionStorage.getItem('kyc_address_same') === 'true';
  const customAddressRaw = sessionStorage.getItem('kyc_current_address');
  const customAddress = customAddressRaw ? JSON.parse(customAddressRaw) : null;

  const occupation = sessionStorage.getItem('kyc_occupation') || 'Not specified';
  const annualIncome = sessionStorage.getItem('kyc_annual_income') || 'Not specified';

  const docsInfoRaw = sessionStorage.getItem('kyc_uploaded_docs_info');
  const docsInfo = docsInfoRaw ? JSON.parse(docsInfoRaw) : [];

  const formatFileSize = (bytes) => {
    if (!bytes) return '';
    const kb = (bytes / 1024).toFixed(1);
    return `${kb} KB`;
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={6} />
        <div className="card" style={{ maxWidth: 650, margin: '0 auto' }}>
          <h1 className="title-lg">Review & Confirm</h1>
          <p className="subtitle">
            Please review your information and uploaded documents before submitting your KYC request.
          </p>

          {/* Section 1: Address Details */}
          <div style={{ marginBottom: 24, borderBottom: '1px solid #EAECF0', pb: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              1. Address Details
            </h3>

            {isAddressSame || !customAddress ? (
              <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF' }}>
                <p style={{ margin: 0, fontSize: 14, color: '#344054', fontWeight: 500 }}>
                  ✓ Current address is the same as Aadhaar address.
                </p>
              </div>
            ) : (
              <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF', padding: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
                  <div>
                    <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>State</span>
                    <strong style={{ color: '#101828' }}>{customAddress.state || 'N/A'}</strong>
                  </div>

                  <div>
                    <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>City</span>
                    <strong style={{ color: '#101828' }}>{customAddress.city || 'N/A'}</strong>
                  </div>

                  <div>
                    <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>House / Flat No., Building</span>
                    <strong style={{ color: '#101828' }}>{customAddress.houseNo || 'N/A'}</strong>
                  </div>

                  <div>
                    <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>Street Address / Area / Landmark</span>
                    <strong style={{ color: '#101828' }}>{customAddress.streetAddress || 'N/A'}</strong>
                  </div>

                  <div>
                    <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>PIN Code</span>
                    <strong style={{ color: '#101828' }}>{customAddress.pincode || 'N/A'}</strong>
                  </div>

                  <div>
                    <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>District</span>
                    <strong style={{ color: '#101828' }}>{customAddress.district || 'N/A'}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Personal / KYC Details */}
          <div style={{ marginBottom: 24, borderBottom: '1px solid #EAECF0', pb: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              2. Personal / KYC Details
            </h3>

            <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF', padding: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
                <div>
                  <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>Occupation</span>
                  <strong style={{ color: '#101828' }}>{occupation}</strong>
                </div>

                <div>
                  <span style={{ color: '#667085', fontSize: 13, display: 'block' }}>Annual Income</span>
                  <strong style={{ color: '#101828' }}>{annualIncome}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Uploaded Documents */}
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              3. Uploaded Documents
            </h3>

            {docsInfo.length === 0 ? (
              <p style={{ color: '#667085', fontSize: 14 }}>No documents uploaded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {docsInfo.map((doc) => (
                  <div
                    key={doc.key}
                    className="card-grey"
                    onClick={() => doc.previewUrl && setActivePreviewDoc({ label: doc.label, url: doc.previewUrl, name: doc.name })}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#F8F9FA',
                      borderColor: '#EAECF0',
                      padding: 12,
                      cursor: doc.previewUrl ? 'pointer' : 'default',
                      transition: 'border-color 0.2s'
                    }}
                    title={doc.previewUrl ? 'Tap to view full image' : ''}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      {doc.previewUrl ? (
                        <img
                          src={doc.previewUrl}
                          alt={doc.label}
                          style={{ width: 56, height: 44, objectFit: 'cover', borderRadius: 6, border: '1px solid #D0D5DD' }}
                        />
                      ) : (
                        <span style={{ fontSize: 24 }}>📄</span>
                      )}
                      <div>
                        <strong style={{ display: 'block', fontSize: 14, color: '#101828' }}>{doc.label}</strong>
                        <span style={{ fontSize: 12, color: '#667085' }}>
                          {doc.name} {doc.size ? `(${formatFileSize(doc.size)})` : ''}
                        </span>
                        {doc.previewUrl && (
                          <span style={{ display: 'block', fontSize: 12, color: '#2D5F9E', fontWeight: 600, marginTop: 2 }}>
                            🔍 Tap to view image
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="badge-verified">✓ Uploaded</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="btn-row" style={{ marginTop: 24 }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/upload-documents')}>
              Back
            </button>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/final-submit')}>
              Continue to Submit
            </button>
          </div>
        </div>
      </div>

      {/* Full-screen Document Image Preview Modal */}
      {activePreviewDoc && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
          onClick={() => setActivePreviewDoc(null)}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: 12,
              maxWidth: 700,
              width: '100%',
              maxHeight: '90vh',
              overflow: 'auto',
              padding: 24,
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #EAECF0', pb: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: '#101828' }}>{activePreviewDoc.label}</h3>
                <span style={{ fontSize: 12, color: '#667085' }}>{activePreviewDoc.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePreviewDoc(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: '#667085',
                  padding: '4px 8px'
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ textAlign: 'center', backgroundColor: '#F8F9FA', borderRadius: 8, padding: 12 }}>
              <img
                src={activePreviewDoc.url}
                alt={activePreviewDoc.label}
                style={{ maxWidth: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 6 }}
              />
            </div>

            <div style={{ marginTop: 20, textAlign: 'right' }}>
              <button type="button" className="btn btn-primary" onClick={() => setActivePreviewDoc(null)}>
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
