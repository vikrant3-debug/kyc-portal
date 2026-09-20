// frontend/src/pages/FinalSubmit.jsx
// STEP 6: Declaration checkbox + final submission.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { submitKyc } from '../services/api';

export default function FinalSubmit() {
  const navigate = useNavigate();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!accepted) {
      setError('Please confirm the declaration before submitting');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        declarationAccepted: true,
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
      setError(err.response?.data?.message || 'Submission failed, please try again');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={7} />
        <div className="card">
          <h1 className="title-lg">Final Submit</h1>
          <p className="subtitle">Please review and confirm before submitting your KYC request.</p>

          <div className="card-grey" style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              style={{ width: 20, height: 20, marginTop: 2 }}
            />
            <span style={{ fontSize: 14 }}>
              I confirm that all information provided is correct.
            </span>
          </div>

          <div className="btn-row" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/review-confirm')}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!accepted || submitting}
              onClick={handleSubmit}
            >
              {submitting ? 'Submitting...' : 'Submit KYC'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
