import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function SupervisorDashboard() {
  const { user, logout } = useAuth();
  const [summary, setSummary] = useState(null);
  const [exceptions, setExceptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [summaryRes, exceptionsRes] = await Promise.all([
        api.get('/api/supervisor/summary/'),
        api.get('/api/supervisor/exceptions/'),
      ]);
      setSummary(summaryRes.data);
      setExceptions(exceptionsRes.data.results || exceptionsRes.data);
      setError('');
    } catch (err) {
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleAction = async (id, action, reason) => {
    const r = reason || prompt(`Enter reason for ${action}:`);
    if (!r) return;
    setActionLoading(id);
    try {
      await api.post(`/api/supervisor/exceptions/${id}/${action}/`, { reason: r });
      await fetchData();
    } catch (err) {
      alert(`Action failed: ${err.response?.data?.error || 'Unknown error'}`);
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) return <div className="loading">Loading dashboard...</div>;

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Supervisor Dashboard</h1>
        <div className="header-actions">
          <span>👤 {user?.username}</span>
          <button onClick={logout} className="btn-logout">Logout</button>
        </div>
      </header>

      <div className="dashboard-content">
        {error && <div className="banner error">{error}</div>}

        {/* Stats Grid */}
        {summary && (
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-value">{summary.total_scanned}</div>
              <div className="stat-label">Total Scanned Today</div>
            </div>
            <div className="stat-card success">
              <div className="stat-value">{summary.validated}</div>
              <div className="stat-label">Validated</div>
            </div>
            <div className="stat-card warning">
              <div className="stat-value">{summary.exceptions}</div>
              <div className="stat-label">Exceptions</div>
            </div>
            <div className="stat-card" style={{borderTopColor: '#1a73e8'}}>
              <div className="stat-value">{summary.exported}</div>
              <div className="stat-label">Exported</div>
            </div>
            <div className="stat-card error">
              <div className="stat-value">{summary.rejected}</div>
              <div className="stat-label">Rejected</div>
            </div>
          </div>
        )}

        {/* Exception Queue */}
        <div className="card">
          <div className="card-header">
            <h3>⚠️ Exception Queue ({exceptions.length})</h3>
            <button className="btn btn-outline btn-sm" onClick={fetchData}>↻ Refresh</button>
          </div>

          {exceptions.length === 0 ? (
            <p style={{color: 'var(--text-secondary)', textAlign: 'center', padding: '32px'}}>
              ✅ No pending exceptions
            </p>
          ) : (
            <div style={{overflowX: 'auto'}}>
              <table>
                <thead>
                  <tr>
                    <th>Frame No</th>
                    <th>CCU ID</th>
                    <th>Model</th>
                    <th>Operator</th>
                    <th>Reason</th>
                    <th>Time</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {exceptions.map((exc) => (
                    <tr key={exc.id}>
                      <td><code>{exc.frame_no}</code></td>
                      <td><code>{exc.ccu_id}</code></td>
                      <td>{exc.model_name || '—'}</td>
                      <td>{exc.operator_name}</td>
                      <td><span className="badge badge-exception">{exc.duplicate_reason}</span></td>
                      <td>{new Date(exc.scanned_at).toLocaleTimeString()}</td>
                      <td>
                        <div style={{display: 'flex', gap: '6px'}}>
                          <button
                            className="btn btn-success btn-xs"
                            onClick={() => handleAction(exc.id, 'approve')}
                            disabled={actionLoading === exc.id}
                          >
                            ✓ Approve
                          </button>
                          <button
                            className="btn btn-danger btn-xs"
                            onClick={() => handleAction(exc.id, 'reject')}
                            disabled={actionLoading === exc.id}
                          >
                            ✗ Reject
                          </button>
                          <button
                            className="btn btn-outline btn-xs"
                            onClick={() => handleAction(exc.id, 'reassign')}
                            disabled={actionLoading === exc.id}
                          >
                            ↺ Reassign
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
