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
  getAdminDocument,
  downloadAdminDocument,
  logAdminAction
} from '../services/api';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const adminUsername = sessionStorage.getItem('admin_username') || 'Admin';

  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'audit'
  const [requests, setRequests] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Filtering & Detail view state
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [logFilter, setLogFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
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

  const loadRequests = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminKycRequests();
      setRequests(res.data.requests || []);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        sessionStorage.removeItem('admin_token');
        navigate('/admin/login');
      } else {
        setError('Failed to load KYC requests');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminAuditLogs();
      setAuditLogs(res.data.logs || []);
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
    else if (activeTab === 'audit') loadAuditLogs();
  }, [activeTab]);

  const handleLogout = () => {
    sessionStorage.removeItem('admin_token');
    sessionStorage.removeItem('admin_username');
    navigate('/admin/login');
  };

  const handleSelectRequest = (req) => {
    setSelectedRequest(req);
    // Explicitly record application review in audit logs
    logAdminAction(
      'ADMIN_REVIEW_APPLICATION',
      `Admin reviewed Application ${req.requestId} for Customer ${req.customerNumber}`,
      req.userId
    ).catch(() => {});
  };

  const handleStatusChange = async (requestId, newStatus) => {
    setUpdatingStatus(true);
    setStatusMessage('');
    try {
      await updateAdminKycStatus(requestId, newStatus);
      setStatusMessage(`Status updated to ${newStatus}`);
      loadRequests();
      if (selectedRequest) {
        setSelectedRequest({ ...selectedRequest, status: newStatus });
      }
    } catch (err) {
      setStatusMessage('Failed to update status');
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

  // Filter requests
  const filteredRequests = requests.filter((r) => {
    const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
    const matchesSearch =
      !searchTerm ||
      r.customerNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.requestId.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  // Filter audit logs
  const filteredLogs = auditLogs.filter((log) => {
    if (logFilter === 'ALL') return true;
    if (logFilter === 'VIEW') return log.action === 'ADMIN_VIEW_DOCUMENT';
    if (logFilter === 'DOWNLOAD') return log.action === 'ADMIN_DOWNLOAD_DOCUMENT';
    if (logFilter === 'REVIEW') return log.action === 'ADMIN_REVIEW_APPLICATION';
    if (logFilter === 'STATUS') return log.action === 'ADMIN_UPDATE_STATUS';
    if (logFilter === 'AUTH') return log.action.includes('LOGIN') || log.action.includes('OTP');
    return true;
  });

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
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Logged in as: <strong>{adminUsername}</strong></p>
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
            Security Audit Logs ({auditLogs.length})
          </button>
        </div>

        {error && <p className="error-text">{error}</p>}

        {/* TAB 1: KYC Applications */}
        {activeTab === 'requests' && (
          <div>
            {/* Filters */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
              <input
                className="form-input"
                style={{ width: 280, minHeight: 42, padding: '8px 14px' }}
                placeholder="Search Customer / Request ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <select
                className="form-select"
                style={{ width: 180, minHeight: 42, padding: '8px 14px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">SUBMITTED</option>
                <option value="IN_REVIEW">IN_REVIEW</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
              <button
                className="btn btn-outline-small"
                onClick={loadRequests}
                style={{ minHeight: 42, padding: '8px 18px' }}
              >
                Refresh
              </button>
            </div>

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
                              onClick={() => handleSelectRequest(req)}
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
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dark)' }}>Filter Action:</label>
                <select
                  className="form-select"
                  style={{ width: 220, minHeight: 40, padding: '6px 12px' }}
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                >
                  <option value="ALL">All Actions ({auditLogs.length})</option>
                  <option value="VIEW">Document Views</option>
                  <option value="DOWNLOAD">Document Downloads</option>
                  <option value="REVIEW">Application Reviews</option>
                  <option value="STATUS">Status Updates</option>
                  <option value="AUTH">Authentication &amp; OTP</option>
                </select>
              </div>

              <button
                className="btn btn-primary"
                onClick={loadAuditLogs}
                style={{ width: 'auto', minHeight: 40, padding: '8px 20px', fontSize: 13 }}
              >
                Refresh Logs
              </button>
            </div>

            <div className="info-banner" style={{ marginBottom: 16, fontSize: 13 }}>
              <strong>Security Audit Compliance:</strong> Full client IP addresses and timestamps are recorded for every review, document view, download, status update, and authentication event.
            </div>

            {loading ? (
              <p className="subtitle">Loading audit logs...</p>
            ) : filteredLogs.length === 0 ? (
              <div className="card-grey" style={{ textAlign: 'center', padding: 30 }}>
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>No logs found for selected filter.</p>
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
                onClick={() => { setSelectedRequest(null); setStatusMessage(''); }}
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

            {/* Status Change Control */}
            <div className="card-grey" style={{ marginBottom: 20 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Update Application Status</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <select
                  className="form-select"
                  value={selectedRequest.status}
                  onChange={(e) => handleStatusChange(selectedRequest.id, e.target.value)}
                  disabled={updatingStatus}
                  style={{ flex: 1, minHeight: 44 }}
                >
                  <option value="SUBMITTED">SUBMITTED</option>
                  <option value="IN_REVIEW">IN_REVIEW</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
              </div>
              {statusMessage && <p style={{ fontSize: 13, color: 'var(--success-green)', margin: '6px 0 0 0', fontWeight: 600 }}>{statusMessage}</p>}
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
              <button className="btn btn-outline" onClick={() => { setSelectedRequest(null); setStatusMessage(''); }} style={{ width: 'auto', padding: '8px 24px' }}>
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
