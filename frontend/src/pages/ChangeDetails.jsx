// frontend/src/pages/ChangeDetails.jsx
// STEP 4: Review the details entered in Step 3. Everything is editable
// except PAN and Aadhaar (already OTP-verified and locked).

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { getCustomerDetails, updateCustomerDetails } from '../services/api';

export default function ChangeDetails() {
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getCustomerDetails();
        setForm(res.data.data);
      } catch (err) {
        setError('Could not load your saved details');
      }
    };
    load();
  }, []);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await updateCustomerDetails(form);
      setEditing(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save changes');
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return (
      <>
        <Navbar />
        <div className="page-container">
          {error ? <p className="error-text">{error}</p> : <p className="subtitle">Loading your details...</p>}
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={2} />
        <div className="card">
          <h1 className="title-lg">Change Details</h1>
          <p className="subtitle">Review your information. PAN and Aadhaar are locked since they are already verified.</p>

          <div className="form-group">
            <label className="form-label">Customer Name</label>
            <input className="form-input" value={form.customerName} onChange={update('customerName')} disabled={!editing} />
          </div>

          <div className="form-group">
            <label className="form-label">Permanent Address</label>
            <textarea className="form-textarea" value={form.permanentAddress} onChange={update('permanentAddress')} disabled={!editing} />
          </div>

          <div className="form-group">
            <label className="form-label">Mailing Address</label>
            <textarea className="form-textarea" value={form.mailingAddress} onChange={update('mailingAddress')} disabled={!editing} />
          </div>

          <div className="form-group">
            <label className="form-label">Gender</label>
            <select className="form-select" value={form.gender} onChange={update('gender')} disabled={!editing}>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">PAN Number</label>
            <div className="input-row">
              <input className="form-input" value={form.panNumber} disabled />
              <span className="badge-verified">✓ Verified</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Aadhaar Number</label>
            <div className="input-row">
              <input className="form-input" value={form.aadhaarNumber} disabled />
              <span className="badge-verified">✓ Verified</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Mobile Number</label>
            <input className="form-input" value={form.mobileNumber} onChange={update('mobileNumber')} disabled={!editing} maxLength={10} />
          </div>

          <div className="form-group">
            <label className="form-label">Email</label>
            <input className="form-input" type="email" value={form.email} onChange={update('email')} disabled={!editing} />
          </div>

          <div className="form-group">
            <label className="form-label">Occupation</label>
            <input className="form-input" value={form.occupation} onChange={update('occupation')} disabled={!editing} />
          </div>

          <div className="form-group">
            <label className="form-label">Annual Income</label>
            <input className="form-input" value={form.annualIncome} onChange={update('annualIncome')} disabled={!editing} />
          </div>

          {error && <p className="error-text">{error}</p>}

          {!editing ? (
            <div className="btn-row">
              <button className="btn btn-outline" onClick={() => navigate('/customer-info')}>Back</button>
              <button className="btn btn-secondary" onClick={() => setEditing(true)}>Edit</button>
            </div>
          ) : (
            <div className="btn-row">
              <button className="btn btn-outline" onClick={() => setEditing(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}

          <button
            className="btn btn-primary"
            style={{ marginTop: 12 }}
            disabled={editing}
            onClick={() => navigate('/upload-documents')}
          >
            Continue
          </button>
        </div>
      </div>
    </>
  );
}
