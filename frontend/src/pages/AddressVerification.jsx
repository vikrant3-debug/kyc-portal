// Aadhaar-first address verification. A verified Aadhaar address is shown before
// customers choose whether a different current address needs to be supplied.

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';
import { getVerifiedAadhaarProfile } from '../services/api';
import indiaStatesDistricts from '../data/indiaStatesDistricts.json';

function readStoredProfile() {
  try {
    return JSON.parse(sessionStorage.getItem('verified_aadhaar_profile') || 'null');
  } catch {
    return null;
  }
}

function addressLines(address) {
  if (!address) return [];
  return [
    address.house,
    address.loc,
    address.street,
    address.landmark,
    address.vtc,
    address.subdist,
    address.dist,
    address.state,
    address.zip || address.pc,
    address.country
  ].filter(Boolean);
}

// Every field in the "different address" branch is enforced on Continue; the red
// asterisk makes that visible before the customer clicks Continue.
function RequiredMark() {
  return <span style={{ color: 'var(--error-red)' }}> *</span>;
}

export default function AddressVerification() {
  const navigate = useNavigate();
  const [sameAsAadhaar, setSameAsAadhaar] = useState(null);
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [aadhaarAddress, setAadhaarAddress] = useState(null);
  const [addressLoading, setAddressLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedState = useMemo(
    () => indiaStatesDistricts.find((state) => state.name === stateName),
    [stateName]
  );
  const districts = selectedState?.districts || [];

  useEffect(() => {
    const loadAadhaarAddress = async () => {
      const storedProfile = readStoredProfile();
      if (storedProfile?.address) {
        setAadhaarAddress(storedProfile.address);
        setAddressLoading(false);
      } else {
        try {
          const response = await getVerifiedAadhaarProfile();
          const profile = response.data.profile || {};
          const { profile_image, ...profileWithoutImage } = profile;
          sessionStorage.setItem('verified_aadhaar_profile', JSON.stringify(profileWithoutImage));
          setAadhaarAddress(profile.address || null);
        } catch {
          setError('Could not load your verified Aadhaar address. Please verify Aadhaar again.');
        } finally {
          setAddressLoading(false);
        }
      }

      const same = sessionStorage.getItem('kyc_address_same');
      if (same === 'true') {
        setSameAsAadhaar('yes');
      } else if (same === 'false') {
        setSameAsAadhaar('no');
        try {
          const saved = JSON.parse(sessionStorage.getItem('kyc_current_address') || 'null');
          if (saved) {
            setStateName(saved.state || '');
            setDistrict(saved.district || '');
            setHouseNo(saved.houseNo || '');
            setStreetAddress(saved.streetAddress || '');
            setPincode(saved.pincode || '');
          }
        } catch {}
      }
    };
    loadAadhaarAddress();
  }, []);

  const handleStateChange = (event) => {
    setStateName(event.target.value);
    setDistrict('');
  };

  const handlePincodeChange = (event) => {
    const value = event.target.value.replace(/\D/g, '');
    if (value.length <= 6) setPincode(value);
  };

  const chooseSameAddress = (value) => {
    setSameAsAadhaar(value);
    setError('');
  };

  const handleContinue = () => {
    setError('');
    if (sameAsAadhaar === null) {
      setError('Please select whether your current address is the same as your Aadhaar address.');
      return;
    }

    if (sameAsAadhaar === 'yes') {
      if (!aadhaarAddress) {
        setError('Your verified Aadhaar address is unavailable. Please verify Aadhaar again.');
        return;
      }
      sessionStorage.setItem('kyc_address_same', 'true');
      sessionStorage.setItem('kyc_aadhaar_address', JSON.stringify(aadhaarAddress));
      sessionStorage.removeItem('kyc_current_address');
      navigate('/verify-pan');
      return;
    }

    if (!stateName) return setError('Please select your State.');
    if (!district) return setError('Please select your District.');
    if (!houseNo.trim()) return setError('Please enter House / Flat No., Building Name.');
    if (!streetAddress.trim()) return setError('Please enter Street Address / Area / Landmark.');
    if (pincode.length !== 6) return setError('Please enter a valid 6-digit PIN Code.');

    sessionStorage.setItem('kyc_address_same', 'false');
    sessionStorage.setItem('kyc_current_address', JSON.stringify({
      state: stateName,
      district,
      houseNo,
      streetAddress,
      pincode
    }));
    navigate('/verify-pan');
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <Stepper currentStep={2} />
        <div className="card" style={{ maxWidth: 540, margin: '0 auto' }}>
          <h1 className="title-lg">Address Verification</h1>
          <p className="subtitle">Confirm your current communication address for KYC verification.</p>

          <div className="card-grey" style={{ marginTop: 20, backgroundColor: '#F0F5FA', borderColor: '#C9D8EF', padding: 16 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, color: '#244D86' }}>Aadhaar Address</h3>
            {addressLoading ? (
              <p style={{ margin: 0, color: '#667085', fontSize: 14 }}>Loading verified Aadhaar address...</p>
            ) : aadhaarAddress ? (
              <p style={{ margin: 0, color: '#344054', fontSize: 14, lineHeight: 1.55 }}>
                {addressLines(aadhaarAddress).join(', ')}
              </p>
            ) : (
              <p style={{ margin: 0, color: '#B42318', fontSize: 14 }}>Verified Aadhaar address is unavailable.</p>
            )}
          </div>

          <div className="form-group" style={{ marginTop: 24, marginBottom: 24 }}>
            <label className="form-label" style={{ fontSize: 15, fontWeight: 600 }}>
              Is your current address the same as your Aadhaar address?
            </label>
            <div className="radio-group" style={{ display: 'flex', gap: 20, marginTop: 10 }}>
              {['yes', 'no'].map((value) => (
                <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', borderRadius: 8, border: sameAsAadhaar === value ? '2px solid #2D5F9E' : '1px solid #D0D5DD', backgroundColor: sameAsAadhaar === value ? '#F0F5FA' : '#FFF', cursor: 'pointer', fontWeight: 600 }}>
                  <input type="radio" name="sameAsAadhaar" value={value} checked={sameAsAadhaar === value} onChange={() => chooseSameAddress(value)} />
                  {value === 'yes' ? 'Yes' : 'No'}
                </label>
              ))}
            </div>
          </div>

          {sameAsAadhaar === 'no' && (
            <div className="current-address-form" style={{ borderTop: '1px solid #EAECF0', paddingTop: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 16 }}>Current Address Details</h3>
              <div className="form-group">
                <label className="form-label">State<RequiredMark /></label>
                <select className="form-select" value={stateName} onChange={handleStateChange} required>
                  <option value="">Select State</option>
                  {indiaStatesDistricts.map((state) => <option key={state.code} value={state.name}>{state.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">District<RequiredMark /></label>
                <select className="form-select" value={district} onChange={(event) => setDistrict(event.target.value)} disabled={!stateName} required>
                  <option value="">{stateName ? 'Select District' : 'Select State First'}</option>
                  {districts.map((item) => <option key={item.code} value={item.name}>{item.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">House / Flat No., Building Name<RequiredMark /></label>
                <input className="form-input" type="text" value={houseNo} onChange={(event) => setHouseNo(event.target.value)} placeholder="e.g. Flat 302, Green Acres" required />
              </div>
              <div className="form-group">
                <label className="form-label">Street Address / Area / Landmark<RequiredMark /></label>
                <input className="form-input" type="text" value={streetAddress} onChange={(event) => setStreetAddress(event.target.value)} placeholder="e.g. MG Road, Near City Mall" required />
              </div>
              <div className="form-group">
                <label className="form-label">PIN Code<RequiredMark /></label>
                <input
                  className="form-input"
                  type="text"
                  inputMode="numeric"
                  value={pincode}
                  onChange={handlePincodeChange}
                  maxLength={6}
                  required
                  placeholder="6-digit PIN code"
                  autoComplete="postal-code"
                  style={{ borderColor: error && error.toLowerCase().includes('pin') ? 'var(--error-red)' : undefined }}
                />
                {error && error.toLowerCase().includes('pin') && (
                  <p style={{ margin: '4px 0 0', color: 'var(--error-red)', fontSize: 12 }}>{error}</p>
                )}
              </div>
            </div>
          )}

          {error && <p className="error-text" style={{ marginTop: 12 }}>{error}</p>}
          <div className="btn-row" style={{ marginTop: 24 }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/verify-aadhaar')}>Back</button>
            <button type="button" className="btn btn-primary" disabled={addressLoading} onClick={handleContinue}>Continue to PAN Verification</button>
          </div>
        </div>
      </div>
    </>
  );
}
