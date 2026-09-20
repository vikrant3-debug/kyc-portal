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
        <Route path="/verify-aadhaar" element={<ProtectedRoute><AadhaarVerification /></ProtectedRoute>} />
        <Route path="/address-verification" element={<ProtectedRoute><AddressVerification /></ProtectedRoute>} />
        <Route path="/verify-pan" element={<ProtectedRoute><PanVerification /></ProtectedRoute>} />
        <Route path="/aadhaar-pan-link" element={<ProtectedRoute><AadhaarPanLinkage /></ProtectedRoute>} />
        <Route path="/upload-documents" element={<ProtectedRoute><UploadDocuments /></ProtectedRoute>} />
        <Route path="/review-confirm" element={<ProtectedRoute><ReviewConfirm /></ProtectedRoute>} />
        <Route path="/final-submit" element={<ProtectedRoute><FinalSubmit /></ProtectedRoute>} />
        <Route path="/success" element={<ProtectedRoute><SuccessPage /></ProtectedRoute>} />

        {/* Admin Routes */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

