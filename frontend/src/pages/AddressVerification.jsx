// frontend/src/pages/AddressVerification.jsx
// Handles Address Verification step in the KYC flow.
// Asks: "Is your current address the same as your Aadhaar address?"
// Yes -> proceed to PAN verification on button click.
// No -> shows State/City dependent dropdowns and detailed address fields.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Stepper from '../components/Stepper';

const CITY_OPTIONS = {
  Maharashtra: [
    'RUI', 'Pune', 'Ajara', 'Jalna', 'Karad', 'Latur', 'PALUS', 'Thane',
    'AKIWAT', 'Hupari', 'KABNUR', 'Mumbai', 'Nashik', 'RUKADI', 'Sangli',
    'Shirol', 'Sulkud', 'Gargoti', 'Kumbhoj', 'Solapur', 'Kolhapur',
    'UCHAGAON', 'Kurundwad', 'Gadhinglaj', 'Jaysingpur', 'Ahilyanagar',
    'Gandhinagar', 'Hatkanangale', 'Ichalkaranji', 'Pattankadoli',
    'Peth Vadgaon', 'Chhatrapati Sambhajinagar'
  ],
  Karnataka: [
    'Hubli', 'ATHANI', 'Nipani', 'BORGAON', 'Belgaum', 'HARUGERI', 'Shirguppi', 'Chikodi'
  ]
};

export default function AddressVerification() {
  const navigate = useNavigate();
  const [sameAsAadhaar, setSameAsAadhaar] = useState(null); // 'yes' | 'no' | null
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [district, setDistrict] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const isSame = sessionStorage.getItem('kyc_address_same');
    if (isSame === 'true') {
      setSameAsAadhaar('yes');
    } else if (isSame === 'false') {
      setSameAsAadhaar('no');
      const savedAddressRaw = sessionStorage.getItem('kyc_current_address');
      if (savedAddressRaw) {
        try {
          const addr = JSON.parse(savedAddressRaw);
          if (addr.state) setStateName(addr.state);
          if (addr.city) setCity(addr.city);
          if (addr.houseNo) setHouseNo(addr.houseNo);
          if (addr.streetAddress) setStreetAddress(addr.streetAddress);
          if (addr.pincode) setPincode(addr.pincode);
          if (addr.district) setDistrict(addr.district);
        } catch (e) {}
      }
    }
  }, []);

  const handleStateChange = (e) => {
    const selectedState = e.target.value;
    setStateName(selectedState);
    setCity(''); // reset dependent city selection
  };

  const handlePincodeChange = (e) => {
    const val = e.target.value.replace(/\D/g, '');
    if (val.length <= 6) setPincode(val);
  };

  const handleContinue = () => {
    setError('');

    if (sameAsAadhaar === null) {
      setError('Please select whether your current address is the same as your Aadhaar address');
      return;
    }

    if (sameAsAadhaar === 'no') {
      if (!stateName) {
        setError('Please select your State');
        return;
      }
      if (!city) {
        setError('Please select your City');
        return;
      }
      if (!houseNo.trim()) {
        setError('Please enter House / Flat No., Building Name');
        return;
      }
      if (!streetAddress.trim()) {
        setError('Please enter Street Address / Area / Landmark');
        return;
      }
      if (!pincode || pincode.length !== 6) {
        setError('Please enter a valid 6-digit PIN Code');
        return;
      }
      if (!district.trim()) {
        setError('Please enter District');
        return;
      }

      sessionStorage.setItem('kyc_address_same', 'false');
      sessionStorage.setItem('kyc_current_address', JSON.stringify({
        state: stateName,
        city,
        houseNo,
        streetAddress,
        pincode,
        district
      }));
    } else {
      sessionStorage.setItem('kyc_address_same', 'true');
    }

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

          <div className="form-group" style={{ marginBottom: 24 }}>
            <label className="form-label" style={{ fontSize: 15, fontWeight: 600 }}>
              Is your current address the same as your Aadhaar address?
            </label>
            <div className="radio-group" style={{ display: 'flex', gap: 20, marginTop: 10 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 20px',
                  borderRadius: 8,
                  border: sameAsAadhaar === 'yes' ? '2px solid #2D5F9E' : '1px solid #D0D5DD',
                  backgroundColor: sameAsAadhaar === 'yes' ? '#F0F5FA' : '#FFF',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                <input
                  type="radio"
                  name="sameAsAadhaar"
                  value="yes"
                  checked={sameAsAadhaar === 'yes'}
                  onChange={() => { setSameAsAadhaar('yes'); setError(''); }}
                />
                Yes
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 20px',
                  borderRadius: 8,
                  border: sameAsAadhaar === 'no' ? '2px solid #2D5F9E' : '1px solid #D0D5DD',
                  backgroundColor: sameAsAadhaar === 'no' ? '#F0F5FA' : '#FFF',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                <input
                  type="radio"
                  name="sameAsAadhaar"
                  value="no"
                  checked={sameAsAadhaar === 'no'}
                  onChange={() => { setSameAsAadhaar('no'); setError(''); }}
                />
                No
              </label>
            </div>
          </div>

          {sameAsAadhaar === 'no' && (
            <div className="current-address-form" style={{ borderTop: '1px solid #EAECF0', paddingTop: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', marginBottom: 16 }}>Current Address Details</h3>

              <div className="form-group">
                <label className="form-label">State</label>
                <select className="form-select" value={stateName} onChange={handleStateChange}>
                  <option value="">Select State</option>
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Karnataka">Karnataka</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">City</label>
                <select
                  className="form-select"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={!stateName}
                >
                  <option value="">{stateName ? 'Select City' : 'Select State First'}</option>
                  {stateName && CITY_OPTIONS[stateName]?.map((cityName) => (
                    <option key={cityName} value={cityName}>{cityName}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">House / Flat No., Building Name</label>
                <input
                  className="form-input"
                  type="text"
                  value={houseNo}
                  onChange={(e) => setHouseNo(e.target.value)}
                  placeholder="e.g. Flat 302, Green Acres"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Street Address / Area / Landmark</label>
                <input
                  className="form-input"
                  type="text"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="e.g. MG Road, Near City Mall"
                />
              </div>

              <div className="form-group">
                <label className="form-label">PIN Code</label>
                <input
                  className="form-input"
                  type="text"
                  value={pincode}
                  onChange={handlePincodeChange}
                  maxLength={6}
                  placeholder="6-digit PIN code"
                />
              </div>

              <div className="form-group">
                <label className="form-label">District</label>
                <input
                  className="form-input"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Enter District"
                />
              </div>
            </div>
          )}

          {error && <p className="error-text" style={{ marginTop: 12 }}>{error}</p>}

          <div className="btn-row" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/verify-aadhaar')}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleContinue}
            >
              Continue to PAN Verification
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
