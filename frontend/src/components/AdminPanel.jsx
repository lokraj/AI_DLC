import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

const TABS = ['Users', 'Model Master', 'Configuration', 'Records'];

export default function AdminPanel() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('Users');

  return (
    <div className="page-container">
      <div className="page-title-bar">
        <h1>Admin Panel</h1>
        <span className="btn-outline btn-sm">Logged in as: {user?.username}</span>
      </div>

      <nav className="tabs" role="tablist" aria-label="Admin sections">
        {TABS.map((tab) => (
          <button
            key={tab}
            role="tab"
            aria-selected={activeTab === tab}
            className={`tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>

      <div role="tabpanel" aria-label={activeTab}>
        {activeTab === 'Users' && <UsersTab />}
        {activeTab === 'Model Master' && <ModelMasterTab />}
        {activeTab === 'Configuration' && <ConfigTab />}
        {activeTab === 'Records' && <RecordsTab />}
      </div>
    </div>
  );
}

/* ===========================
   USERS TAB
   =========================== */
function UsersTab() {
  const [users, setUsers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({ username: '', full_name: '', password: '', role: 'OPERATOR' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/admin/users/');
      setUsers(res.data.results || res.data);
    } catch (err) {
      setError('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const resetForm = () => {
    setFormData({ username: '', full_name: '', password: '', role: 'OPERATOR' });
    setEditingUser(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      if (editingUser) {
        const payload = { ...formData };
        if (!payload.password) delete payload.password;
        await api.put(`/api/admin/users/${editingUser.id}/`, payload);
        setSuccess(`User "${formData.username}" updated successfully`);
      } else {
        await api.post('/api/admin/users/', formData);
        setSuccess(`User "${formData.username}" created successfully`);
      }
      resetForm();
      fetchUsers();
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.detail || 'Operation failed');
    }
  };

  const handleEdit = (u) => {
    setEditingUser(u);
    setFormData({ username: u.username, full_name: u.full_name || '', password: '', role: u.role });
    setShowForm(true);
    setError('');
    setSuccess('');
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Are you sure you want to delete user "${u.username}"?`)) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/admin/users/${u.id}/`);
      setSuccess(`User "${u.username}" deleted`);
      fetchUsers();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete user');
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>User Management</h2>
        {!showForm && (
          <button className="btn btn-primary btn-sm" onClick={() => { resetForm(); setShowForm(true); }}>
            + Add User
          </button>
        )}
      </div>

      {error && <div className="banner error" role="alert">{error}</div>}
      {success && <div className="banner success" role="status">{success}</div>}

      {showForm && (
        <form className="card" onSubmit={handleSubmit} style={{ margin: '16px 0' }}>
          <div className="card-header">
            <h3>{editingUser ? 'Edit User' : 'Create New User'}</h3>
            <button type="button" className="btn btn-outline btn-xs" onClick={resetForm}>Cancel</button>
          </div>
          <div className="stats-grid">
            <div className="field-group">
              <label htmlFor="user-username">Username</label>
              <input
                id="user-username"
                type="text"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                required
                disabled={!!editingUser}
              />
            </div>
            <div className="field-group">
              <label htmlFor="user-fullname">Full Name</label>
              <input
                id="user-fullname"
                type="text"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                required
              />
            </div>
            <div className="field-group">
              <label htmlFor="user-password">Password {editingUser && '(leave blank to keep)'}</label>
              <input
                id="user-password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required={!editingUser}
              />
            </div>
            <div className="field-group">
              <label htmlFor="user-role">Role</label>
              <select
                id="user-role"
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              >
                <option value="OPERATOR">Operator</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="ADMIN">Admin</option>
                <option value="SUPPORT">Support</option>
              </select>
            </div>
          </div>
          <div style={{ padding: '12px 16px' }}>
            <button type="submit" className="btn btn-success">
              {editingUser ? 'Update User' : 'Create User'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p style={{ padding: '16px' }}>Loading users...</p>
      ) : (
        <table aria-label="User list">
          <thead>
            <tr>
              <th>Username</th>
              <th>Full Name</th>
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr><td colSpan="5" style={{ textAlign: 'center' }}>No users found</td></tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.full_name || '—'}</td>
                  <td><span className="badge">{u.role}</span></td>
                  <td>
                    <span className={`badge ${u.is_active ? 'badge-validated' : 'badge-rejected'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn btn-outline btn-xs"
                      onClick={() => handleEdit(u)}
                      aria-label={`Edit ${u.username}`}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-danger btn-xs"
                      onClick={() => handleDelete(u)}
                      aria-label={`Delete ${u.username}`}
                      style={{ marginLeft: '6px' }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ===========================
   MODEL MASTER TAB
   =========================== */
function ModelMasterTab() {
  const [models, setModels] = useState([]);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ model_code: '', model_name: '', model_year: '', vin_pattern: '' });

  const fetchModels = useCallback(async () => {
    setLoading(true);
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
    setUploading(true); setError(''); setImportResult(null);
    try {
      const res = await api.post('/api/admin/models/import/', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setImportResult(res.data);
      setFile(null);
      setSuccess(`Import complete: ${res.data.added_count} added, ${res.data.updated_count} updated`);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Import failed');
    } finally { setUploading(false); }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/api/admin/models/', formData);
      setSuccess(`Model ${formData.model_code} created`);
      setFormData({ model_code: '', model_name: '', model_year: '', vin_pattern: '' });
      setShowForm(false);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Create failed');
    }
  };

  const handleUpdate = async (id) => {
    setError('');
    try {
      await api.put(`/api/admin/models/${id}/`, formData);
      setSuccess(`Model updated`);
      setEditingId(null);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed');
    }
  };

  const handleDeactivate = async (id, code) => {
    if (!window.confirm(`Deactivate model ${code}? It will no longer be used for VIN matching.`)) return;
    try {
      await api.delete(`/api/admin/models/${id}/`);
      setSuccess(`Model ${code} deactivated`);
      fetchModels();
    } catch (err) {
      setError(err.response?.data?.error || 'Delete failed');
    }
  };

  const startEdit = (m) => {
    setEditingId(m.id);
    setFormData({ model_code: m.model_code, model_name: m.model_name, model_year: m.model_year, vin_pattern: m.vin_pattern });
  };

  return (
    <div>
      {error && <div className="banner error">{error} <button className="btn btn-xs btn-outline" onClick={() => setError('')}>×</button></div>}
      {success && <div className="banner success">{success} <button className="btn btn-xs btn-outline" onClick={() => setSuccess('')}>×</button></div>}

      {/* CSV Import Section */}
      <div className="card">
        <div className="card-header">
          <h3>📥 Import Model Master (CSV/Excel)</h3>
        </div>
        <form onSubmit={handleUpload} style={{padding:'16px', display:'flex', alignItems:'flex-end', gap:'12px', flexWrap:'wrap'}}>
          <div className="field-group" style={{flex:1, marginBottom:0}}>
            <label>Upload CSV file (columns: model_code, model_name, model_year, vin_pattern)</label>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setFile(e.target.files[0])} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={!file || uploading}>
            {uploading ? '⏳ Importing...' : '📤 Import File'}
          </button>
        </form>
        {importResult && (
          <div style={{padding:'0 16px 16px'}}>
            <div className="stats-grid">
              <div className="stat-card success"><div className="stat-value">{importResult.added_count}</div><div className="stat-label">Added</div></div>
              <div className="stat-card"><div className="stat-value">{importResult.updated_count}</div><div className="stat-label">Updated</div></div>
              <div className="stat-card error"><div className="stat-value">{importResult.errors?.length || 0}</div><div className="stat-label">Errors</div></div>
            </div>
          </div>
        )}
      </div>

      {/* Model List + Manual Entry */}
      <div className="card" style={{marginTop:'20px'}}>
        <div className="card-header">
          <h3>📋 Model Master Data ({models.length} entries)</h3>
          <button className="btn btn-success btn-sm" onClick={() => { setShowForm(!showForm); setEditingId(null); setFormData({model_code:'', model_name:'', model_year:'', vin_pattern:''}); }}>
            {showForm ? '✕ Cancel' : '+ Add Model'}
          </button>
        </div>

        {/* Add New Model Form */}
        {showForm && (
          <div className="inline-form">
            <h4>Add New Model</h4>
            <form onSubmit={handleCreate}>
              <div className="form-row">
                <div className="field-group">
                  <label>Model Code (max 6 chars) *</label>
                  <input type="text" maxLength="6" required value={formData.model_code} onChange={e => setFormData(p=>({...p, model_code: e.target.value}))} placeholder="e.g., BDG100" />
                </div>
                <div className="field-group">
                  <label>Model Name (max 20 chars) *</label>
                  <input type="text" maxLength="20" required value={formData.model_name} onChange={e => setFormData(p=>({...p, model_name: e.target.value}))} placeholder="e.g., MTN155-A" />
                </div>
                <div className="field-group">
                  <label>Model Year (4 digits) *</label>
                  <input type="text" maxLength="4" required pattern="[0-9]{4}" value={formData.model_year} onChange={e => setFormData(p=>({...p, model_year: e.target.value}))} placeholder="e.g., 2026" />
                </div>
                <div className="field-group">
                  <label>VIN Pattern (prefix match) *</label>
                  <input type="text" maxLength="25" required value={formData.vin_pattern} onChange={e => setFormData(p=>({...p, vin_pattern: e.target.value}))} placeholder="e.g., ME1RG" />
                </div>
              </div>
              <div style={{marginTop:'12px', display:'flex', gap:'8px'}}>
                <button type="submit" className="btn btn-success">💾 Save Model</button>
                <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)}>Cancel</button>
              </div>
            </form>
            <p style={{fontSize:'0.8rem', color:'var(--text-secondary)', marginTop:'8px'}}>
              ℹ️ <strong>VIN Pattern</strong> is used to match scanned Frame Numbers. The system uses prefix matching (longest match wins).
              For example, if VIN pattern is "ME1RG", any frame starting with "ME1RG..." will resolve to this model.
            </p>
          </div>
        )}

        {/* Model Table */}
        {loading ? (
          <p style={{padding:'20px', textAlign:'center'}}>Loading...</p>
        ) : models.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📭</div>
            <p>No models configured yet. Add models manually or import a CSV file.</p>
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
                {models.map((m) => (
                  <tr key={m.id} className={editingId === m.id ? 'editing-row' : ''}>
                    <td><strong>{m.model_code}</strong></td>
                    <td>
                      {editingId === m.id ? (
                        <input type="text" maxLength="20" value={formData.model_name} onChange={e => setFormData(p=>({...p, model_name: e.target.value}))} style={{width:'100%', padding:'4px 8px'}} />
                      ) : m.model_name}
                    </td>
                    <td>
                      {editingId === m.id ? (
                        <input type="text" maxLength="4" value={formData.model_year} onChange={e => setFormData(p=>({...p, model_year: e.target.value}))} style={{width:'60px', padding:'4px 8px'}} />
                      ) : m.model_year}
                    </td>
                    <td>
                      {editingId === m.id ? (
                        <input type="text" maxLength="25" value={formData.vin_pattern} onChange={e => setFormData(p=>({...p, vin_pattern: e.target.value}))} style={{width:'120px', padding:'4px 8px', fontFamily:'monospace'}} />
                      ) : <code>{m.vin_pattern}</code>}
                    </td>
                    <td>
                      <span className={`badge ${m.is_active ? 'badge-validated' : 'badge-rejected'}`}>
                        {m.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {editingId === m.id ? (
                        <div style={{display:'flex', gap:'4px'}}>
                          <button className="btn btn-success btn-xs" onClick={() => handleUpdate(m.id)}>💾 Save</button>
                          <button className="btn btn-outline btn-xs" onClick={() => setEditingId(null)}>Cancel</button>
                        </div>
                      ) : (
                        <div style={{display:'flex', gap:'4px'}}>
                          <button className="btn btn-outline btn-xs" onClick={() => startEdit(m)}>✏️ Edit</button>
                          {m.is_active && (
                            <button className="btn btn-danger btn-xs" onClick={() => handleDeactivate(m.id, m.model_code)}>🗑 Deactivate</button>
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
    </div>
  );
}

/* ===========================
   CONFIGURATION TAB
   =========================== */
function ConfigTab() {
  const [config, setConfig] = useState([]);
  const [editingKey, setEditingKey] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/admin/config/');
      setConfig(res.data.results || res.data);
    } catch (err) {
      setError('Failed to load configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  const startEdit = (item) => {
    setEditingKey(item.key);
    setEditValue(item.value);
    setError('');
    setSuccess('');
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setEditValue('');
  };

  const handleSave = async () => {
    setError('');
    setSuccess('');
    try {
      await api.put('/api/admin/config/', { key: editingKey, value: editValue });
      setSuccess(`Configuration "${editingKey}" updated`);
      setEditingKey(null);
      setEditValue('');
      fetchConfig();
    } catch (err) {
      setError(err.response?.data?.error || `Failed to update "${editingKey}"`);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>System Configuration</h2>
      </div>

      {error && <div className="banner error" role="alert">{error}</div>}
      {success && <div className="banner success" role="status">{success}</div>}

      {loading ? (
        <p style={{ padding: '16px' }}>Loading configuration...</p>
      ) : (
        <table aria-label="System configuration">
          <thead>
            <tr>
              <th>Key</th>
              <th>Value</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {config.length === 0 ? (
              <tr><td colSpan="3" style={{ textAlign: 'center' }}>No configuration items</td></tr>
            ) : (
              config.map((item) => (
                <tr key={item.key}>
                  <td><strong>{item.key}</strong></td>
                  <td>
                    {editingKey === item.key ? (
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSave();
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        autoFocus
                        aria-label={`Edit value for ${item.key}`}
                        style={{ width: '100%' }}
                      />
                    ) : (
                      <span onClick={() => startEdit(item)} style={{ cursor: 'pointer' }}>
                        {item.value}
                      </span>
                    )}
                  </td>
                  <td>
                    {editingKey === item.key ? (
                      <>
                        <button className="btn btn-success btn-xs" onClick={handleSave}>Save</button>
                        <button className="btn btn-outline btn-xs" onClick={cancelEdit} style={{ marginLeft: '6px' }}>Cancel</button>
                      </>
                    ) : (
                      <button
                        className="btn btn-outline btn-xs"
                        onClick={() => startEdit(item)}
                        aria-label={`Edit ${item.key}`}
                      >
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ===========================
   RECORDS TAB
   =========================== */
function RecordsTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [records, setRecords] = useState([]);
  const [editingRecord, setEditingRecord] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.get('/api/support/search/', { params: { frame_no: searchTerm } });
      setRecords(res.data.results || res.data);
      if ((res.data.results || res.data).length === 0) {
        setError('No records found for the given frame number');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (rec) => {
    setEditingRecord(rec.id);
    setEditForm({
      frame_no: rec.frame_no || '',
      engine_no: rec.engine_no || '',
      ccu_id: rec.ccu_id || '',
      model: rec.model || rec.model_name || '',
    });
    setError('');
    setSuccess('');
  };

  const cancelEdit = () => {
    setEditingRecord(null);
    setEditForm({});
  };

  const handleSaveEdit = async () => {
    setError('');
    setSuccess('');
    try {
      await api.put(`/api/admin/records/${editingRecord}/edit/`, editForm);
      setSuccess('Record updated successfully');
      setEditingRecord(null);
      setEditForm({});
      // Re-run search to refresh results
      const res = await api.get('/api/support/search/', { params: { frame_no: searchTerm } });
      setRecords(res.data.results || res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update record');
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
    <div className="card">
      <div className="card-header">
        <h2>Records Management</h2>
      </div>

      {error && <div className="banner error" role="alert">{error}</div>}
      {success && <div className="banner success" role="status">{success}</div>}

      {/* Search */}
      <form onSubmit={handleSearch} style={{ padding: '16px', display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
        <div className="field-group" style={{ flex: 1 }}>
          <label htmlFor="record-frame-search">Search by Frame Number</label>
          <input
            id="record-frame-search"
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Enter frame number..."
            required
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {/* Results */}
      {records.length > 0 && (
        <table aria-label="Records search results">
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
            {records.map((rec) => (
              <React.Fragment key={rec.id}>
                <tr>
                  <td>{rec.frame_no}</td>
                  <td>{rec.engine_no}</td>
                  <td>{rec.ccu_id || rec.ccu_id_masked}</td>
                  <td>{rec.model_name || rec.model}</td>
                  <td>
                    <span className={`badge ${getStatusBadge(rec.status)}`}>{rec.status}</span>
                  </td>
                  <td>{rec.scanned_at ? new Date(rec.scanned_at).toLocaleString() : '—'}</td>
                  <td>
                    {rec.status !== 'EXPORTED' ? (
                      <button
                        className="btn btn-outline btn-xs"
                        onClick={() => startEdit(rec)}
                        aria-label={`Edit record ${rec.frame_no}`}
                      >
                        Edit
                      </button>
                    ) : (
                      <span className="btn-xs" style={{ opacity: 0.5 }}>Locked</span>
                    )}
                  </td>
                </tr>
                {editingRecord === rec.id && (
                  <tr>
                    <td colSpan="7">
                      <div className="card" style={{ margin: '8px 0', padding: '16px' }}>
                        <h4 style={{ marginBottom: '12px' }}>Edit Record (Pre-Export)</h4>
                        <div className="stats-grid">
                          <div className="field-group">
                            <label htmlFor={`edit-frame-${rec.id}`}>Frame No</label>
                            <input
                              id={`edit-frame-${rec.id}`}
                              type="text"
                              value={editForm.frame_no}
                              onChange={(e) => setEditForm({ ...editForm, frame_no: e.target.value })}
                            />
                          </div>
                          <div className="field-group">
                            <label htmlFor={`edit-engine-${rec.id}`}>Engine No</label>
                            <input
                              id={`edit-engine-${rec.id}`}
                              type="text"
                              value={editForm.engine_no}
                              onChange={(e) => setEditForm({ ...editForm, engine_no: e.target.value })}
                            />
                          </div>
                          <div className="field-group">
                            <label htmlFor={`edit-ccu-${rec.id}`}>CCU ID</label>
                            <input
                              id={`edit-ccu-${rec.id}`}
                              type="text"
                              value={editForm.ccu_id}
                              onChange={(e) => setEditForm({ ...editForm, ccu_id: e.target.value })}
                            />
                          </div>
                          <div className="field-group">
                            <label htmlFor={`edit-model-${rec.id}`}>Model</label>
                            <input
                              id={`edit-model-${rec.id}`}
                              type="text"
                              value={editForm.model}
                              onChange={(e) => setEditForm({ ...editForm, model: e.target.value })}
                            />
                          </div>
                        </div>
                        <div style={{ marginTop: '12px' }}>
                          <button className="btn btn-success btn-sm" onClick={handleSaveEdit}>Save Changes</button>
                          <button className="btn btn-outline btn-sm" onClick={cancelEdit} style={{ marginLeft: '8px' }}>Cancel</button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
