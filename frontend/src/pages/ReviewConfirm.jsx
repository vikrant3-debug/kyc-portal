// frontend/src/pages/ReviewConfirm.jsx
// Displays a complete review of all entered details + final declaration & submission.
// Sections: Personal (Aadhaar) → Employment → Address → Documents → Declaration → Submit

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { submitKyc } from '../services/api';

export default function ReviewConfirm() {
  const navigate = useNavigate();
  const [activePreviewDoc, setActivePreviewDoc] = useState(null);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // ── Address data ──────────────────────────────────────────────
  const isAddressSame = sessionStorage.getItem('kyc_address_same') === 'true';
  const customAddressRaw = sessionStorage.getItem('kyc_current_address');
  const customAddress = customAddressRaw ? JSON.parse(customAddressRaw) : null;
  const aadhaarAddressRaw = sessionStorage.getItem('kyc_aadhaar_address');
  const aadhaarAddressStored = aadhaarAddressRaw ? JSON.parse(aadhaarAddressRaw) : null;

  // ── Employment data ───────────────────────────────────────────
  const occupation = sessionStorage.getItem('kyc_occupation') || 'Not specified';
  const annualIncome = sessionStorage.getItem('kyc_annual_income') || 'Not specified';

  // ── Uploaded docs ─────────────────────────────────────────────
  const docsInfoRaw = sessionStorage.getItem('kyc_uploaded_docs_info');
  const docsInfo = docsInfoRaw ? JSON.parse(docsInfoRaw) : [];

  // ── Aadhaar profile (full_name, dob, gender, address) ────────
  let aadhaarProfile = null;
  try {
    aadhaarProfile = JSON.parse(sessionStorage.getItem('verified_aadhaar_profile') || 'null');
  } catch {}

  const fullName = aadhaarProfile?.full_name || null;
  const dob = aadhaarProfile?.dob || null;
  const rawGender = aadhaarProfile?.gender || null;
  const gender =
    rawGender === 'M' ? 'Male' :
    rawGender === 'F' ? 'Female' :
    rawGender || null;

  // For address display — prefer kyc_aadhaar_address (set by AddressVerification),
  // fall back to profile.address from the Aadhaar API response.
  const profileAddress = aadhaarAddressStored || aadhaarProfile?.address || null;

  const formatAadhaarAddress = (addr) => {
    if (!addr) return null;
    return [
      addr.house, addr.loc, addr.landmark, addr.street,
      addr.vtc, addr.subdist, addr.dist, addr.state, addr.pc, addr.country
    ].filter(Boolean).join(', ');
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '';
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const handleSubmit = async () => {
    if (!declarationAccepted) {
      setSubmitError('Please confirm the declaration before submitting');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        declarationAccepted: true,
        customerName: fullName,
        gender: gender,
        aadhaarNumber: sessionStorage.getItem('verified_aadhaar_number'),
        panNumber: sessionStorage.getItem('verified_pan_number'),
        occupation: sessionStorage.getItem('kyc_occupation'),
        annualIncome: sessionStorage.getItem('kyc_annual_income'),
        addressSame: sessionStorage.getItem('kyc_address_same') === 'true',
        currentAddress: sessionStorage.getItem('kyc_current_address') ? JSON.parse(sessionStorage.getItem('kyc_current_address')) : null
      };

      const res = await submitKyc(payload);
      sessionStorage.setItem('kyc_request_id', res.data.requestId);
      navigate('/success');
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Submission failed, please try again');
    } finally {
      setSubmitting(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={6} />
        <div className="card" style={{ maxWidth: 650, margin: '0 auto' }}>
          <h1 className="title-lg">Review &amp; Confirm</h1>
          <p className="subtitle">
            Please review your information and uploaded documents before submitting your KYC request.
          </p>

          {/* ── Section 1: Personal Details (from Aadhaar API) ── */}
          <div style={{ marginBottom: 24, borderBottom: '1px solid #EAECF0', paddingBottom: 20 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              Personal Details
            </h3>

            {(fullName || dob || gender) ? (
              <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF', padding: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 16 }}>
                  {fullName && (
                    <div>
                      <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>
                        Full Name
                      </span>
                      <strong style={{ color: '#101828', fontSize: 15 }}>{fullName}</strong>
                    </div>
                  )}
                  {dob && (
                    <div>
                      <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>
                        Date of Birth
                      </span>
                      <strong style={{ color: '#101828', fontSize: 15 }}>{dob}</strong>
                    </div>
                  )}
                  {gender && (
                    <div>
                      <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>
                        Gender
                      </span>
                      <strong style={{ color: '#101828', fontSize: 15 }}>{gender}</strong>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="card-grey" style={{ backgroundColor: '#FFF8F0', borderColor: '#F0C27A', padding: 14 }}>
                <p style={{ margin: 0, fontSize: 13, color: '#92400E' }}>
                  ⚠ Aadhaar profile details could not be loaded. Please go back and complete Aadhaar verification.
                </p>
              </div>
            )}
          </div>

          {/* ── Section 2: KYC / Employment Details ── */}
          <div style={{ marginBottom: 24, borderBottom: '1px solid #EAECF0', paddingBottom: 20 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              Employment Details
            </h3>

            <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF', padding: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, fontSize: 14 }}>
                <div>
                  <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>
                    Occupation
                  </span>
                  <strong style={{ color: '#101828', fontSize: 15 }}>{occupation}</strong>
                </div>
                <div>
                  <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>
                    Annual Income
                  </span>
                  <strong style={{ color: '#101828', fontSize: 15 }}>{annualIncome}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section 3: Address Details ── */}
          <div style={{ marginBottom: 24, borderBottom: '1px solid #EAECF0', paddingBottom: 20 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              Address Details
            </h3>

            {isAddressSame || !customAddress ? (
              /* User confirmed address is same as Aadhaar */
              <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF', padding: 16 }}>
                <p style={{
                  margin: 0, fontSize: 14, color: '#344054',
                  fontWeight: 600, marginBottom: profileAddress ? 10 : 0
                }}>
                  ✓ Current address is the same as Aadhaar address.
                </p>
                {profileAddress && (
                  <p style={{ margin: 0, fontSize: 14, color: '#344054', lineHeight: 1.6 }}>
                    {formatAadhaarAddress(profileAddress)}
                  </p>
                )}
              </div>
            ) : (
              /* User entered a different current address */
              <div className="card-grey" style={{ backgroundColor: '#F8F9FA', borderColor: '#E9ECEF', padding: 16 }}>
                <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: '#2D5F9E' }}>
                  Current (Different) Address:
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
                  <div>
                    <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>State</span>
                    <strong style={{ color: '#101828' }}>{customAddress.state || 'N/A'}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>District</span>
                    <strong style={{ color: '#101828' }}>{customAddress.district || 'N/A'}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>House / Flat No., Building</span>
                    <strong style={{ color: '#101828' }}>{customAddress.houseNo || 'N/A'}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>PIN Code</span>
                    <strong style={{ color: '#101828' }}>{customAddress.pincode || 'N/A'}</strong>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={{ color: '#667085', fontSize: 12, display: 'block', marginBottom: 3, fontWeight: 500 }}>Street Address / Area / Landmark</span>
                    <strong style={{ color: '#101828' }}>{customAddress.streetAddress || 'N/A'}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── Section 4: Uploaded Documents ── */}
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 12 }}>
              Uploaded Documents
            </h3>

            {docsInfo.length === 0 ? (
              <p style={{ color: '#667085', fontSize: 14 }}>No documents uploaded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {docsInfo.map((doc) => (
                  <div
                    key={doc.key}
                    className="card-grey"
                    onClick={() =>
                      doc.previewUrl &&
                      setActivePreviewDoc({ label: doc.label, url: doc.previewUrl, name: doc.name })
                    }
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

          {/* ── Section 5: Declaration & Final Submission ── */}
          <div style={{ marginTop: 24 }}>
            <div
              className="card-grey"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: 'pointer',
                backgroundColor: '#F8F9FA'
              }}
              onClick={() => setDeclarationAccepted(!declarationAccepted)}
            >
              <input
                type="checkbox"
                id="declaration"
                checked={declarationAccepted}
                onChange={(e) => setDeclarationAccepted(e.target.checked)}
                onClick={(e) => e.stopPropagation()}
                style={{ width: 20, height: 20, cursor: 'pointer', accentColor: 'var(--primary-blue, #2D5F9E)' }}
              />
              <label
                htmlFor="declaration"
                style={{ fontSize: 14, color: '#344054', cursor: 'pointer', margin: 0, userSelect: 'none' }}
                onClick={(e) => e.stopPropagation()}
              >
                I confirm that all information provided is correct.
              </label>
            </div>
            {submitError && (
              <p className="error-text" style={{ marginTop: 8 }}>{submitError}</p>
            )}
          </div>

          {/* ── Navigation Buttons ── */}
          <div className="btn-row" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/upload-documents')}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!declarationAccepted || submitting}
              onClick={handleSubmit}
            >
              {submitting ? 'Submitting...' : 'Submit KYC'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Full-screen Document Image Preview Modal ── */}
      {activePreviewDoc && (
        <div
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.75)',
            zIndex: 1000, display: 'flex', alignItems: 'center',
            justifyContent: 'center', padding: 20
          }}
          onClick={() => setActivePreviewDoc(null)}
        >
          <div
            style={{
              backgroundColor: '#FFF', borderRadius: 12,
              maxWidth: 700, width: '100%', maxHeight: '90vh',
              overflow: 'auto', padding: 24, position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              display: 'flex', justifyContent: 'space-between',
              alignItems: 'center', marginBottom: 16,
              borderBottom: '1px solid #EAECF0', paddingBottom: 12
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: '#101828' }}>{activePreviewDoc.label}</h3>
                <span style={{ fontSize: 12, color: '#667085' }}>{activePreviewDoc.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePreviewDoc(null)}
                style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: '#667085', padding: '4px 8px' }}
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
