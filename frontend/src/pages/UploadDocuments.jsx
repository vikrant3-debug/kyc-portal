// frontend/src/pages/UploadDocuments.jsx
// STEP 5: Upload PAN card image, Aadhaar front image, Aadhaar back image.
// Shows a preview before upload. Accepts jpg/jpeg/png, max 5 MB each.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { uploadDocuments } from '../services/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

const DOC_FIELDS = [
  { key: 'panCard', label: 'PAN Card Image' },
  { key: 'aadhaarFront', label: 'Aadhaar Front Image' },
  { key: 'aadhaarBack', label: 'Aadhaar Back Image' }
];

export default function UploadDocuments() {
  const navigate = useNavigate();
  const [files, setFiles] = useState({});
  const [previews, setPreviews] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

    setFiles({ ...files, [key]: file });
    setPreviews({ ...previews, [key]: URL.createObjectURL(file) });
  };

  const allUploaded = DOC_FIELDS.every((f) => files[f.key]);

  const handleSubmit = async () => {
    if (!allUploaded) {
      setError('Please upload all three documents');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      DOC_FIELDS.forEach((f) => formData.append(f.key, files[f.key]));
      await uploadDocuments(formData);
      navigate('/final-submit');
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
        <Stepper currentStep={4} />
        <div className="card">
          <h1 className="title-lg">Upload Documents</h1>
          <p className="subtitle">JPG, JPEG or PNG only. Maximum size 5 MB per file.</p>

          {DOC_FIELDS.map((f) => (
            <div className="upload-box" key={f.key}>
              <label className="form-label" style={{ marginBottom: 8, display: 'block' }}>{f.label}</label>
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
            <button className="btn btn-outline" onClick={() => navigate('/change-details')}>Back</button>
            <button className="btn btn-primary" disabled={!allUploaded || submitting} onClick={handleSubmit}>
              {submitting ? 'Uploading...' : 'Submit'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
