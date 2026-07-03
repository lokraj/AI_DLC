import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { playSuccess, playError, playWarning } from '../utils/sounds';
import api from '../api/client';

/*
 * SCANNING CONSOLE - Designed for ZERO TRAINING factory operation
 * 
 * The operator just needs to:
 * 1. Scan frame barcode (system shows big green "CAPTURED")
 * 2. Scan engine barcode (system shows big green "CAPTURED") 
 * 3. Scan SCCU QR code (system shows big green "LINKED SUCCESSFULLY")
 * 
 * Everything auto-advances. Big text. Unmistakable colors.
 */

export default function ScanningConsole() {
  const { user } = useAuth();
  const [step, setStep] = useState(1); // 1=Frame, 2=Engine, 3=SCCU, 4=Result
  const [frameNo, setFrameNo] = useState('');
  const [engineNo, setEngineNo] = useState('');
  const [sccuQr, setSccuQr] = useState('');
  const [result, setResult] = useState(null); // final result after step 3
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [scanCount, setScanCount] = useState(0);

  const inputRef = useRef(null);

  // Always focus the active input
  useEffect(() => {
    if (step <= 3 && inputRef.current) {
      inputRef.current.focus();
    }
  }, [step]);

  // Auto-reset after showing result
  useEffect(() => {
    if (step === 4 && result && !error) {
      const timer = setTimeout(() => resetAll(), 4000);
      return () => clearTimeout(timer);
    }
  }, [step, result, error]);

  const resetAll = useCallback(() => {
    setStep(1);
    setFrameNo('');
    setEngineNo('');
    setSccuQr('');
    setResult(null);
    setError('');
    setProcessing(false);
  }, []);

  // Step 1: Frame Number captured
  const handleFrameSubmit = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const val = frameNo.trim().toUpperCase();
    if (!val.match(/^[A-Z0-9]+$/) || (val.length !== 17 && val.length !== 25)) {
      playError();
      setError('❌ Invalid frame number. Must be 17 or 25 characters (letters and numbers only).');
      return;
    }
    playSuccess();
    setError('');
    setFrameNo(val);
    setStep(2);
  };

  // Step 2: Engine Number captured
  const handleEngineSubmit = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const val = engineNo.trim().toUpperCase();
    if (!val.match(/^[A-Z0-9]+$/) || val.length < 17 || val.length > 25) {
      playError();
      setError('❌ Invalid engine number. Must be 17-25 characters (letters and numbers only).');
      return;
    }
    playSuccess();
    setError('');
    setEngineNo(val);
    setStep(3);
  };

  // Step 3: SCCU QR → submit to backend
  const handleSccuSubmit = async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const val = sccuQr.trim();
    if (!val.match(/^\d{24}$/)) {
      playError();
      setError('❌ Invalid SCCU QR code. Must be exactly 24 digits (numbers only).');
      return;
    }
    setError('');
    setSccuQr(val);
    setProcessing(true);

    try {
      const res = await api.post('/api/scan/submit/', {
        frame_no: frameNo,
        engine_no: engineNo,
        sccu_qr: val,
      });

      if (res.data.success) {
        setResult(res.data);
        setScanCount(prev => prev + 1);
        if (res.data.is_duplicate) {
          playWarning();
        } else {
          playSuccess();
        }
        setStep(4);
      } else {
        playError();
        setError(`❌ ${res.data.error || 'Something went wrong'}`);
      }
    } catch (err) {
      playError();
      const data = err.response?.data;
      if (data && typeof data === 'object') {
        const msgs = Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
        setError(`❌ ${msgs.join('. ')}`);
      } else {
        setError('❌ Connection error. Please try again.');
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleExport = async () => {
    if (!window.confirm('Export all validated records to Yamaha?')) return;
    try {
      await api.post('/api/export/trigger/');
      alert('✅ Export started! File will be generated and uploaded to Yamaha S3.');
    } catch (err) {
      alert('❌ Export failed: ' + (err.response?.data?.error || 'Unknown error'));
    }
  };

  return (
    <div className="scan-wizard">
      {/* Top Bar */}
      <div className="scan-topbar">
        <div className="scan-topbar-left">
          <span className="scan-logo">🏭 Y-Connect</span>
          <span className="scan-user">👤 <strong>{user?.username}</strong> ({user?.role})</span>
        </div>
        <div className="scan-topbar-right">
          <span className="scan-counter-badge">✅ {scanCount} bikes linked</span>
          {(user?.role === 'ADMIN' || user?.role === 'SUPERVISOR') && (
            <a href="/models" className="btn-quick-link">🏍️ Models</a>
          )}
          <button className="btn btn-export-top" onClick={handleExport}>📤 Export</button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="scan-progress">
        <div className={`prog-step ${step >= 1 ? 'active' : ''} ${step > 1 ? 'done' : ''}`}>
          <div className="prog-dot">{step > 1 ? '✓' : '1'}</div>
          <span>Frame Number</span>
        </div>
        <div className="prog-line"></div>
        <div className={`prog-step ${step >= 2 ? 'active' : ''} ${step > 2 ? 'done' : ''}`}>
          <div className="prog-dot">{step > 2 ? '✓' : '2'}</div>
          <span>Engine Number</span>
        </div>
        <div className="prog-line"></div>
        <div className={`prog-step ${step >= 3 ? 'active' : ''} ${step > 3 ? 'done' : ''}`}>
          <div className="prog-dot">{step > 3 ? '✓' : '3'}</div>
          <span>SCCU QR Code</span>
        </div>
      </div>

      {/* Main Scan Area */}
      <div className="scan-main">

        {/* ERROR DISPLAY */}
        {error && (
          <div className="scan-error-box">
            <div className="scan-error-text">{error}</div>
            <button className="btn btn-outline" onClick={() => setError('')}>Dismiss</button>
          </div>
        )}

        {/* STEP 1: Frame Number */}
        {step === 1 && !error && (
          <div className="scan-step-card">
            <div className="scan-step-icon">📋</div>
            <h2 className="scan-step-title">Step 1: Scan Frame Number</h2>
            <p className="scan-step-desc">Point the scanner at the <strong>frame barcode</strong> on the motorcycle</p>
            <div className="scan-input-wrapper">
              <input
                ref={inputRef}
                type="text"
                value={frameNo}
                onChange={(e) => setFrameNo(e.target.value)}
                onKeyDown={handleFrameSubmit}
                className="scan-big-input"
                placeholder="Scan frame barcode here..."
                autoComplete="off"
                autoFocus
              />
              <div className="scan-char-count">
                <span className={`char-badge ${frameNo.length === 17 || frameNo.length === 25 ? 'valid' : frameNo.length > 0 ? 'typing' : ''}`}>
                  {frameNo.length} / {frameNo.length <= 17 ? '17' : '25'} characters
                </span>
                {frameNo.length > 0 && frameNo.length !== 17 && frameNo.length !== 25 && (
                  <span className="char-hint">Need exactly 17 or 25</span>
                )}
                {(frameNo.length === 17 || frameNo.length === 25) && (
                  <span className="char-valid">✓ Valid length — Press Enter</span>
                )}
              </div>
              <div className="scan-input-hint">
                ℹ️ Alphanumeric only • Exactly 17 or 25 characters • Press Enter to continue
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Engine Number */}
        {step === 2 && !error && (
          <div className="scan-step-card">
            <div className="scan-step-icon">⚙️</div>
            <h2 className="scan-step-title">Step 2: Scan Engine Number</h2>
            <p className="scan-step-desc">Point the scanner at the <strong>engine barcode</strong></p>
            <div className="scan-captured-info">
              ✅ Frame: <code>{frameNo}</code>
            </div>
            <div className="scan-input-wrapper">
              <input
                ref={inputRef}
                type="text"
                value={engineNo}
                onChange={(e) => setEngineNo(e.target.value)}
                onKeyDown={handleEngineSubmit}
                className="scan-big-input"
                placeholder="Scan engine barcode here..."
                autoComplete="off"
                autoFocus
              />
              <div className="scan-char-count">
                <span className={`char-badge ${engineNo.length >= 17 && engineNo.length <= 25 ? 'valid' : engineNo.length > 0 ? 'typing' : ''}`}>
                  {engineNo.length} / 17-25 characters
                </span>
                {engineNo.length > 0 && engineNo.length < 17 && (
                  <span className="char-hint">Need at least {17 - engineNo.length} more</span>
                )}
                {engineNo.length >= 17 && engineNo.length <= 25 && (
                  <span className="char-valid">✓ Valid length — Press Enter</span>
                )}
                {engineNo.length > 25 && (
                  <span className="char-hint" style={{color:'var(--error)'}}>Too long! Max 25</span>
                )}
              </div>
              <div className="scan-input-hint">
                ℹ️ Alphanumeric only • 17 to 25 characters • Press Enter to continue
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: SCCU QR Code */}
        {step === 3 && !error && !processing && (
          <div className="scan-step-card">
            <div className="scan-step-icon">📱</div>
            <h2 className="scan-step-title">Step 3: Scan SCCU QR Code</h2>
            <p className="scan-step-desc">Point the scanner at the <strong>QR code on the SCCU device</strong></p>
            <div className="scan-captured-info">
              ✅ Frame: <code>{frameNo}</code><br/>
              ✅ Engine: <code>{engineNo}</code>
            </div>
            <div className="scan-input-wrapper">
              <input
                ref={inputRef}
                type="text"
                value={sccuQr}
                onChange={(e) => setSccuQr(e.target.value)}
                onKeyDown={handleSccuSubmit}
                className="scan-big-input"
                placeholder="Scan SCCU QR code here..."
                autoComplete="off"
                autoFocus
              />
              <div className="scan-char-count">
                <span className={`char-badge ${sccuQr.length === 24 ? 'valid' : sccuQr.length > 0 ? 'typing' : ''}`}>
                  {sccuQr.length} / 24 digits
                </span>
                {sccuQr.length > 0 && sccuQr.length < 24 && (
                  <span className="char-hint">Need {24 - sccuQr.length} more digits</span>
                )}
                {sccuQr.length === 24 && (
                  <span className="char-valid">✓ Valid — Press Enter to submit</span>
                )}
                {sccuQr.length > 24 && (
                  <span className="char-hint" style={{color:'var(--error)'}}>Too long! Exactly 24</span>
                )}
              </div>
              <div className="scan-input-hint">
                ℹ️ Numeric digits only (0-9) • Exactly 24 digits • Press Enter to submit
              </div>
            </div>
          </div>
        )}

        {/* PROCESSING */}
        {processing && (
          <div className="scan-step-card scan-processing">
            <div className="scan-step-icon spinning">⏳</div>
            <h2 className="scan-step-title">Processing...</h2>
            <p className="scan-step-desc">Decrypting SCCU code and linking to motorcycle</p>
          </div>
        )}

        {/* STEP 4: RESULT */}
        {step === 4 && result && !result.is_duplicate && (
          <div className={`scan-result-card ${result.model_missing ? 'warning' : 'success'}`}>
            <div className="scan-result-icon">{result.model_missing ? '⚠️' : '✅'}</div>
            <h2 className="scan-result-title">{result.model_missing ? 'LINKED — Model Missing!' : 'LINKED SUCCESSFULLY!'}</h2>
            <p className="scan-result-subtitle">
              {result.model_missing
                ? 'Record saved but model data is missing. Please add the model to Model Master.'
                : 'Motorcycle and SCCU device are now connected'}
            </p>
            <div className="scan-result-details">
              <div className="result-row"><span className="result-label">CCU ID:</span> <span className="result-value">{result.ccu_id}</span></div>
              <div className="result-row"><span className="result-label">Frame:</span> <span className="result-value">{frameNo}</span></div>
              {result.model_code && <div className="result-row"><span className="result-label">Model:</span> <span className="result-value">{result.model_name} ({result.model_code})</span></div>}
            </div>
            {result.model_missing && (
              <div className="model-missing-action">
                <p>👆 VIN prefix <code>{frameNo.substring(0, 5)}</code> has no matching model.</p>
                {(user?.role === 'ADMIN' || user?.role === 'SUPERVISOR') ? (
                  <a href="/models" className="btn btn-warning" style={{textDecoration:'none', marginTop:'8px', display:'inline-block'}}>🏍️ Go to Model Master → Add Model</a>
                ) : (
                  <p style={{marginTop:'8px', fontSize:'0.85rem'}}>📞 Please inform your <strong>Supervisor</strong> or <strong>Admin</strong> to add this model in the Model Master page.</p>
                )}
              </div>
            )}
            <div className="scan-result-auto">Next bike in 4 seconds...</div>
          </div>
        )}

        {step === 4 && result && result.is_duplicate && (
          <div className="scan-result-card warning">
            <div className="scan-result-icon">⚠️</div>
            <h2 className="scan-result-title">DUPLICATE DETECTED</h2>
            <p className="scan-result-subtitle">Record saved but sent to supervisor for review</p>
            <div className="scan-result-details">
              <div className="result-row"><span className="result-label">Reason:</span> <span className="result-value">{result.duplicate_reason}</span></div>
            </div>
            <p className="scan-result-note">This does NOT stop you. Continue with the next bike.</p>
            <div className="scan-result-auto">Next bike in 4 seconds...</div>
          </div>
        )}
      </div>

      {/* Bottom: Quick Reset + Quick Links */}
      <div className="scan-bottom-bar">
        <button className="btn btn-outline" onClick={resetAll}>↺ Start Over</button>
        <div className="scan-quick-links">
          <a href="/models" className="quick-link-card">🏍️ <span>Add/Upload Models</span></a>
          <a href="/records" className="quick-link-card">📋 <span>View Records</span></a>
          <a href="/export" className="quick-link-card">📤 <span>Export to Yamaha</span></a>
        </div>
        <span className="scan-bottom-hint">Auto-advances between fields • Results clear after 4s</span>
      </div>
    </div>
  );
}
