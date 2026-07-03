import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function SupportConsole() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useState({
    frame_no: '',
    engine_no: '',
    date_from: '',
    date_to: '',
  });
  const [results, setResults] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [recordDetail, setRecordDetail] = useState(null);
  const [failedUploads, setFailedUploads] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [retrying, setRetrying] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchFailedUploads = useCallback(async () => {
    try {
      const res = await api.get('/api/support/failed-uploads/');
      setFailedUploads(res.data.results || res.data);
    } catch (err) {
      // Non-blocking — failed uploads section will show empty state
    }
  }, []);

  useEffect(() => {
    fetchFailedUploads();
  }, [fetchFailedUploads]);

  const handleSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    setSelectedRecord(null);
    setRecordDetail(null);
    try {
      const params = {};
      if (searchParams.frame_no) params.frame_no = searchParams.frame_no;
      if (searchParams.engine_no) params.engine_no = searchParams.engine_no;
      if (searchParams.date_from) params.date_from = searchParams.date_from;
      if (searchParams.date_to) params.date_to = searchParams.date_to;

      const res = await api.get('/api/support/search/', { params });
      const data = res.data.results || res.data;
      setResults(data);
      if (data.length === 0) {
        setError('No records found matching search criteria');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetail = async (record) => {
    setDetailLoading(true);
    setError('');
    setSelectedRecord(record.id);
    setRecordDetail(null);
    try {
      const res = await api.get(`/api/support/records/${record.id}/`);
      setRecordDetail(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load record details');
      setSelectedRecord(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCloseDetail = () => {
    setSelectedRecord(null);
    setRecordDetail(null);
  };

  const handleRetry = async (uploadId) => {
    setRetrying(uploadId);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/support/retry/${uploadId}/`);
      setSuccess('Retry initiated successfully');
      fetchFailedUploads();
    } catch (err) {
      setError(err.response?.data?.error || 'Retry failed');
    } finally {
      setRetrying(null);
    }
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      VALIDATED: 'badge-validated',
      EXCEPTION: 'badge-exception',
      EXPORTED: 'badge-exported',
      REJECTED: 'badge-rejected',
    };
    return statusMap[status] || '';
  };

  return (
    <div className="page-container">
      <div className="page-title-bar">
        <h1>Support Console</h1>
        <span className="btn-outline btn-sm">Support: {user?.username}</span>
      </div>

      {error && <div className="banner error" role="alert">{error}</div>}
      {success && <div className="banner success" role="status">{success}</div>}

      {/* Search Section */}
      <div className="card">
        <div className="card-header">
          <h2>Record Search</h2>
        </div>
        <form onSubmit={handleSearch} style={{ padding: '16px' }}>
          <div className="stats-grid">
            <div className="field-group">
              <label htmlFor="support-frame">Frame Number</label>
              <input
                id="support-frame"
                type="text"
                value={searchParams.frame_no}
                onChange={(e) => setSearchParams({ ...searchParams, frame_no: e.target.value })}
                placeholder="Enter frame number..."
              />
            </div>
            <div className="field-group">
              <label htmlFor="support-engine">Engine Number</label>
              <input
                id="support-engine"
                type="text"
                value={searchParams.engine_no}
                onChange={(e) => setSearchParams({ ...searchParams, engine_no: e.target.value })}
                placeholder="Enter engine number..."
              />
            </div>
            <div className="field-group">
              <label htmlFor="support-date-from">Date From</label>
              <input
                id="support-date-from"
                type="date"
                value={searchParams.date_from}
                onChange={(e) => setSearchParams({ ...searchParams, date_from: e.target.value })}
              />
            </div>
            <div className="field-group">
              <label htmlFor="support-date-to">Date To</label>
              <input
                id="support-date-to"
                type="date"
                value={searchParams.date_to}
                onChange={(e) => setSearchParams({ ...searchParams, date_to: e.target.value })}
              />
            </div>
          </div>
          <div style={{ marginTop: '16px' }}>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Searching...' : 'Search Records'}
            </button>
          </div>
        </form>
      </div>

      {/* Search Results */}
      {results.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2>Search Results ({results.length})</h2>
          </div>
          <table aria-label="Search results">
            <thead>
              <tr>
                <th>Frame No</th>
                <th>Engine No</th>
                <th>CCU ID</th>
                <th>Model</th>
                <th>Status</th>
                <th>Scanned At</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {results.map((rec) => (
                <tr key={rec.id} className={selectedRecord === rec.id ? 'active' : ''}>
                  <td>{rec.frame_no}</td>
                  <td>{rec.engine_no}</td>
                  <td>{rec.ccu_id_masked || rec.ccu_id}</td>
                  <td>{rec.model_name || rec.model}</td>
                  <td>
                    <span className={`badge ${getStatusBadge(rec.status)}`}>{rec.status}</span>
                  </td>
                  <td>{rec.scanned_at ? new Date(rec.scanned_at).toLocaleString() : '—'}</td>
                  <td>
                    <button
                      className="btn btn-outline btn-xs"
                      onClick={() => handleViewDetail(rec)}
                      aria-label={`View details for ${rec.frame_no}`}
                    >
                      View Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Detail Modal/Expanded Section */}
      {selectedRecord && (
        <div className="card" role="dialog" aria-label="Record Detail">
          <div className="card-header">
            <h2>Record Detail</h2>
            <button className="btn btn-outline btn-xs" onClick={handleCloseDetail}>
              Close
            </button>
          </div>
          {detailLoading ? (
            <p style={{ padding: '16px' }}>Loading record details...</p>
          ) : recordDetail ? (
            <div style={{ padding: '16px' }}>
              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-label">Frame Number</span>
                  <span className="stat-value">{recordDetail.frame_no}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Engine Number</span>
                  <span className="stat-value">{recordDetail.engine_no}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">CCU ID (Decrypted)</span>
                  <span className="stat-value">{recordDetail.ccu_id}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Model</span>
                  <span className="stat-value">{recordDetail.model_name || recordDetail.model}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Status</span>
                  <span className={`badge ${getStatusBadge(recordDetail.status)}`}>
                    {recordDetail.status}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Scanned At</span>
                  <span className="stat-value">
                    {recordDetail.scanned_at ? new Date(recordDetail.scanned_at).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Passkey (Decrypted)</span>
                  <span className="stat-value" style={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    {recordDetail.passkey || '—'}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">VIN</span>
                  <span className="stat-value">{recordDetail.vin || '—'}</span>
                </div>
              </div>

              {/* Additional fields if present */}
              {recordDetail.scanned_by && (
                <div className="stats-grid" style={{ marginTop: '16px' }}>
                  <div className="stat-card">
                    <span className="stat-label">Scanned By</span>
                    <span className="stat-value">{recordDetail.scanned_by}</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Export Batch</span>
                    <span className="stat-value">{recordDetail.export_batch || '—'}</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Exported At</span>
                    <span className="stat-value">
                      {recordDetail.exported_at ? new Date(recordDetail.exported_at).toLocaleString() : '—'}
                    </span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Created At</span>
                    <span className="stat-value">
                      {recordDetail.created_at ? new Date(recordDetail.created_at).toLocaleString() : '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Failed Uploads Section */}
      <div className="card">
        <div className="card-header">
          <h2>Failed Uploads ({failedUploads.length})</h2>
          <button className="btn btn-outline btn-xs" onClick={fetchFailedUploads}>
            Refresh
          </button>
        </div>
        {failedUploads.length === 0 ? (
          <p style={{ padding: '16px', textAlign: 'center', opacity: 0.7 }}>
            No failed uploads. All export jobs are successful.
          </p>
        ) : (
          <table aria-label="Failed uploads">
            <thead>
              <tr>
                <th>Export ID</th>
                <th>Failed At</th>
                <th>Error</th>
                <th>Records</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {failedUploads.map((upload) => (
                <tr key={upload.id}>
                  <td>{upload.export_id || upload.id}</td>
                  <td>{upload.failed_at ? new Date(upload.failed_at).toLocaleString() : '—'}</td>
                  <td style={{ maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {upload.error_message || upload.error}
                  </td>
                  <td>{upload.record_count || '—'}</td>
                  <td>
                    <button
                      className="btn btn-danger btn-xs"
                      onClick={() => handleRetry(upload.id)}
                      disabled={retrying === upload.id}
                      aria-label={`Retry upload ${upload.export_id || upload.id}`}
                    >
                      {retrying === upload.id ? 'Retrying...' : 'Retry'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
