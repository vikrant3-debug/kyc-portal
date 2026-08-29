// frontend/src/pages/CustomerInfo.jsx
// STEP 3: Customer enters their KYC details, then verifies PAN and Aadhaar
// via OTP (each locks the field and shows a green "Verified" badge).
// Continue is disabled until both are verified.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import OtpModal from '../components/OtpModal';
import {
  requestPanVerification, confirmPanVerification,
  requestAadhaarVerification, confirmAadhaarVerification,
  saveCustomerDetails, getCustomerDetails
} from '../services/api';

const initialForm = {
  customerName: '', permanentAddress: '', mailingAddress: '', gender: '',
  panNumber: '', aadhaarNumber: '', mobileNumber: '',
  email: '', occupation: '', annualIncome: ''
};

export default function CustomerInfo() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [panVerified, setPanVerified] = useState(false);
  const [aadhaarVerified, setAadhaarVerified] = useState(false);
  const [activeOtpFor, setActiveOtpFor] = useState(null); // 'pan' | 'aadhaar' | null
  const [otpError, setOtpError] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchExisting = async () => {
      try {
        const res = await getCustomerDetails();
        if (res.data && res.data.data) {
          setForm(res.data.data);
          if (res.data.data.panVerified) setPanVerified(true);
          if (res.data.data.aadhaarVerified) setAadhaarVerified(true);
        }
      } catch (err) {
        // No existing details saved yet, user will fill for first time
      }
    };
    fetchExisting();
  }, []);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });


  const startPanVerification = async () => {
    setError('');
    if (!form.panNumber || form.panNumber.length !== 10) {
      setError('Please enter a valid 10-character PAN number first');
      return;
    }
    try {
      const res = await requestPanVerification(form.panNumber);
      setMaskedMobile(res.data.maskedMobile);
      if (res.data.debugOtp) console.log('[DEV] PAN OTP:', res.data.debugOtp);
      setActiveOtpFor('pan');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start PAN verification');
    }
  };

  const startAadhaarVerification = async () => {
    setError('');
    if (!form.aadhaarNumber || form.aadhaarNumber.length !== 12) {
      setError('Please enter a valid 12-digit Aadhaar number first');
      return;
    }
    try {
      const res = await requestAadhaarVerification(form.aadhaarNumber);
      setMaskedMobile(res.data.maskedMobile);
      if (res.data.debugOtp) console.log('[DEV] Aadhaar OTP:', res.data.debugOtp);
      setActiveOtpFor('aadhaar');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start Aadhaar verification');
    }
  };

  const handleOtpVerify = async (otp) => {
    setOtpError('');
    try {
      if (activeOtpFor === 'pan') {
        await confirmPanVerification(form.panNumber, otp);
        setPanVerified(true);
      } else if (activeOtpFor === 'aadhaar') {
        await confirmAadhaarVerification(form.aadhaarNumber, otp);
        setAadhaarVerified(true);
      }
      setActiveOtpFor(null);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'OTP verification failed');
    }
  };

  const handleOtpResend = async () => {
    if (activeOtpFor === 'pan') await requestPanVerification(form.panNumber);
    if (activeOtpFor === 'aadhaar') await requestAadhaarVerification(form.aadhaarNumber);
  };

  const canContinue = panVerified && aadhaarVerified;

  const handleContinue = async () => {
    setError('');
    const required = ['customerName', 'permanentAddress', 'mailingAddress', 'gender',
      'mobileNumber', 'email', 'occupation', 'annualIncome'];
    for (const field of required) {
      if (!form[field]) {
        setError('Please fill in all required fields before continuing');
        return;
      }
    }

    setSubmitting(true);
    try {
      await saveCustomerDetails(form);
      sessionStorage.setItem('kyc_customer_form', JSON.stringify(form));
      navigate('/change-details');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your details');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={1} />
        <div className="card">
          <h1 className="title-lg">Customer Information</h1>
          <p className="subtitle">Enter your KYC details below</p>

          <div className="form-group">
            <label className="form-label">Customer Name</label>
            <input className="form-input" value={form.customerName} onChange={update('customerName')} />
          </div>

          <div className="form-group">
            <label className="form-label">Permanent Address</label>
            <textarea className="form-textarea" value={form.permanentAddress} onChange={update('permanentAddress')} />
          </div>

          <div className="form-group">
            <label className="form-label">Mailing Address</label>
            <textarea className="form-textarea" value={form.mailingAddress} onChange={update('mailingAddress')} />
          </div>

          <div className="form-group">
            <label className="form-label">Gender</label>
            <select className="form-select" value={form.gender} onChange={update('gender')}>
              <option value="">Select</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="section-heading">Identity Verification</div>

          <div className="form-group">
            <label className="form-label">PAN Number</label>
            <div className="input-row">
              <input
                className="form-input"
                value={form.panNumber}
                onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
                maxLength={10}
                disabled={panVerified}
                placeholder="ABCDE1234F"
              />
              {panVerified ? (
                <span className="badge-verified">✓ Verified</span>
              ) : (
                <button type="button" className="btn-outline-small" onClick={startPanVerification}>
                  Verify PAN
                </button>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Aadhaar Number</label>
            <div className="input-row">
              <input
                className="form-input"
                value={form.aadhaarNumber}
                onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value.replace(/\D/g, '') })}
                maxLength={12}
                disabled={aadhaarVerified}
                placeholder="12-digit Aadhaar number"
              />
              {aadhaarVerified ? (
                <span className="badge-verified">✓ Verified</span>
              ) : (
                <button type="button" className="btn-outline-small" onClick={startAadhaarVerification}>
                  Verify Aadhaar
                </button>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Mobile Number</label>
            <input className="form-input" value={form.mobileNumber} onChange={update('mobileNumber')} maxLength={10} placeholder="10-digit mobile number" />
          </div>

          <div className="form-group">
            <label className="form-label">Email</label>
            <input className="form-input" type="email" value={form.email} onChange={update('email')} />
          </div>

          <div className="form-group">
            <label className="form-label">Occupation</label>
            <input className="form-input" value={form.occupation} onChange={update('occupation')} />
          </div>

          <div className="form-group">
            <label className="form-label">Annual Income</label>
            <input className="form-input" value={form.annualIncome} onChange={update('annualIncome')} />
          </div>

          {error && <p className="error-text">{error}</p>}

          <button
            className="btn btn-primary"
            disabled={!canContinue || submitting}
            onClick={handleContinue}
            style={{ marginTop: 8 }}
          >
            {submitting ? 'Saving...' : 'Continue'}
          </button>
        </div>
      </div>

      {activeOtpFor && (
        <OtpModal
          title={activeOtpFor === 'pan' ? 'Verify PAN OTP' : 'Verify Aadhaar OTP'}
          subtitle={maskedMobile ? `OTP sent to ${maskedMobile}` : ''}
          expirySeconds={120}
          onVerify={handleOtpVerify}
          onResend={handleOtpResend}
          onCancel={() => setActiveOtpFor(null)}
          errorMessage={otpError}
        />
      )}
    </>
  );
}
