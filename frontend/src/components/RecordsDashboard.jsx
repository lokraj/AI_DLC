import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function RecordsDashboard() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ date: 'today', status: '', search: '' });
  const [stats, setStats] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [message, setMessage] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      let url = '/api/scan/records/?';
      if (filter.date) url += `date=${filter.date}&`;
      if (filter.status) url += `status=${filter.status}&`;
      const res = await api.get(url);
      setRecords(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get('/api/supervisor/summary/');
      setStats(res.data);
    } catch (err) { /* supervisor endpoint may not be available for operators */ }
  }, []);

  useEffect(() => { fetchRecords(); fetchStats(); }, [fetchRecords, fetchStats]);

  const startEdit = (rec) => {
    setEditingId(rec.id);
    setEditData({ frame_no: rec.frame_no, engine_no: rec.engine_no });
  };

  const saveEdit = async (id) => {
    try {
      await api.put(`/api/scan/records/${id}/`, editData);
      setMessage('✓ Record updated successfully');
      setEditingId(null);
      fetchRecords();
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage(`✗ ${err.response?.data?.error || 'Update failed'}`);
    }
  };

  const getStatusBadge = (s) => {
    const map = { VALIDATED: 'badge-validated', EXPORTED: 'badge-exported', DUPLICATE_EXCEPTION: 'badge-exception', REJECTED: 'badge-rejected', MODEL_NOT_FOUND: 'badge-exception', REASSIGNED: 'badge-exception' };
    return map[s] || '';
  };

  const filteredRecords = records.filter(r => {
    if (filter.search) {
      const q = filter.search.toLowerCase();
      return r.frame_no.toLowerCase().includes(q) || r.engine_no.toLowerCase().includes(q) || (r.ccu_id && r.ccu_id.includes(q));
    }
    return true;
  });

  return (
    <div>
      {/* Header */}
      <div className="page-title-bar">
        <div>
          <h1>📋 Records Dashboard</h1>
          <p className="page-subtitle">Steps 9-10: View, edit, and manage scanned records before export</p>
        </div>
        <div style={{display:'flex',gap:'8px'}}>
          <button className="btn btn-outline btn-sm" onClick={fetchRecords}>↻ Refresh</button>
        </div>
      </div>

      {/* Stats Row */}
      {stats && (
        <div className="stats-grid" style={{padding:'24px 32px 0'}}>
          <div className="stat-card">
            <div className="stat-value">{stats.total_scanned}</div>
            <div className="stat-label">Scanned Today</div>
          </div>
          <div className="stat-card success">
            <div className="stat-value">{stats.validated}</div>
            <div className="stat-label">Validated (Editable)</div>
          </div>
          <div className="stat-card warning">
            <div className="stat-value">{stats.exceptions}</div>
            <div className="stat-label">Exceptions</div>
          </div>
          <div className="stat-card" style={{borderTopColor:'#1a73e8'}}>
            <div className="stat-value">{stats.exported}</div>
            <div className="stat-label">Exported (Locked)</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div style={{padding:'16px 32px'}}>
        <div className="search-bar">
          <div className="field-group" style={{flex:'none',width:'140px'}}>
            <label>Date</label>
            <select value={filter.date} onChange={e => setFilter(p => ({...p, date: e.target.value}))}>
              <option value="today">Today</option>
              <option value="">All Dates</option>
            </select>
          </div>
          <div className="field-group" style={{flex:'none',width:'180px'}}>
            <label>Status</label>
            <select value={filter.status} onChange={e => setFilter(p => ({...p, status: e.target.value}))}>
              <option value="">All Statuses</option>
              <option value="VALIDATED">Validated (Editable)</option>
              <option value="EXPORTED">Exported</option>
              <option value="DUPLICATE_EXCEPTION">Exception</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          <div className="field-group" style={{flex:1}}>
            <label>Search</label>
            <input type="text" placeholder="Search by Frame No, Engine No, or CCU ID..." value={filter.search} onChange={e => setFilter(p => ({...p, search: e.target.value}))} />
          </div>
        </div>
      </div>

      {message && (
        <div style={{padding:'0 32px'}}>
          <div className={`banner ${message.startsWith('✓') ? 'success' : 'error'}`}>{message}</div>
        </div>
      )}

      {/* Records Table */}
      <div className="card" style={{margin:'0 32px 32px'}}>
        <div className="card-header">
          <h3>Records ({filteredRecords.length})</h3>
          <span style={{fontSize:'0.8rem',color:'var(--text-secondary)'}}>
            💡 Click <strong>Edit</strong> on VALIDATED records to modify Frame/Engine before export
          </span>
        </div>

        {loading ? (
          <p style={{textAlign:'center',padding:'32px',color:'var(--text-secondary)'}}>Loading...</p>
        ) : filteredRecords.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📭</div>
            <p>No records found matching your filters</p>
          </div>
        ) : (
          <div style={{overflowX:'auto'}}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Frame Number (VIN)</th>
                  <th>Engine Number</th>
                  <th>CCU ID</th>
                  <th>Model</th>
                  <th>Status</th>
                  <th>Scanned At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((rec, i) => (
                  <tr key={rec.id} className={editingId === rec.id ? 'editing-row' : ''}>
                    <td>{i+1}</td>
                    <td>
                      {editingId === rec.id ? (
                        <input type="text" value={editData.frame_no} onChange={e => setEditData(p=>({...p,frame_no:e.target.value}))} style={{width:'100%',padding:'6px',fontFamily:'monospace',fontSize:'0.8rem'}} />
                      ) : (
                        <code style={{fontSize:'0.78rem'}}>{rec.frame_no}</code>
                      )}
                    </td>
                    <td>
                      {editingId === rec.id ? (
                        <input type="text" value={editData.engine_no} onChange={e => setEditData(p=>({...p,engine_no:e.target.value}))} style={{width:'100%',padding:'6px',fontFamily:'monospace',fontSize:'0.8rem'}} />
                      ) : (
                        <code style={{fontSize:'0.78rem'}}>{rec.engine_no}</code>
                      )}
                    </td>
                    <td><code style={{fontSize:'0.78rem'}}>{rec.ccu_id}</code></td>
                    <td><span style={{fontSize:'0.85rem'}}>{rec.model_name || '—'} <small style={{color:'var(--text-secondary)'}}>({rec.model_code})</small></span></td>
                    <td><span className={`badge ${getStatusBadge(rec.status)}`}>{rec.status.replace('_',' ')}</span></td>
                    <td style={{fontSize:'0.8rem',whiteSpace:'nowrap'}}>{new Date(rec.scanned_at).toLocaleString()}</td>
                    <td>
                      {editingId === rec.id ? (
                        <div style={{display:'flex',gap:'4px'}}>
                          <button className="btn btn-success btn-xs" onClick={() => saveEdit(rec.id)}>💾 Save</button>
                          <button className="btn btn-outline btn-xs" onClick={() => setEditingId(null)}>Cancel</button>
                        </div>
                      ) : (
                        <div style={{display:'flex',gap:'4px'}}>
                          <button className="btn btn-outline btn-xs" onClick={() => setSelectedRecord(rec)}>👁 View</button>
                          {(rec.status === 'VALIDATED' || rec.status === 'MODEL_NOT_FOUND') && (
                            <button className="btn btn-primary btn-xs" onClick={() => startEdit(rec)}>✏️ Edit</button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Detail Modal */}
      {selectedRecord && (
        <div className="modal-overlay" onClick={() => setSelectedRecord(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Record Detail #{selectedRecord.id}</h2>
              <button className="modal-close" onClick={() => setSelectedRecord(null)}>×</button>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'16px'}}>
              <div><strong>Frame No (VIN)</strong><br/><code>{selectedRecord.frame_no}</code></div>
              <div><strong>Engine No</strong><br/><code>{selectedRecord.engine_no}</code></div>
              <div><strong>CCU ID (Decrypted)</strong><br/><code style={{color:'var(--primary)'}}>{selectedRecord.ccu_id}</code></div>
              <div><strong>Passkey</strong><br/><code style={{color:'var(--primary)'}}>{selectedRecord.passkey}</code></div>
              <div><strong>SCCU Code</strong><br/><code>{selectedRecord.sccu_code}</code></div>
              <div><strong>Status</strong><br/><span className={`badge ${getStatusBadge(selectedRecord.status)}`}>{selectedRecord.status}</span></div>
              <div><strong>Model Code</strong><br/>{selectedRecord.model_code || '—'}</div>
              <div><strong>Model Name</strong><br/>{selectedRecord.model_name || '—'}</div>
              <div><strong>Model Year</strong><br/>{selectedRecord.model_year || '—'}</div>
              <div><strong>Operator</strong><br/>{selectedRecord.operator_name}</div>
              <div><strong>Scanned At</strong><br/>{new Date(selectedRecord.scanned_at).toLocaleString()}</div>
              <div><strong>Exported At</strong><br/>{selectedRecord.exported_at ? new Date(selectedRecord.exported_at).toLocaleString() : '—'}</div>
              {selectedRecord.duplicate_reason && <div style={{gridColumn:'span 2'}}><strong>Duplicate Reason</strong><br/><span className="banner warning" style={{display:'inline-block',padding:'4px 8px',fontSize:'0.85rem'}}>{selectedRecord.duplicate_reason}</span></div>}
            </div>
            <div className="modal-footer">
              {(selectedRecord.status === 'VALIDATED' || selectedRecord.status === 'MODEL_NOT_FOUND') && (
                <button className="btn btn-primary" onClick={() => { setSelectedRecord(null); startEdit(selectedRecord); }}>✏️ Edit This Record</button>
              )}
              <button className="btn btn-outline" onClick={() => setSelectedRecord(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
