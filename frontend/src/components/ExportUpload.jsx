import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function ExportUpload() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [exportHistory, setExportHistory] = useState([]);
  const [failedUploads, setFailedUploads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState('');
  const [previewData, setPreviewData] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, failedRes] = await Promise.all([
        api.get('/api/supervisor/summary/').catch(() => ({ data: null })),
        api.get('/api/support/failed-uploads/').catch(() => ({ data: [] })),
      ]);
      setStats(statsRes.data);
      setFailedUploads(failedRes.data || []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleExport = async () => {
    if (!window.confirm('Generate export file for all validated (un-exported) records and upload to Yamaha S3?')) return;
    setExporting(true);
    setMessage('');
    try {
      const res = await api.post('/api/export/trigger/');
      setMessage(`✓ Export job queued successfully! Task ID: ${res.data.task_id}`);
      setTimeout(fetchData, 5000); // Refresh after 5s
    } catch (err) {
      setMessage(`✗ Export failed: ${err.response?.data?.error || 'Unknown error'}`);
    } finally {
      setExporting(false);
    }
  };

  const handleRetry = async (jobId) => {
    try {
      await api.post(`/api/support/retry/${jobId}/`);
      setMessage('✓ Upload retry queued');
      setTimeout(fetchData, 3000);
    } catch (err) {
      setMessage(`✗ Retry failed: ${err.response?.data?.error || 'Unknown error'}`);
    }
  };

  const showPreview = async () => {
    try {
      const res = await api.get('/api/scan/records/?status=VALIDATED');
      setPreviewData(res.data);
    } catch (err) {
      setMessage('✗ Failed to load preview');
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="page-title-bar">
        <div>
          <h1>📤 Export & Upload</h1>
          <p className="page-subtitle">Steps 11-13: Generate data file, format per Yamaha spec, upload to AWS S3</p>
        </div>
        <div style={{display:'flex', gap:'8px'}}>
          <button className="btn btn-outline" onClick={showPreview}>👁 Preview Export</button>
          <button className="btn btn-success" onClick={handleExport} disabled={exporting}>
            {exporting ? '⏳ Exporting...' : '🚀 Trigger Export'}
          </button>
        </div>
      </div>

      {/* Message */}
      {message && (
        <div style={{padding:'16px 32px'}}>
          <div className={`banner ${message.startsWith('✓') ? 'success' : 'error'}`}>{message}</div>
        </div>
      )}

      {/* Workflow Steps Overview */}
      <div style={{padding:'24px 32px'}}>
        <div className="card">
          <div className="card-header"><h3>📋 Export Workflow</h3></div>
          <div className="workflow-steps">
            <div className="wf-step">
              <div className="wf-step-num">11</div>
              <div className="wf-step-content">
                <strong>File Generation</strong>
                <p>Gather all VALIDATED records → Generate pipe-delimited .data file</p>
              </div>
              <div className="wf-step-status">{stats?.validated > 0 ? `${stats.validated} records ready` : 'No records pending'}</div>
            </div>
            <div className="wf-step">
              <div className="wf-step-num">12</div>
              <div className="wf-step-content">
                <strong>File Formatting</strong>
                <p>Format: |Prod_No|SCCU_Code|Model_Code|Model_Name|Year|Frame_No| + header row</p>
              </div>
              <div className="wf-step-status">Yamaha Spec v1</div>
            </div>
            <div className="wf-step">
              <div className="wf-step-num">13</div>
              <div className="wf-step-content">
                <strong>AWS S3 Upload</strong>
                <p>Upload to y-mc-prd-common/VIN_MAP_IF/&#123;BaseCode&#125;/ before 04:30 UTC</p>
              </div>
              <div className="wf-step-status">Deadline: 04:30 UTC</div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="stats-grid" style={{padding:'0 32px'}}>
          <div className="stat-card success">
            <div className="stat-value">{stats.validated}</div>
            <div className="stat-label">Ready for Export</div>
          </div>
          <div className="stat-card" style={{borderTopColor:'#1a73e8'}}>
            <div className="stat-value">{stats.exported}</div>
            <div className="stat-label">Exported Today</div>
          </div>
          <div className="stat-card warning">
            <div className="stat-value">{failedUploads.length}</div>
            <div className="stat-label">Failed Uploads</div>
          </div>
        </div>
      )}

      {/* Failed Uploads */}
      {failedUploads.length > 0 && (
        <div className="card" style={{margin:'24px 32px'}}>
          <div className="card-header">
            <h3>❌ Failed Uploads (Retry Available)</h3>
          </div>
          <table>
            <thead>
              <tr>
                <th>Filename</th>
                <th>Records</th>
                <th>Generated</th>
                <th>Error</th>
                <th>Retries</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {failedUploads.map(job => (
                <tr key={job.id}>
                  <td><code style={{fontSize:'0.8rem'}}>{job.filename}</code></td>
                  <td>{job.record_count}</td>
                  <td style={{fontSize:'0.8rem'}}>{job.generated_at ? new Date(job.generated_at).toLocaleString() : '—'}</td>
                  <td><span style={{color:'var(--error)',fontSize:'0.8rem'}}>{job.error_message || 'Upload failed'}</span></td>
                  <td>{job.retry_count}</td>
                  <td><button className="btn btn-warning btn-xs" onClick={() => handleRetry(job.id)}>🔄 Retry Upload</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Export Preview Modal */}
      {previewData && (
        <div className="modal-overlay" onClick={() => setPreviewData(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{maxWidth:'900px'}}>
            <div className="modal-header">
              <h2>Export File Preview ({previewData.length} records)</h2>
              <button className="modal-close" onClick={() => setPreviewData(null)}>×</button>
            </div>
            <p style={{marginBottom:'16px',fontSize:'0.85rem',color:'var(--text-secondary)'}}>
              This is how the data will appear in the exported .data file (pipe-delimited, Yamaha format):
            </p>
            <div style={{background:'#1a1d23',borderRadius:'8px',padding:'16px',overflow:'auto',maxHeight:'400px'}}>
              <pre style={{color:'#e8eaed',fontSize:'0.75rem',lineHeight:'1.6',margin:0,fontFamily:'Courier New, monospace'}}>
{/* Header */}
<span style={{color:'#90caf9'}}>|Production No |SCCU Code           |Model |Model Name          |Year|Frame No                 |</span>
{'\n'}
{/* Data rows */}
{previewData.slice(0, 20).map((rec, i) => (
  <span key={i}>
    |{' '.repeat(12)}|{(rec.sccu_code || '').padEnd(20)}|{(rec.model_code || '').padEnd(6)}|{(rec.model_name || '').padEnd(20)}|{(rec.model_year || '').padEnd(4)}|{(rec.frame_no || '').padEnd(25)}|{'\n'}
  </span>
))}
{previewData.length > 20 && <span style={{color:'#ffd54f'}}>... and {previewData.length - 20} more records</span>}
              </pre>
            </div>
            <div className="modal-footer">
              <span style={{fontSize:'0.8rem',color:'var(--text-secondary)'}}>File: MAW_YYYYMMDDHHMMSS_00.data | UTF-8 | LF line endings</span>
              <button className="btn btn-outline" onClick={() => setPreviewData(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
