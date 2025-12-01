import React from 'react';
import './ConnectionStatus.css';

function ConnectionStatus({ plcConnected, wsConnected }) {
  return (
    <div className="connection-status">
      <div className={`connection-item ${plcConnected ? 'connected' : 'disconnected'}`}>
        <div className="connection-indicator"></div>
        <div className="connection-label">
          <span className="connection-name">PLC</span>
          <span className="connection-state">
            {plcConnected ? 'Connected' : 'Offline'}
          </span>
        </div>
      </div>

      <div className={`connection-item ${wsConnected ? 'connected' : 'disconnected'}`}>
        <div className="connection-indicator"></div>
        <div className="connection-label">
          <span className="connection-name">WebSocket</span>
          <span className="connection-state">
            {wsConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default ConnectionStatus;
