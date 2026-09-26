// frontend/src/pages/UploadDocuments.jsx
// STEP 5: Upload PAN card image, Aadhaar front/back images and latest customer photo.
// Shows a preview before upload. Accepts jpg/jpeg/png, max 5 MB each.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { uploadDocuments } from '../services/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

const DOC_FIELDS = [
  { key: 'panCard', label: 'PAN Card Image' },
  { key: 'aadhaarFront', label: 'Aadhaar Front Image' },
  { key: 'aadhaarBack', label: 'Aadhaar Back Image' },
  {
    key: 'customerPhoto',
    label: 'Latest Customer Photograph',
    hint: 'We also need your latest passport-size photo — a clear, front-facing picture taken recently (within the last 6 months), against a plain white or light background.'
  }
];

export default function UploadDocuments() {
  const navigate = useNavigate();
  const [occupation, setOccupation] = useState('');
  const [annualIncome, setAnnualIncome] = useState('');
  const [files, setFiles] = useState({});
  const [previews, setPreviews] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const savedOcc = sessionStorage.getItem('kyc_occupation');
    if (savedOcc) setOccupation(savedOcc);

    const savedInc = sessionStorage.getItem('kyc_annual_income');
    if (savedInc) setAnnualIncome(savedInc);

    const savedDocsRaw = sessionStorage.getItem('kyc_uploaded_docs_info');
    if (savedDocsRaw) {
      try {
        const docs = JSON.parse(savedDocsRaw);
        const restoredPreviews = {};
        docs.forEach((d) => {
          if (d.key && d.previewUrl) {
            restoredPreviews[d.key] = d.previewUrl;
          }
        });
        setPreviews(restoredPreviews);
      } catch (e) {}
    }
  }, []);

  const handleFileChange = (key) => (e) => {
    setError('');
    const file = e.target.files[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Only JPG, JPEG and PNG files are allowed');
      return;
    }
    if (file.size > MAX_SIZE) {
      setError('File size must not exceed 5 MB');
      return;
    }

    setFiles((prev) => ({ ...prev, [key]: file }));

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      setPreviews((prev) => ({ ...prev, [key]: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const allUploaded = DOC_FIELDS.every((f) => files[f.key] || previews[f.key]);
  const canSubmit = allUploaded && occupation.trim() !== '' && annualIncome.trim() !== '';

  const handleSubmit = async () => {
    if (!occupation.trim()) {
      setError('Please enter your Occupation');
      return;
    }
    if (!annualIncome.trim()) {
      setError('Please enter your Annual Income');
      return;
    }
    if (!allUploaded) {
      setError('Please upload all required documents, including your latest customer photograph');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      sessionStorage.setItem('kyc_occupation', occupation.trim());
      sessionStorage.setItem('kyc_annual_income', annualIncome.trim());

      const docInfo = DOC_FIELDS.map((f) => {
        const existingInfo = JSON.parse(sessionStorage.getItem('kyc_uploaded_docs_info') || '[]').find(d => d.key === f.key);
        return {
          key: f.key,
          label: f.label,
          name: files[f.key]?.name || existingInfo?.name || 'Document Uploaded',
          size: files[f.key]?.size || existingInfo?.size || 0,
          previewUrl: previews[f.key] || existingInfo?.previewUrl || ''
        };
      });
      sessionStorage.setItem('kyc_uploaded_docs_info', JSON.stringify(docInfo));

      if (Object.keys(files).length > 0) {
        const formData = new FormData();
        Object.keys(files).forEach((key) => formData.append(key, files[key]));
        await uploadDocuments(formData);
      }

      navigate('/review-confirm');
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed, please try again');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={5} />
        <div className="card">
          <h1 className="title-lg">Upload Documents</h1>
          <p className="subtitle">Provide your employment details and upload identity document copies below.</p>

          <div className="form-group">
            <label className="form-label">Occupation</label>
            <input
              className="form-input"
              type="text"
              value={occupation}
              onChange={(e) => { setOccupation(e.target.value); setError(''); }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 24 }}>
            <label className="form-label">Annual Income</label>
            <input
              className="form-input"
              type="text"
              value={annualIncome}
              onChange={(e) => { setAnnualIncome(e.target.value); setError(''); }}
            />
          </div>

          <div style={{ borderTop: '1px solid #EAECF0', paddingTop: 20, marginBottom: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 4 }}>Identity Documents Upload</h3>
            <p style={{ fontSize: 13, color: '#667085', margin: 0 }}>JPG, JPEG or PNG only. Maximum size 5 MB per file.</p>
          </div>

          {DOC_FIELDS.map((f) => (
            <div className="upload-box" key={f.key}>
              <label className="form-label" style={{ marginBottom: 8, display: 'block' }}>{f.label}</label>
              {f.hint && (
                <p style={{ fontSize: 12, color: '#667085', margin: '0 0 10px', lineHeight: 1.5 }}>{f.hint}</p>
              )}
              <label className="file-input-label">
                Choose File
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  onChange={handleFileChange(f.key)}
                  style={{ display: 'none' }}
                />
              </label>
              {previews[f.key] && (
                <img src={previews[f.key]} alt={`${f.label} preview`} className="upload-preview" />
              )}
            </div>
          ))}

          {error && <p className="error-text">{error}</p>}

          <div className="btn-row">
            <button className="btn btn-outline" onClick={() => navigate('/aadhaar-pan-link')}>Back</button>
            <button className="btn btn-primary" disabled={!canSubmit || submitting} onClick={handleSubmit}>
              {submitting ? 'Uploading...' : 'Continue to Review'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
