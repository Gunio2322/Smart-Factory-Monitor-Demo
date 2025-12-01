import React from 'react';
import './StatusIndicator.css';

function StatusIndicator({ x0, y0, timestamp }) {
  const getStatusText = () => {
    if (y0 && x0) {
      return 'RUNNING';
    } else if (y0 && !x0) {
      return 'STARTING...';
    } else {
      return 'STOPPED';
    }
  };

  const getStatusClass = () => {
    if (y0 && x0) {
      return 'running';
    } else if (y0 && !x0) {
      return 'starting';
    } else {
      return 'stopped';
    }
  };

  const status = getStatusText();
  const statusClass = getStatusClass();

  return (
    <div className="status-indicator-container">
      {/* Main LED Indicator */}
      <div className={`led-indicator ${statusClass}`}>
        <div className="led-glow"></div>
        <div className="led-core"></div>
      </div>

      {/* Status Text */}
      <div className={`status-text ${statusClass}`}>
        {status}
      </div>

      {/* Status Details */}
      <div className="status-details">
        <div className="status-detail-item">
          <span className="detail-label">Control (Y0):</span>
          <span className={`detail-value ${y0 ? 'active' : 'inactive'}`}>
            {y0 ? '● ON' : '○ OFF'}
          </span>
        </div>
        
        <div className="status-detail-item">
          <span className="detail-label">Feedback (X0):</span>
          <span className={`detail-value ${x0 ? 'active' : 'inactive'}`}>
            {x0 ? '● ON' : '○ OFF'}
          </span>
        </div>
      </div>

      {/* Status Message */}
      <div className="status-message">
        {y0 && x0 && (
          <div className="message success">
            <span className="message-icon">✓</span>
            Device is running normally
          </div>
        )}
        
        {y0 && !x0 && (
          <div className="message warning">
            <span className="message-icon">⏱</span>
            Waiting for device feedback...
          </div>
        )}
        
        {!y0 && x0 && (
          <div className="message warning">
            <span className="message-icon">⚠</span>
            Device running without control signal
          </div>
        )}
        
        {!y0 && !x0 && (
          <div className="message info">
            <span className="message-icon">○</span>
            Device is stopped
          </div>
        )}
      </div>
    </div>
  );
}

export default StatusIndicator;
