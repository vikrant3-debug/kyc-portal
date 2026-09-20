// frontend/src/services/api.js
// Central axios instance + API helper functions.

import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' }
});

// Attach current token (customer or admin) automatically
api.interceptors.request.use((config) => {
  const adminToken = sessionStorage.getItem('admin_token');
  const kycToken = sessionStorage.getItem('kyc_token');
  
  if (config.url.startsWith('/admin')) {
    if (adminToken) {
      config.headers.Authorization = `Bearer ${adminToken}`;
    }
  } else if (kycToken) {
    config.headers.Authorization = `Bearer ${kycToken}`;
  }
  return config;
});


// ---------- Customer Auth (Step 1 & 2) ----------
export const getCaptcha = () => api.get('/captcha');
export const login = (payload) => api.post('/login', payload); // { customerNumber, mobileNumber, captchaInput, captchaToken, termsAccepted }
export const verifyLoginOtp = (otp) => api.post('/verify-login-otp', { otp });
export const resendLoginOtp = () => api.post('/resend-login-otp');

// ---------- Customer info (Step 3 & 4) ----------
export const requestPanVerification = (panNumber) => api.post('/verify-pan', { panNumber });
export const confirmPanVerification = (panNumber, otp) => api.post('/verify-pan/confirm', { panNumber, otp });
export const requestAadhaarVerification = (aadhaarNumber) => api.post('/verify-aadhaar', { aadhaarNumber });
export const confirmAadhaarVerification = (aadhaarNumber, otp) => api.post('/verify-aadhaar/confirm', { aadhaarNumber, otp });

export const saveCustomerDetails = (payload) => api.post('/customer-details', payload);
export const updateCustomerDetails = (payload) => api.put('/customer-details', payload);
export const getCustomerDetails = () => api.get('/customer-details');

// ---------- Documents (Step 5) ----------
export const uploadDocuments = (formData) =>
  api.post('/upload-documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } });

// ---------- Final submit (Step 6) ----------
export const submitKyc = (payload) => api.post('/submit-kyc', typeof payload === 'object' ? payload : { declarationAccepted: payload });

// ---------- Activity logs ----------
export const getActivityLogs = () => api.get('/activity-logs');

// ---------- Admin Portal APIs ----------
export const adminLogin = (username, password) => api.post('/admin/login', { username, password });
export const verifyAdminOtp = (otp) => api.post('/admin/verify-otp', { otp });
export const resendAdminOtp = () => api.post('/admin/resend-otp');
export const getAdminKycRequests = () => api.get('/admin/kyc-requests');
export const updateAdminKycStatus = (id, status) => api.put(`/admin/kyc-requests/${id}/status`, { status });
export const getAdminAuditLogs = () => api.get('/admin/activity-logs');
export const logAdminAction = (action, description, customerId) =>
  api.post('/admin/log-action', { action, description, customerId });
export const getAdminDocumentUrl = (filename) => {
  const token = sessionStorage.getItem('admin_token') || '';
  return `/api/admin/documents/${filename}?token=${token}`;
};
export const getAdminDocumentDownloadUrl = (filename) => {
  const token = sessionStorage.getItem('admin_token') || '';
  return `/api/admin/documents/${filename}/download?token=${token}`;
};

export default api;


