import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/client';

export default function ModelMasterPage() {
  const [models, setModels] = useState([]);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ model_code: '', model_name: '', model_year: '', vin_pattern: '' });

  const fetchModels = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/models/');
      setModels(res.data.results || res.data);
    } catch (err) {
      setError('Failed to load models');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchModels(); }, [fetchModels]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setUploading(true); setError(''); setImportResult(null); setSuccess('');
    try {
      const res = await api.post('/api/admin/models/import/', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setImportResult(res.data);
      setFile(null);
      setSuccess(`✅ Import complete: ${res.data.added_count} added, ${res.data.updated_count} updated`);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Import failed');
    } finally { setUploading(false); }
  };

  const handleCreate = async (e) => {
    e.preventDefault(); setError(''); setSuccess('');
    try {
      await api.post('/api/admin/models/', formData);
      setSuccess(`✅ Model "${formData.model_code}" created successfully`);
      setFormData({ model_code: '', model_name: '', model_year: '', vin_pattern: '' });
      setShowForm(false);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Create failed');
    }
  };

  const handleUpdate = async (id) => {
    setError(''); setSuccess('');
    try {
      await api.put(`/api/admin/models/${id}/`, formData);
      setSuccess('✅ Model updated');
      setEditingId(null);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed');
    }
  };

  const handleDeactivate = async (id, code) => {
    if (!window.confirm(`Deactivate model ${code}?`)) return;
    try {
      await api.delete(`/api/admin/models/${id}/`);
      setSuccess(`Model ${code} deactivated`);
      fetchModels();
    } catch (err) { setError(err.response?.data?.error || 'Failed'); }
  };

  const startEdit = (m) => {
    setEditingId(m.id);
    setFormData({ model_code: m.model_code, model_name: m.model_name, model_year: m.model_year, vin_pattern: m.vin_pattern });
  };

  return (
    <div>
      <div className="page-title-bar">
        <div>
          <h1>🏍️ Model Master</h1>
          <p className="page-subtitle">Manage motorcycle model data used to resolve VIN scans</p>
        </div>
        <div style={{display:'flex', gap:'8px'}}>
          <button className="btn btn-success" onClick={() => { setShowForm(!showForm); setEditingId(null); setFormData({model_code:'',model_name:'',model_year:'',vin_pattern:''}); }}>
            {showForm ? '✕ Cancel' : '+ Add Model'}
          </button>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>
        {error && <div className="banner error">{error}</div>}
        {success && <div className="banner success">{success}</div>}

        {/* Quick Add Form */}
        {showForm && (
          <div className="card" style={{marginBottom:'20px'}}>
            <div className="card-header"><h3>➕ Add New Model</h3></div>
            <form onSubmit={handleCreate} style={{padding:'0 24px 24px'}}>
              <div className="form-row">
                <div className="field-group">
                  <label>Model Code *</label>
                  <input type="text" maxLength="6" required value={formData.model_code} onChange={e => setFormData(p=>({...p, model_code: e.target.value}))} placeholder="e.g., BDG100" style={{textTransform:'uppercase'}} />
                  <small style={{color:'var(--text-secondary)'}}>Max 6 characters, unique identifier</small>
                </div>
                <div className="field-group">
                  <label>Model Name *</label>
                  <input type="text" maxLength="20" required value={formData.model_name} onChange={e => setFormData(p=>({...p, model_name: e.target.value}))} placeholder="e.g., MTN155-A" />
                  <small style={{color:'var(--text-secondary)'}}>Product display name (max 20 chars)</small>
                </div>
                <div className="field-group">
                  <label>Model Year *</label>
                  <input type="text" maxLength="4" required pattern="[0-9]{4}" value={formData.model_year} onChange={e => setFormData(p=>({...p, model_year: e.target.value}))} placeholder="2026" />
                  <small style={{color:'var(--text-secondary)'}}>4-digit year</small>
                </div>
                <div className="field-group">
                  <label>VIN Pattern *</label>
                  <input type="text" maxLength="25" required value={formData.vin_pattern} onChange={e => setFormData(p=>({...p, vin_pattern: e.target.value}))} placeholder="e.g., ME1RG" style={{fontFamily:'monospace', textTransform:'uppercase'}} />
                  <small style={{color:'var(--text-secondary)'}}>Frame numbers starting with this prefix will match this model</small>
                </div>
              </div>
              <div style={{marginTop:'16px', display:'flex', gap:'8px'}}>
                <button type="submit" className="btn btn-success">💾 Save Model</button>
                <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)}>Cancel</button>
              </div>
            </form>
          </div>
        )}

        {/* CSV Import */}
        <div className="card" style={{marginBottom:'20px'}}>
          <div className="card-header"><h3>📥 Bulk Import (CSV / Excel)</h3></div>
          <form onSubmit={handleUpload} style={{padding:'16px 24px', display:'flex', alignItems:'flex-end', gap:'16px', flexWrap:'wrap'}}>
            <div className="field-group" style={{flex:1, marginBottom:0}}>
              <label>Choose file (columns: model_code, model_name, model_year, vin_pattern)</label>
              <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setFile(e.target.files[0])} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!file || uploading}>
              {uploading ? '⏳ Importing...' : '📤 Upload & Import'}
            </button>
          </form>
          {importResult && (
            <div style={{padding:'0 24px 16px'}}>
              <div className="stats-grid">
                <div className="stat-card success"><div className="stat-value">{importResult.added_count}</div><div className="stat-label">Added</div></div>
                <div className="stat-card"><div className="stat-value">{importResult.updated_count}</div><div className="stat-label">Updated</div></div>
                {importResult.errors?.length > 0 && <div className="stat-card error"><div className="stat-value">{importResult.errors.length}</div><div className="stat-label">Errors</div></div>}
              </div>
              {importResult.errors?.length > 0 && (
                <div className="banner error" style={{marginTop:'12px'}}>
                  {importResult.errors.map((e,i) => <div key={i}>• {e}</div>)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Models Table */}
        <div className="card">
          <div className="card-header">
            <h3>📋 All Models ({models.length})</h3>
            <button className="btn btn-outline btn-sm" onClick={fetchModels}>↻ Refresh</button>
          </div>
          {loading ? (
            <p style={{padding:'24px', textAlign:'center', color:'var(--text-secondary)'}}>Loading...</p>
          ) : models.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">🏍️</div>
              <p>No models configured. Add one manually or import a CSV file.</p>
            </div>
          ) : (
            <div style={{overflowX:'auto'}}>
              <table>
                <thead>
                  <tr>
                    <th>Model Code</th>
                    <th>Model Name</th>
                    <th>Year</th>
                    <th>VIN Pattern</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {models.map(m => (
                    <tr key={m.id} className={editingId === m.id ? 'editing-row' : ''}>
                      <td><strong>{m.model_code}</strong></td>
                      <td>{editingId === m.id ? <input type="text" maxLength="20" value={formData.model_name} onChange={e => setFormData(p=>({...p, model_name: e.target.value}))} style={{padding:'4px 8px', width:'100%'}} /> : m.model_name}</td>
                      <td>{editingId === m.id ? <input type="text" maxLength="4" value={formData.model_year} onChange={e => setFormData(p=>({...p, model_year: e.target.value}))} style={{padding:'4px 8px', width:'60px'}} /> : m.model_year}</td>
                      <td>{editingId === m.id ? <input type="text" maxLength="25" value={formData.vin_pattern} onChange={e => setFormData(p=>({...p, vin_pattern: e.target.value}))} style={{padding:'4px 8px', width:'120px', fontFamily:'monospace'}} /> : <code>{m.vin_pattern}</code>}</td>
                      <td><span className={`badge ${m.is_active ? 'badge-validated' : 'badge-rejected'}`}>{m.is_active ? 'Active' : 'Inactive'}</span></td>
                      <td>
                        {editingId === m.id ? (
                          <div style={{display:'flex', gap:'4px'}}>
                            <button className="btn btn-success btn-xs" onClick={() => handleUpdate(m.id)}>💾 Save</button>
                            <button className="btn btn-outline btn-xs" onClick={() => setEditingId(null)}>Cancel</button>
                          </div>
                        ) : (
                          <div style={{display:'flex', gap:'4px'}}>
                            <button className="btn btn-outline btn-xs" onClick={() => startEdit(m)}>✏️ Edit</button>
                            {m.is_active && <button className="btn btn-danger btn-xs" onClick={() => handleDeactivate(m.id, m.model_code)}>🗑</button>}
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
      </div>
    </div>
  );
}
