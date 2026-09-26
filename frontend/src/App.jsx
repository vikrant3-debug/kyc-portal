import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import OtpVerification from './pages/OtpVerification';
import AadhaarVerification from './pages/AadhaarVerification';
import AddressVerification from './pages/AddressVerification';
import PanVerification from './pages/PanVerification';
import AadhaarPanLinkage from './pages/AadhaarPanLinkage';
import UploadDocuments from './pages/UploadDocuments';
import ReviewConfirm from './pages/ReviewConfirm';
import FinalSubmit from './pages/FinalSubmit';
import SuccessPage from './pages/SuccessPage';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import KycStatusGate from './components/KycStatusGate';

function ProtectedRoute({ children }) {
  const token = sessionStorage.getItem('kyc_token');
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function AdminProtectedRoute({ children }) {
  const token = sessionStorage.getItem('admin_token');
  if (!token) return <Navigate to="/admin/login" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Customer Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/verify-otp" element={<ProtectedRoute><OtpVerification /></ProtectedRoute>} />
        {/* KycStatusGate blocks customers whose KYC is approved or still under process,
            including the same Aadhaar verified under a different customer number. */}
        <Route path="/verify-aadhaar" element={<ProtectedRoute><KycStatusGate><AadhaarVerification /></KycStatusGate></ProtectedRoute>} />
        <Route path="/address-verification" element={<ProtectedRoute><KycStatusGate><AddressVerification /></KycStatusGate></ProtectedRoute>} />
        <Route path="/verify-pan" element={<ProtectedRoute><KycStatusGate><PanVerification /></KycStatusGate></ProtectedRoute>} />
        <Route path="/aadhaar-pan-link" element={<ProtectedRoute><KycStatusGate><AadhaarPanLinkage /></KycStatusGate></ProtectedRoute>} />
        <Route path="/upload-documents" element={<ProtectedRoute><KycStatusGate><UploadDocuments /></KycStatusGate></ProtectedRoute>} />
        <Route path="/review-confirm" element={<ProtectedRoute><KycStatusGate><ReviewConfirm /></KycStatusGate></ProtectedRoute>} />
        <Route path="/final-submit" element={<Navigate to="/review-confirm" replace />} />
        <Route path="/success" element={<ProtectedRoute><SuccessPage /></ProtectedRoute>} />

        {/* Admin Routes */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

