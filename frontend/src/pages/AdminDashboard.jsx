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
  getAdminDocumentUrl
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
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Expanded Image Modal state
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const [previewTitle, setPreviewTitle] = useState('');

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

  const handleStatusChange = async (requestId, newStatus) => {
    setUpdatingStatus(true);
    setStatusMessage('');
    try {
      await updateAdminKycStatus(requestId, newStatus);
      setStatusMessage(`Status updated to ${newStatus}`);
      // Refresh requests list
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

  const handleOpenDoc = (filename, title) => {
    const docUrl = getAdminDocumentUrl(filename);
    setPreviewImageUrl(docUrl);
    setPreviewTitle(title);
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

  return (
    <>
      <Navbar />
      <div style={{ padding: '16px 24px', maxWidth: 1200, margin: '0 auto' }}>
        {/* Admin Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexWrap: 'wrap', gap: 12, marginBottom: 20, paddingBottom: 12,
          borderBottom: '2px solid var(--border-grey)'
        }}>
          <div>
            <span className="badge-verified" style={{ background: '#2D5F9E', color: '#fff', fontSize: 11, marginBottom: 4 }}>
              ADMIN AUDITOR PORTAL
            </span>
            <h1 className="title-lg" style={{ margin: '4px 0 0 0' }}>KYC Management Dashboard</h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Logged in as: <strong>{adminUsername}</strong></p>
          </div>
          <button className="btn btn-outline-small" onClick={handleLogout} style={{ color: 'var(--error-red)', borderColor: 'var(--error-red)' }}>
            Logout Admin
          </button>
        </div>

        {/* Tab Selector */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
          <button
            className={`btn ${activeTab === 'requests' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('requests')}
            style={{ width: 'auto', padding: '8px 20px', minHeight: 40 }}
          >
            📋 KYC Applications ({requests.length})
          </button>
          <button
            className={`btn ${activeTab === 'audit' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('audit')}
            style={{ width: 'auto', padding: '8px 20px', minHeight: 40 }}
          >
            🛡️ Security Audit Logs (IP Tracking)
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
                style={{ width: 260, minHeight: 40, padding: '8px 12px' }}
                placeholder="Search Customer / Request ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <select
                className="form-select"
                style={{ width: 160, minHeight: 40, padding: '8px 12px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">SUBMITTED</option>
                <option value="IN_REVIEW">IN_REVIEW</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>

            {loading ? (
              <p className="subtitle">Loading applications...</p>
            ) : filteredRequests.length === 0 ? (
              <div className="card-grey" style={{ textAlign: 'center', padding: 30 }}>
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>No KYC requests found.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr style={{ background: '#EAF1FB', textAlign: 'left', borderBottom: '2px solid var(--border-grey)' }}>
                      <th style={{ padding: '12px 16px' }}>Request ID</th>
                      <th style={{ padding: '12px 16px' }}>Customer No.</th>
                      <th style={{ padding: '12px 16px' }}>Registered Mobile</th>
                      <th style={{ padding: '12px 16px' }}>Submitted Date</th>
                      <th style={{ padding: '12px 16px' }}>Status</th>
                      <th style={{ padding: '12px 16px' }}>Action</th>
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
                          <td style={{ padding: '12px 16px', fontWeight: 700 }}>{req.requestId}</td>
                          <td style={{ padding: '12px 16px' }}>{req.customerNumber}</td>
                          <td style={{ padding: '12px 16px' }}>{req.registeredMobile}</td>
                          <td style={{ padding: '12px 16px' }}>{new Date(req.submittedAt).toLocaleString()}</td>
                          <td style={{ padding: '12px 16px' }}>
                            <span style={{
                              background: `${statusColors[req.status]}20`,
                              color: statusColors[req.status],
                              padding: '4px 10px',
                              borderRadius: 12,
                              fontWeight: 700,
                              fontSize: 12
                            }}>
                              {req.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <button
                              className="btn-outline-small"
                              onClick={() => setSelectedRequest(req)}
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
            <div className="info-banner" style={{ marginBottom: 16 }}>
              🛡️ <strong>Security Audit Compliance:</strong> Client IP addresses are tracked and logged for all view, download, status change, and authentication actions to ensure proper office access compliance.
            </div>

            {loading ? (
              <p className="subtitle">Loading audit logs...</p>
            ) : auditLogs.length === 0 ? (
              <p className="subtitle">No security audit logs found.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#EAF1FB', textAlign: 'left', borderBottom: '2px solid var(--border-grey)' }}>
                      <th style={{ padding: '10px 14px' }}>Timestamp</th>
                      <th style={{ padding: '10px 14px' }}>Actor (Admin / Customer)</th>
                      <th style={{ padding: '10px 14px' }}>Action</th>
                      <th style={{ padding: '10px 14px' }}>Description</th>
                      <th style={{ padding: '10px 14px' }}>IP Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id} style={{ borderBottom: '1px solid var(--border-grey)' }}>
                        <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>
                          {log.admin_username ? (
                            <span style={{ color: '#2D5F9E' }}>Admin: {log.admin_username}</span>
                          ) : log.customer_number ? (
                            <span>Cust: {log.customer_number}</span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>System / Guest</span>
                          )}
                        </td>
                        <td style={{ padding: '10px 14px', fontWeight: 700, fontSize: 12 }}>
                          {log.action}
                        </td>
                        <td style={{ padding: '10px 14px' }}>{log.description}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{
                            background: '#e4e9f1',
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: '#1F2937'
                          }}>
                            {log.ip_address || '127.0.0.1'}
                          </span>
                        </td>
                      </tr>
                    ))}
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
          <div className="modal-box" style={{ maxWidth: 720, textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="title-lg" style={{ margin: 0 }}>Application {selectedRequest.requestId}</h2>
              <button
                style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer' }}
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
              <label className="form-label">Update Request Status</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <select
                  className="form-select"
                  value={selectedRequest.status}
                  onChange={(e) => handleStatusChange(selectedRequest.id, e.target.value)}
                  disabled={updatingStatus}
                  style={{ flex: 1 }}
                >
                  <option value="SUBMITTED">SUBMITTED</option>
                  <option value="IN_REVIEW">IN_REVIEW</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
              </div>
              {statusMessage && <p style={{ fontSize: 13, color: 'var(--success-green)', margin: '6px 0 0 0' }}>{statusMessage}</p>}
            </div>

            {/* Customer Details Section */}
            {selectedRequest.customerDetails ? (
              <div style={{ marginBottom: 20 }}>
                <h3 className="section-heading" style={{ marginTop: 0 }}>Customer Profile Data</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 14 }}>
                  <div><strong>Full Name:</strong> {selectedRequest.customerDetails.customerName}</div>
                  <div><strong>Gender:</strong> {selectedRequest.customerDetails.gender}</div>
                  <div><strong>PAN Number:</strong> {selectedRequest.customerDetails.panNumber}</div>
                  <div><strong>Aadhaar Number:</strong> {selectedRequest.customerDetails.aadhaarNumber}</div>
                  <div><strong>Contact Mobile:</strong> {selectedRequest.customerDetails.mobileNumber}</div>
                  <div><strong>Email:</strong> {selectedRequest.customerDetails.email}</div>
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
              <h3 className="section-heading">Uploaded Identity Document Images</h3>
              {selectedRequest.documents && selectedRequest.documents.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                  {selectedRequest.documents.map((doc) => {
                    const typeLabel = doc.document_type.replace('_', ' ');
                    return (
                      <div key={doc.id} className="upload-box" style={{ padding: 12, margin: 0 }}>
                        <label className="form-label" style={{ display: 'block', fontSize: 12 }}>{typeLabel}</label>
                        <img
                          src={getAdminDocumentUrl(doc.file_path)}
                          alt={typeLabel}
                          className="upload-preview"
                          style={{ cursor: 'pointer', height: 120, objectFit: 'cover' }}
                          onClick={() => handleOpenDoc(doc.file_path, typeLabel)}
                        />
                        <button
                          type="button"
                          className="btn-outline-small"
                          style={{ marginTop: 8, width: '100%' }}
                          onClick={() => handleOpenDoc(doc.file_path, typeLabel)}
                        >
                          View Full Image
                        </button>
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
          <div className="modal-box" style={{ maxWidth: 800, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 className="title-lg" style={{ margin: 0, fontSize: 16 }}>{previewTitle}</h3>
              <button
                style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer' }}
                onClick={() => setPreviewImageUrl(null)}
              >
                ✕
              </button>
            </div>
            <div style={{ textAlign: 'center', background: '#000', borderRadius: 8, overflow: 'hidden', padding: 8 }}>
              <img
                src={previewImageUrl}
                alt={previewTitle}
                style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }}
              />
            </div>
            <div style={{ textAlign: 'right', marginTop: 12 }}>
              <a
                href={previewImageUrl}
                target="_blank"
                rel="noreferrer"
                download
                className="btn btn-primary"
                style={{ display: 'inline-flex', width: 'auto', padding: '8px 20px', minHeight: 36, textDecoration: 'none' }}
              >
                Open Original File
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
