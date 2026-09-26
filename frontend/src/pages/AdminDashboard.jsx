// frontend/src/pages/AdminDashboard.jsx
// Admin Dashboard for viewing customer KYC requests, rendered document images,
// updating request status, and viewing Security Audit Logs with client IP tracking.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import {
  getAdminKycRequests,
  updateAdminKycStatus,
  getAdminAuditLogs,
  getAdminUsers,
  createAdminUser,
  getAdminDocument,
  downloadAdminDocument,
  logAdminAction
} from '../services/api';

// Fixed rejection reasons shown to the admin when rejecting a KYC request.
const REJECTION_REASONS = [
  { value: 'INVALID_DOCUMENT', label: 'Invalid document' },
  { value: 'INVALID_CUSTOMER', label: 'Invalid customer' }
];

// KYC requests are grouped into three review tabs. "Pending" covers everything
// that still needs an admin decision (newly submitted + in review).
const REQUEST_TABS = [
  { key: 'pending', label: 'Pending', statuses: ['SUBMITTED', 'IN_REVIEW'] },
  { key: 'approved', label: 'Approved', statuses: ['APPROVED'] },
  { key: 'rejected', label: 'Rejected', statuses: ['REJECTED'] }
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const adminUsername = sessionStorage.getItem('admin_username') || 'Admin';
  const adminRole = sessionStorage.getItem('admin_role') || 'KYC_ADMIN';
  const isSuperAdmin = adminRole === 'SUPER_ADMIN';

  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'audit' | 'users'
  const [requests, setRequests] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  // Audit log filters + pagination (applied server-side, never all rows at once)
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditPageSize] = useState(20);
  const [auditFromDate, setAuditFromDate] = useState('');
  const [auditToDate, setAuditToDate] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');

  // Admin Users management state (super admin only)
  const [adminUsers, setAdminUsers] = useState([]);
  const [newUser, setNewUser] = useState({ username: '', password: '', fullName: '', mobileNumber: '', role: 'KYC_ADMIN' });
  const [creatingUser, setCreatingUser] = useState(false);
  const [usersMessage, setUsersMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Filtering & Detail view state
  const [requestTab, setRequestTab] = useState('pending'); // 'pending' | 'approved' | 'rejected'
  // (replaced by auditFromDate/auditToDate/auditActionFilter server-side filters)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  // Draft picks inside the detail modal: nothing is saved until Apply is clicked.
  const [draftStatus, setDraftStatus] = useState('');
  const [draftRejectionReason, setDraftRejectionReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Expanded Image Modal state
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [documentUrls, setDocumentUrls] = useState({});

  useEffect(() => {
    let cancelled = false;
    const urls = [];
    setDocumentUrls({});
    const loadDocumentPreviews = async () => {
      if (!selectedRequest?.documents?.length) return;
      const results = await Promise.allSettled(
        selectedRequest.documents.map(async (doc) => {
          const response = await getAdminDocument(doc.file_path);
          const url = URL.createObjectURL(response.data);
          urls.push(url);
          return [doc.id, url];
        })
      );
      const entries = results
        .filter((r) => r.status === 'fulfilled' && r.value)
        .map((r) => r.value);
      if (!cancelled) setDocumentUrls(Object.fromEntries(entries));
    };
    loadDocumentPreviews().catch((err) => {
      console.error('Error loading previews:', err);
    });
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [selectedRequest?.id]);

  // KYC application list: latest 50, optionally narrowed by a submitted-date
  // window of at most 30 days (validated here and on the server).
  const KYC_LIST_MAX_RANGE_DAYS = 30;
  const [reqFromDate, setReqFromDate] = useState('');
  const [reqToDate, setReqToDate] = useState('');

  const loadRequests = async (fromDate = reqFromDate, toDate = reqToDate) => {
    if (fromDate && toDate) {
      const spanDays = (new Date(`${toDate}T23:59:59`) - new Date(`${fromDate}T00:00:00`)) / (24 * 60 * 60 * 1000);
      if (spanDays > KYC_LIST_MAX_RANGE_DAYS) {
        setError('Date range cannot exceed 30 days');
        return;
      }
      if (spanDays < 0) {
        setError('From date must be on or before the To date');
        return;
      }
    }
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      const res = await getAdminKycRequests(params);
      setRequests(res.data.requests || []);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        sessionStorage.removeItem('admin_token');
        navigate('/admin/login');
      } else {
        setError(err.response?.data?.message || 'Failed to load KYC requests');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async (page = auditPage, { fromDate = auditFromDate, toDate = auditToDate, action = auditActionFilter } = {}) => {
    setLoading(true);
    setError('');
    try {
      const params = { page, pageSize: auditPageSize, action };
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      const res = await getAdminAuditLogs(params);
      setAuditLogs(res.data.logs || []);
      setAuditTotal(res.data.total || 0);
      setAuditTotalPages(res.data.totalPages || 1);
      setAuditPage(res.data.page || 1);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        sessionStorage.removeItem('admin_token');
        navigate('/admin/login');
      } else {
        setError('Failed to load security audit logs');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'requests') loadRequests();
    else if (activeTab === 'audit') loadAuditLogs(1);
    else if (activeTab === 'users' && isSuperAdmin) loadAdminUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleLogout = () => {
    sessionStorage.removeItem('admin_token');
    sessionStorage.removeItem('admin_username');
    sessionStorage.removeItem('admin_role');
    navigate('/admin/login');
  };

  // ---- Admin Users management (SUPER_ADMIN only) ----
  const loadAdminUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminUsers();
      setAdminUsers(res.data.admins || []);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        sessionStorage.removeItem('admin_token');
        navigate('/admin/login');
      } else {
        setError('Failed to load admin users');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAdminUser = async (e) => {
    e.preventDefault();
    setUsersMessage('');
    if (!newUser.username.trim() || !newUser.password || !newUser.mobileNumber.trim()) {
      setUsersMessage('Username, password and mobile number are required');
      return;
    }
    if (newUser.password.length < 8) {
      setUsersMessage('Password must be at least 8 characters');
      return;
    }
    if (!/^\d{10}$/.test(newUser.mobileNumber.trim())) {
      setUsersMessage('Mobile number must be exactly 10 digits');
      return;
    }
    setCreatingUser(true);
    try {
      const res = await createAdminUser({
        username: newUser.username.trim(),
        password: newUser.password,
        fullName: newUser.fullName.trim(),
        mobileNumber: newUser.mobileNumber.trim(),
        role: newUser.role
      });
      setUsersMessage(res.data.message || 'Admin user created');
      setNewUser({ username: '', password: '', fullName: '', mobileNumber: '', role: 'KYC_ADMIN' });
      loadAdminUsers();
    } catch (err) {
      setUsersMessage(err.response?.data?.message || 'Failed to create admin user');
    } finally {
      setCreatingUser(false);
    }
  };

  const openRequestDetail = (req) => {
    setSelectedRequest(req);
    // The modal drafts start from the request's current persisted state.
    setDraftStatus(req.status);
    setDraftRejectionReason(req.status === 'REJECTED' ? (req.rejectionReason || '') : '');
    setStatusMessage('');
    // Explicitly record application review in audit logs
    logAdminAction(
      'ADMIN_REVIEW_APPLICATION',
      `Admin reviewed Application ${req.requestId} for Customer ${req.customerNumber}`,
      req.userId
    ).catch(() => {});
  };

  const closeRequestDetail = () => {
    setSelectedRequest(null);
    setDraftStatus('');
    setDraftRejectionReason('');
    setStatusMessage('');
  };

  const handleApplyStatus = async () => {
    if (!selectedRequest || draftStatus === selectedRequest.status && draftStatus !== 'REJECTED') {
      return;
    }
    if (draftStatus === 'REJECTED' && !draftRejectionReason) {
      setStatusMessage('Please select a rejection reason first');
      return;
    }
    setUpdatingStatus(true);
    setStatusMessage('');
    try {
      await updateAdminKycStatus(selectedRequest.id, draftStatus, draftStatus === 'REJECTED' ? draftRejectionReason : null);
      setStatusMessage(`Status updated to ${draftStatus}`);
      loadRequests();
      setSelectedRequest({ ...selectedRequest, status: draftStatus, rejectionReason: draftStatus === 'REJECTED' ? draftRejectionReason : null });
    } catch (err) {
      setStatusMessage(err.response?.data?.message || 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleOpenDoc = async (doc, title) => {
    let docUrl = documentUrls[doc.id];
    if (!docUrl) {
      const response = await getAdminDocument(doc.file_path);
      docUrl = URL.createObjectURL(response.data);
    }
    setPreviewImageUrl(docUrl);
    setPreviewDoc(doc);
    setPreviewTitle(title);

  };

  const handleDownloadDoc = async (doc) => {
    const response = await downloadAdminDocument(doc.file_path);
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = doc.file_path;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // Per-tab counts and the filtered list for the active status tab
  const activeRequestTab = REQUEST_TABS.find((t) => t.key === requestTab) || REQUEST_TABS[0];
  const tabCounts = Object.fromEntries(
    REQUEST_TABS.map((t) => [t.key, requests.filter((r) => t.statuses.includes(r.status)).length])
  );

  // Filter requests
  const filteredRequests = requests.filter((r) => {
    const matchesStatus = activeRequestTab.statuses.includes(r.status);
    const matchesSearch =
      !searchTerm ||
      r.customerNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.requestId.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  // Filter audit logs
  // (Audit filtering + pagination happen on the server; the client renders results only.)
  const filteredLogs = auditLogs;

  const getActionBadge = (action) => {
    switch (action) {
      case 'ADMIN_VIEW_DOCUMENT':
        return { label: 'VIEW DOCUMENT', bg: '#EAF1FB', color: '#2D5F9E' };
      case 'ADMIN_DOWNLOAD_DOCUMENT':
        return { label: 'DOWNLOAD DOC', bg: '#F3E8FF', color: '#7E22CE' };
      case 'ADMIN_REVIEW_APPLICATION':
        return { label: 'REVIEW APP', bg: '#FEF3C7', color: '#B45309' };
      case 'ADMIN_UPDATE_STATUS':
        return { label: 'UPDATE STATUS', bg: '#DCFCE7', color: '#15803D' };
      case 'ADMIN_LOGIN_SUCCESS':
      case 'ADMIN_LOGIN_INIT':
        return { label: 'ADMIN AUTH', bg: '#EEF2FF', color: '#4338CA' };
      case 'LOGIN':
      case 'OTP_VERIFIED':
      case 'KYC_SUBMITTED':
      case 'AADHAAR_VERIFIED':
      case 'PAN_VERIFIED':
        return { label: action, bg: '#F1F5F9', color: '#334155' };
      default:
        return { label: action, bg: '#F3F4F6', color: '#4B5563' };
    }
  };

  return (
    <>
      <Navbar />
      <div style={{ padding: '20px 24px', maxWidth: 1240, margin: '0 auto' }}>
        {/* Admin Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexWrap: 'wrap', gap: 12, marginBottom: 20, paddingBottom: 16,
          borderBottom: '2px solid var(--border-grey)'
        }}>
          <div>
            <span className="badge-verified" style={{ background: '#2D5F9E', color: '#fff', fontSize: 11, marginBottom: 4 }}>
              KAIJS BANK AUDIT PORTAL
            </span>
            <h1 className="title-lg" style={{ margin: '4px 0 0 0', fontSize: 24 }}>KYC Management Dashboard</h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Logged in as: <strong>{adminUsername}</strong>
              <span style={{
                marginLeft: 8, padding: '2px 10px', borderRadius: 12,
                fontSize: 11, fontWeight: 700,
                background: isSuperAdmin ? '#FEF3C7' : '#EAF1FB',
                color: isSuperAdmin ? '#B45309' : '#2D5F9E'
              }}>
                {isSuperAdmin ? 'SUPER ADMIN' : 'KYC ADMIN'}
              </span>
            </p>
          </div>
          <button className="btn btn-outline-small" onClick={handleLogout} style={{ color: 'var(--error-red)', borderColor: 'var(--error-red)', fontWeight: 600 }}>
            Logout Admin
          </button>
        </div>

        {/* Tab Selector */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
          <button
            className={`btn ${activeTab === 'requests' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('requests')}
            style={{ width: 'auto', padding: '10px 24px', minHeight: 42, fontWeight: 600 }}
          >
            KYC Applications ({requests.length})
          </button>
          <button
            className={`btn ${activeTab === 'audit' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('audit')}
            style={{ width: 'auto', padding: '10px 24px', minHeight: 42, fontWeight: 600 }}
          >
            Security Audit Logs{!isSuperAdmin ? ' (My Activity)' : ''}
          </button>
          {isSuperAdmin && (
            <button
              className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('users')}
              style={{ width: 'auto', padding: '10px 24px', minHeight: 42, fontWeight: 600 }}
            >
              Admin Users ({adminUsers.length})
            </button>
          )}
        </div>

        {error && <p className="error-text">{error}</p>}

        {/* TAB 1: KYC Applications */}
        {activeTab === 'requests' && (
          <div>
            {/* Status tabs: Pending / Approved / Rejected */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
              {REQUEST_TABS.map((tab) => (
                <button
                  key={tab.key}
                  className={`btn ${requestTab === tab.key ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setRequestTab(tab.key)}
                  style={{ width: 'auto', padding: '10px 24px', minHeight: 42, fontWeight: 600 }}
                >
                  {tab.label} ({tabCounts[tab.key]})
                </button>
              ))}
            </div>

            {/* Filters: date window (max 30 days) + search + refresh */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dark)' }}>From:</label>
              <input
                type="date"
                className="form-input"
                style={{ width: 160, minHeight: 42, padding: '8px 14px' }}
                value={reqFromDate}
                max={reqToDate || undefined}
                onChange={(e) => setReqFromDate(e.target.value)}
              />
              <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dark)' }}>To:</label>
              <input
                type="date"
                className="form-input"
                style={{ width: 160, minHeight: 42, padding: '8px 14px' }}
                value={reqToDate}
                min={reqFromDate || undefined}
                onChange={(e) => setReqToDate(e.target.value)}
              />
              <button
                className="btn btn-primary"
                onClick={() => loadRequests()}
                style={{ width: 'auto', minHeight: 42, padding: '8px 20px', fontSize: 13 }}
              >
                Apply
              </button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setReqFromDate('');
                  setReqToDate('');
                  loadRequests('', '');
                }}
                style={{ width: 'auto', minHeight: 42, padding: '8px 20px', fontSize: 13 }}
              >
                Clear
              </button>
              <input
                className="form-input"
                style={{ width: 240, minHeight: 42, padding: '8px 14px' }}
                placeholder="Search Customer / Request ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px 0' }}>
              Showing latest {Math.min(filteredRequests.length, 50)} of {filteredRequests.length} applications in this tab (max 50; date range limited to 30 days).
            </p>

            {loading ? (
              <p className="subtitle">Loading applications...</p>
            ) : filteredRequests.length === 0 ? (
              <div className="card-grey" style={{ textAlign: 'center', padding: 30 }}>
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>No KYC requests found.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto', background: '#fff', borderRadius: 12, boxShadow: 'var(--shadow-soft)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr style={{ background: '#EAF1FB', textAlign: 'left', borderBottom: '2px solid var(--border-grey)' }}>
                      <th style={{ padding: '12px 16px' }}>Request ID</th>
                      <th style={{ padding: '12px 16px' }}>Customer No.</th>
                      <th style={{ padding: '12px 16px' }}>Registered Mobile</th>
                      <th style={{ padding: '12px 16px' }}>Submitted Date</th>
                      <th style={{ padding: '12px 16px' }}>Status</th>
                      <th style={{ padding: '12px 16px', textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((req) => {
                      const statusColors = {
                        SUBMITTED: '#2D5F9E',
                        IN_REVIEW: '#dcae2b',
                        APPROVED: '#1E8E3E',
                        REJECTED: '#D93025'
                      };
                      return (
                        <tr key={req.id} style={{ borderBottom: '1px solid var(--border-grey)' }}>
                          <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--primary-blue)' }}>{req.requestId}</td>
                          <td style={{ padding: '12px 16px', fontWeight: 600 }}>{req.customerNumber}</td>
                          <td style={{ padding: '12px 16px' }}>{req.registeredMobile}</td>
                          <td style={{ padding: '12px 16px' }}>{new Date(req.submittedAt).toLocaleString()}</td>
                          <td style={{ padding: '12px 16px' }}>
                            <span style={{
                              background: `${statusColors[req.status]}18`,
                              color: statusColors[req.status],
                              padding: '5px 12px',
                              borderRadius: 12,
                              fontWeight: 700,
                              fontSize: 12
                            }}>
                              {req.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                            <button
                              className="btn btn-outline-small"
                              onClick={() => openRequestDetail(req)}
                              style={{ fontWeight: 600 }}
                            >
                              Review &amp; View Images
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Security Audit Logs */}
        {activeTab === 'audit' && (
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 16
            }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dark)' }}>From:</label>
                <input
                  type="date"
                  className="form-input"
                  style={{ width: 160, minHeight: 40, padding: '6px 12px' }}
                  value={auditFromDate}
                  max={auditToDate || undefined}
                  onChange={(e) => setAuditFromDate(e.target.value)}
                />
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dark)' }}>To:</label>
                <input
                  type="date"
                  className="form-input"
                  style={{ width: 160, minHeight: 40, padding: '6px 12px' }}
                  value={auditToDate}
                  min={auditFromDate || undefined}
                  onChange={(e) => setAuditToDate(e.target.value)}
                />
                <select
                  className="form-select"
                  style={{ width: 200, minHeight: 40, padding: '6px 12px' }}
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                >
                  <option value="ALL">All Actions</option>
                  <option value="VIEW">Document Views</option>
                  <option value="DOWNLOAD">Document Downloads</option>
                  <option value="REVIEW">Application Reviews</option>
                  <option value="STATUS">Status Updates</option>
                  <option value="AUTH">Authentication &amp; OTP</option>
                </select>
                <button
                  className="btn btn-primary"
                  onClick={() => loadAuditLogs(1)}
                  style={{ width: 'auto', minHeight: 40, padding: '8px 20px', fontSize: 13 }}
                >
                  Apply Filters
                </button>
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setAuditFromDate('');
                    setAuditToDate('');
                    setAuditActionFilter('ALL');
                    loadAuditLogs(1, { fromDate: '', toDate: '', action: 'ALL' });
                  }}
                  style={{ width: 'auto', minHeight: 40, padding: '8px 20px', fontSize: 13 }}
                >
                  Clear
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Showing {auditLogs.length} of {auditTotal} log entries
              </span>
              <button
                className="btn btn-outline-small"
                onClick={() => loadAuditLogs()}
                style={{ minHeight: 38, padding: '6px 16px' }}
              >
                Refresh Logs
              </button>
            </div>

            <div className="info-banner" style={{ marginBottom: 16, fontSize: 13 }}>
              {isSuperAdmin ? (
                <>
                  <strong>Security Audit Compliance:</strong> Full client IP addresses and timestamps are recorded for every review, document view, download, status update, and authentication event. As Super Admin you can see the entire audit trail, including other admins' activity.
                </>
              ) : (
                <>
                  <strong>My Activity Log:</strong> As a KYC Admin you can view your own audit trail only. Document reviews, downloads and status decisions you perform are recorded with full client IP addresses and timestamps.
                </>
              )}
            </div>

            {loading ? (
              <p className="subtitle">Loading audit logs...</p>
            ) : filteredLogs.length === 0 ? (
              <div className="card-grey" style={{ textAlign: 'center', padding: 30 }}>
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>No logs found for the selected filters.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto', background: '#fff', borderRadius: 12, boxShadow: 'var(--shadow-soft)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#EAF1FB', textAlign: 'left', borderBottom: '2px solid var(--border-grey)' }}>
                      <th style={{ padding: '12px 14px' }}>Timestamp</th>
                      <th style={{ padding: '12px 14px' }}>Actor</th>
                      <th style={{ padding: '12px 14px' }}>Action Type</th>
                      <th style={{ padding: '12px 14px' }}>Activity Details</th>
                      <th style={{ padding: '12px 14px' }}>IP Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((log) => {
                      const badge = getActionBadge(log.action);
                      return (
                        <tr key={log.id} style={{ borderBottom: '1px solid var(--border-grey)' }}>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: 12 }}>
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                            {log.admin_username ? (
                              <span style={{ color: '#2D5F9E', fontWeight: 700 }}>Admin ({log.admin_username})</span>
                            ) : log.customer_number ? (
                              <span>Cust: {log.customer_number}</span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>Customer</span>
                            )}
                          </td>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{
                              background: badge.bg,
                              color: badge.color,
                              padding: '4px 10px',
                              borderRadius: 8,
                              fontWeight: 700,
                              fontSize: 11,
                              display: 'inline-block'
                            }}>
                              {badge.label}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: 'var(--text-dark)' }}>
                            {log.description}
                          </td>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{
                              background: '#F0F5FA',
                              border: '1px solid #D0E2FF',
                              padding: '3px 10px',
                              borderRadius: 6,
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: 12,
                              color: '#1F2937'
                            }}>
                              {log.ip_address || '127.0.0.1 (Localhost / Office LAN)'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination controls */}
            {!loading && auditTotal > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
                <button
                  className="btn btn-outline-small"
                  disabled={auditPage <= 1}
                  onClick={() => loadAuditLogs(auditPage - 1)}
                  style={{ width: 'auto', minHeight: 40, padding: '8px 20px' }}
                >
                  ← Previous
                </button>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dark)' }}>
                  Page {auditPage} of {auditTotalPages}
                </span>
                <button
                  className="btn btn-outline-small"
                  disabled={auditPage >= auditTotalPages}
                  onClick={() => loadAuditLogs(auditPage + 1)}
                  style={{ width: 'auto', minHeight: 40, padding: '8px 20px' }}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Admin Users (SUPER_ADMIN only) */}
        {activeTab === 'users' && isSuperAdmin && (
          <div>
            <div className="card" style={{ boxShadow: 'var(--shadow-soft)', marginBottom: 24, padding: 24 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600, color: '#101828', margin: '0 0 4px 0' }}>Add New Admin User</h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 16px 0' }}>
                New admins sign in with username, password and a mobile OTP sent to the number below.
              </p>
              <form onSubmit={handleCreateAdminUser} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Username *</label>
                  <input className="form-input" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} placeholder="e.g. kyc.officer2" autoComplete="off" />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Full Name</label>
                  <input className="form-input" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} placeholder="e.g. Priya Sharma" />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Mobile Number * (for OTP)</label>
                  <input className="form-input" inputMode="numeric" maxLength={10} value={newUser.mobileNumber} onChange={(e) => setNewUser({ ...newUser, mobileNumber: e.target.value.replace(/\D/g, '') })} placeholder="10-digit mobile number" />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Password * (min 8 chars)</label>
                  <input className="form-input" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} placeholder="Set an initial password" />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Role *</label>
                  <select className="form-select" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                    <option value="KYC_ADMIN">KYC Admin (review & approve/reject)</option>
                    <option value="SUPER_ADMIN">Super Admin (full access)</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary" disabled={creatingUser}>
                    {creatingUser ? 'Creating...' : 'Create Admin User'}
                  </button>
                </div>
              </form>
              {usersMessage && (
                <p style={{ fontSize: 13, fontWeight: 600, marginTop: 12, color: usersMessage.startsWith('Failed') || usersMessage.includes('required') || usersMessage.includes('must be') || usersMessage.includes('taken') ? 'var(--error-red)' : 'var(--success-green)' }}>
                  {usersMessage}
                </p>
              )}
            </div>

            <div style={{ overflowX: 'auto', background: '#fff', borderRadius: 12, boxShadow: 'var(--shadow-soft)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ background: '#EAF1FB', textAlign: 'left', borderBottom: '2px solid var(--border-grey)' }}>
                    <th style={{ padding: '12px 16px' }}>Username</th>
                    <th style={{ padding: '12px 16px' }}>Full Name</th>
                    <th style={{ padding: '12px 16px' }}>Mobile</th>
                    <th style={{ padding: '12px 16px' }}>Role</th>
                    <th style={{ padding: '12px 16px' }}>Status</th>
                    <th style={{ padding: '12px 16px' }}>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {adminUsers.map((u) => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-grey)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--primary-blue)' }}>{u.username}</td>
                      <td style={{ padding: '12px 16px' }}>{u.full_name || '—'}</td>
                      <td style={{ padding: '12px 16px' }}>{u.mobile_number}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '4px 10px', borderRadius: 8, fontWeight: 700, fontSize: 11,
                          background: u.admin_role === 'SUPER_ADMIN' ? '#FEF3C7' : '#EAF1FB',
                          color: u.admin_role === 'SUPER_ADMIN' ? '#B45309' : '#2D5F9E'
                        }}>
                          {u.admin_role}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ color: u.is_active ? 'var(--success-green)' : 'var(--error-red)', fontWeight: 600 }}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: 12 }}>{new Date(u.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* CUSTOMER DETAIL & IMAGES MODAL */}
      {selectedRequest && (
        <div className="modal-overlay" style={{ alignItems: 'flex-start', paddingTop: 40, overflowY: 'auto' }}>
          <div className="modal-box" style={{ maxWidth: 760, textAlign: 'left', width: '95%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="title-lg" style={{ margin: 0, fontSize: 20 }}>
                KYC Application Details &mdash; <span style={{ color: 'var(--primary-blue)' }}>{selectedRequest.requestId}</span>
              </h2>
              <button
                style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--text-muted)' }}
                onClick={closeRequestDetail}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
              <span className="subtitle" style={{ margin: 0 }}>
                Customer No: <strong>{selectedRequest.customerNumber}</strong>
              </span>
              <span className="subtitle" style={{ margin: 0 }}>|</span>
              <span className="subtitle" style={{ margin: 0 }}>
                Reg. Mobile: <strong>{selectedRequest.registeredMobile}</strong>
              </span>
            </div>

            {/* Status Change Control: pick values first, then Apply saves them */}
            <div className="card-grey" style={{ marginBottom: 20 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Update Application Status</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  className="form-select"
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value)}
                  disabled={updatingStatus}
                  style={{ flex: 1, minHeight: 44, minWidth: 180 }}
                >
                  <option value="SUBMITTED">SUBMITTED</option>
                  <option value="IN_REVIEW">IN_REVIEW</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
                {draftStatus === 'REJECTED' && (
                  <select
                    className="form-select"
                    value={draftRejectionReason}
                    onChange={(e) => setDraftRejectionReason(e.target.value)}
                    disabled={updatingStatus}
                    style={{ flex: 1, minHeight: 44, minWidth: 180 }}
                  >
                    <option value="">Select rejection reason</option>
                    {REJECTION_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleApplyStatus}
                  disabled={updatingStatus || (draftStatus === selectedRequest.status && draftStatus !== 'REJECTED')}
                  style={{ width: 'auto', minHeight: 44, padding: '8px 24px' }}
                >
                  {updatingStatus ? 'Saving...' : 'Apply'}
                </button>
              </div>
              {draftStatus === 'REJECTED' && !draftRejectionReason && (
                <p style={{ fontSize: 12, color: 'var(--error-red)', margin: '8px 0 0 0', fontWeight: 600 }}>
                  A rejection reason is required to apply REJECTED status.
                </p>
              )}
              {statusMessage && <p style={{ fontSize: 13, color: draftStatus === 'REJECTED' && statusMessage.startsWith('Please') ? 'var(--error-red)' : 'var(--success-green)', margin: '6px 0 0 0', fontWeight: 600 }}>{statusMessage}</p>}
            </div>

            {/* Customer Details Section */}
            {selectedRequest.customerDetails ? (
              <div style={{ marginBottom: 20 }}>
                <h3 className="section-heading" style={{ marginTop: 0 }}>Customer Profile Data</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, fontSize: 14 }}>
                  <div><strong>Full Name:</strong> {selectedRequest.customerDetails.customerName}</div>
                  <div><strong>Gender:</strong> {selectedRequest.customerDetails.gender}</div>
                  <div><strong>PAN Number:</strong> {selectedRequest.customerDetails.panNumber}</div>
                  <div><strong>Aadhaar Number:</strong> {selectedRequest.customerDetails.aadhaarNumber}</div>
                  <div><strong>Contact Mobile:</strong> {selectedRequest.customerDetails.mobileNumber}</div>
                  <div><strong>Occupation:</strong> {selectedRequest.customerDetails.occupation}</div>
                  <div><strong>Annual Income:</strong> ₹{selectedRequest.customerDetails.annualIncome}</div>
                  <div style={{ gridColumn: '1 / -1' }}><strong>Permanent Address:</strong> {selectedRequest.customerDetails.permanentAddress}</div>
                  <div style={{ gridColumn: '1 / -1' }}><strong>Mailing Address:</strong> {selectedRequest.customerDetails.mailingAddress}</div>
                </div>
              </div>
            ) : (
              <p className="subtitle">No detailed form info submitted yet.</p>
            )}

            {/* Uploaded Document Images Section */}
            <div>
              <h3 className="section-heading">Uploaded Identity Documents</h3>
              {selectedRequest.documents && selectedRequest.documents.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                  {selectedRequest.documents.map((doc) => {
                    const typeLabel = doc.document_type.replace('_', ' ');
                    return (
                      <div key={doc.id} className="upload-box" style={{ padding: 12, margin: 0, background: '#F8FAFC' }}>
                        <label className="form-label" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--primary-blue)', marginBottom: 8 }}>
                          {typeLabel}
                        </label>
                        {documentUrls[doc.id] ? (
                          <img
                            src={documentUrls[doc.id]}
                            alt={typeLabel}
                            className="upload-preview"
                            style={{ cursor: 'pointer', height: 120, width: '100%', objectFit: 'contain', background: '#FFFFFF', borderRadius: 6, border: '1px solid #E2E8F0' }}
                            onClick={() => handleOpenDoc(doc, typeLabel)}
                          />
                        ) : (
                          <div
                            style={{
                              height: 120,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: '#F1F5F9',
                              borderRadius: 6,
                              border: '1px dashed #CBD5E1',
                              color: '#64748B',
                              fontSize: 12
                            }}
                          >
                            Loading image...
                          </div>
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                          <button
                            type="button"
                            className="btn btn-outline-small"
                            style={{ width: '100%', fontSize: 12, minHeight: 36 }}
                            onClick={() => handleOpenDoc(doc, typeLabel)}
                          >
                            View Full Image
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-small"
                            style={{ width: '100%', fontSize: 12, minHeight: 36, color: '#7E22CE', borderColor: '#7E22CE' }}
                            onClick={() => handleDownloadDoc(doc, typeLabel)}
                          >
                            Download File
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="subtitle">No document images uploaded.</p>
              )}
            </div>

            <div style={{ marginTop: 24, textAlign: 'right' }}>
              <button className="btn btn-outline" onClick={closeRequestDetail} style={{ width: 'auto', padding: '8px 24px' }}>
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL IMAGE VIEWER MODAL */}
      {previewImageUrl && (
        <div className="modal-overlay" style={{ zIndex: 200 }} onClick={() => setPreviewImageUrl(null)}>
          <div className="modal-box" style={{ maxWidth: 840, padding: 20 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 className="title-lg" style={{ margin: 0, fontSize: 18 }}>
                {previewTitle} &mdash; <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{selectedRequest?.requestId}</span>
              </h3>
              <button
                style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--text-muted)' }}
                onClick={() => setPreviewImageUrl(null)}
              >
                ✕
              </button>
            </div>
            
            <div style={{ textAlign: 'center', background: '#0F172A', borderRadius: 8, overflow: 'hidden', padding: 12 }}>
              <img
                src={previewImageUrl}
                alt={previewTitle}
                style={{ maxWidth: '100%', maxHeight: '68vh', objectFit: 'contain' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              {previewDoc && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleDownloadDoc(previewDoc, previewTitle)}
                  style={{ width: 'auto', padding: '10px 24px', minHeight: 40, fontSize: 14 }}
                >
                  Download Document File
                </button>
              )}
              <button
                className="btn btn-outline"
                onClick={() => setPreviewImageUrl(null)}
                style={{ width: 'auto', padding: '10px 20px', minHeight: 40, fontSize: 14 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
