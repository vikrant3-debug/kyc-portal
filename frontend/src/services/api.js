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
export const confirmAadhaarVerification = (aadhaarNumber, otp) =>
  api.post('/verify-aadhaar/confirm', { aadhaarNumber, otp });
export const getVerifiedAadhaarProfile = () => api.get('/aadhaar-profile');
export const confirmAadhaarPanLinkage = () => api.post('/confirm-aadhaar-pan-linkage', { linked: true });
export const getAadhaarPanLinkage = () => api.get('/aadhaar-pan-linkage');

export const saveCustomerDetails = (payload) => api.post('/customer-details', payload);
export const updateCustomerDetails = (payload) => api.put('/customer-details', payload);
export const getCustomerDetails = () => api.get('/customer-details');

// ---------- Documents (Step 5) ----------
export const uploadDocuments = (formData) =>
  api.post('/upload-documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } });

// ---------- Final submit (Step 6) ----------
export const submitKyc = (payload) => api.post('/submit-kyc', typeof payload === 'object' ? payload : { declarationAccepted: payload });
export const getKycStatus = () => api.get('/kyc-status');

// ---------- Activity logs ----------
export const getActivityLogs = () => api.get('/activity-logs');

// ---------- Admin Portal APIs ----------
export const adminLogin = (username, password, captchaInput, captchaToken) => api.post('/admin/login', { username, password, captchaInput, captchaToken });
export const verifyAdminOtp = (otp) => api.post('/admin/verify-otp', { otp });
export const resendAdminOtp = () => api.post('/admin/resend-otp');
export const getAdminKycRequests = (params) => api.get('/admin/kyc-requests', { params });
export const updateAdminKycStatus = (id, status, rejectionReason) => api.put(`/admin/kyc-requests/${id}/status`, { status, rejectionReason });
export const getAdminAuditLogs = (params) => api.get('/admin/activity-logs', { params });
export const getAdminUsers = () => api.get('/admin/users');
export const createAdminUser = (payload) => api.post('/admin/users', payload);
export const logAdminAction = (action, description, customerId) =>
  api.post('/admin/log-action', { action, description, customerId });
// Fetch document bytes through Axios so the JWT stays in the Authorization
// header instead of being exposed in a URL, browser history, or referrer.
export const getAdminDocument = (filename) =>
  api.get(`/admin/documents/${encodeURIComponent(filename)}`, { responseType: 'blob' });
export const downloadAdminDocument = (filename) =>
  api.get(`/admin/documents/${encodeURIComponent(filename)}/download`, { responseType: 'blob' });

export default api;
