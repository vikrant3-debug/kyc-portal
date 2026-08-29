import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import OtpVerification from './pages/OtpVerification';
import CustomerInfo from './pages/CustomerInfo';
import ChangeDetails from './pages/ChangeDetails';
import UploadDocuments from './pages/UploadDocuments';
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
        <Route path="/customer-info" element={<ProtectedRoute><CustomerInfo /></ProtectedRoute>} />
        <Route path="/change-details" element={<ProtectedRoute><ChangeDetails /></ProtectedRoute>} />
        <Route path="/upload-documents" element={<ProtectedRoute><UploadDocuments /></ProtectedRoute>} />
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

