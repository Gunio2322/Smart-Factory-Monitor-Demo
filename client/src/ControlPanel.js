import React from 'react';
import './ControlPanel.css';

function ControlPanel({ onStart, onStop, loading, disabled, deviceRunning }) {
  return (
    <div className="control-panel-container">
      <div className="control-buttons">
        <button
          className="control-btn start-btn"
          onClick={onStart}
          disabled={disabled || loading || deviceRunning}
          title={disabled ? 'Waiting for connection...' : 'Start device'}
        >
          <span className="btn-icon">▶</span>
          <span className="btn-text">START</span>
          {loading && !deviceRunning && <span className="btn-spinner"></span>}
        </button>

        <button
          className="control-btn stop-btn"
          onClick={onStop}
          disabled={disabled || loading || !deviceRunning}
          title={disabled ? 'Waiting for connection...' : 'Stop device'}
        >
          <span className="btn-icon">■</span>
          <span className="btn-text">STOP</span>
          {loading && deviceRunning && <span className="btn-spinner"></span>}
        </button>
      </div>

      {/* Control Instructions */}
      <div className="control-instructions">
        <div className="instruction-item">
          <span className="instruction-icon">▶</span>
          <span className="instruction-text">START - Sets Y0 to HIGH</span>
        </div>
        <div className="instruction-item">
          <span className="instruction-icon">■</span>
          <span className="instruction-text">STOP - Sets Y0 to LOW</span>
        </div>
      </div>

      {/* Status Indicators */}
      <div className="control-status">
        {disabled && (
          <div className="status-badge disconnected">
            <span className="badge-icon">⚠</span>
            <span>No Connection</span>
          </div>
        )}
        
        {!disabled && deviceRunning && (
          <div className="status-badge running">
            <span className="badge-icon">●</span>
            <span>Device Active</span>
          </div>
        )}
        
        {!disabled && !deviceRunning && (
          <div className="status-badge stopped">
            <span className="badge-icon">○</span>
            <span>Device Stopped</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default ControlPanel;
