import React, { useState, useEffect, useCallback } from 'react';
import './Dashboard.css';
import StatusIndicator from './StatusIndicator';
import ControlPanel from './ControlPanel';
import ConnectionStatus from './ConnectionStatus';

function Dashboard() {
  const [plcState, setPlcState] = useState({
    y0: false,
    x0: false,
    timestamp: null
  });
  
  const [connected, setConnected] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const ws = React.useRef(null);

  // ============================================================================
  // WebSocket Connection
  // ============================================================================
  
  useEffect(() => {
    connectWebSocket();
    
    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, []);

  const connectWebSocket = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // In development: connect to backend on port 3001
    // In production: use same host as frontend
    const backendPort = process.env.REACT_APP_BACKEND_PORT || '3001';
    const host = process.env.NODE_ENV === 'production' 
      ? window.location.host 
      : `${window.location.hostname}:${backendPort}`;
    const wsUrl = `${protocol}//${host}`;
    
    console.log('🔌 Connecting to WebSocket:', wsUrl);
    
    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      console.log('✅ WebSocket connected');
      setWsConnected(true);
      setError(null);
    };

    ws.current.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        
        if (message.type === 'init' || message.type === 'plc-update') {
          setPlcState(message.data);
          // Update PLC connection status
          const plcConnected = message.connected !== undefined ? message.connected : 
                               message.plcConnected !== undefined ? message.plcConnected : true;
          setConnected(plcConnected);
        } else if (message.type === 'connection-status') {
          // Real-time connection status update
          console.log('📡 PLC Connection status:', message.connected ? 'ONLINE' : 'OFFLINE');
          setConnected(message.connected);
          if (message.data) {
            setPlcState(message.data);
          }
        }
      } catch (err) {
        console.error('Error parsing WebSocket message:', err);
      }
    };

    ws.current.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
      setError('WebSocket connection error');
    };

    ws.current.onclose = () => {
      console.log('🔌 WebSocket disconnected');
      setWsConnected(false);
      
      // Auto reconnect after 3 seconds
      setTimeout(() => {
        console.log('🔄 Attempting to reconnect...');
        connectWebSocket();
      }, 3000);
    };
  }, []);

  // ============================================================================
  // Control Functions
  // ============================================================================

  const handleStart = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/plc/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      const data = await response.json();
      
      if (data.success) {
        console.log('✅ Device started');
        // WebSocket will update state automatically
      } else {
        throw new Error(data.error || 'Failed to start device');
      }
    } catch (err) {
      console.error('❌ Start error:', err);
      setError('Failed to start device: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/plc/stop', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      const data = await response.json();
      
      if (data.success) {
        console.log('✅ Device stopped');
        // WebSocket will update state automatically
      } else {
        throw new Error(data.error || 'Failed to stop device');
      }
    } catch (err) {
      console.error('❌ Stop error:', err);
      setError('Failed to stop device: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ============================================================================
  // Render
  // ============================================================================

  return (
    <div className="dashboard">
      {/* Header */}
      <header className="dashboard-header">
        <div className="header-left">
          <h1 className="dashboard-title">
            <span className="icon">🏭</span>
            PLC Dashboard
          </h1>
          <p className="dashboard-subtitle">Mitsubishi FX5U-32 Controller</p>
        </div>
        
        <ConnectionStatus 
          plcConnected={connected}
          wsConnected={wsConnected}
        />
      </header>

      {/* Error Message */}
      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠️</span>
          {error}
        </div>
      )}

      {/* Main Content */}
      <main className="dashboard-main">
        <div className="dashboard-grid">
          
          {/* Status Panel */}
          <div className="panel status-panel">
            <h2 className="panel-title">
              <span className="panel-icon">📊</span>
              Device Status
            </h2>
            
            <StatusIndicator 
              x0={plcState.x0}
              y0={plcState.y0}
              timestamp={plcState.timestamp}
            />
          </div>

          {/* Control Panel */}
          <div className="panel control-panel">
            <h2 className="panel-title">
              <span className="panel-icon">🎮</span>
              Device Control
            </h2>
            
            <ControlPanel
              onStart={handleStart}
              onStop={handleStop}
              loading={loading}
              disabled={!wsConnected}
              deviceRunning={plcState.y0}
            />
          </div>

          {/* I/O Mapping Info */}
          <div className="panel info-panel">
            <h2 className="panel-title">
              <span className="panel-icon">🔌</span>
              I/O Mapping
            </h2>
            
            <div className="io-mapping">
              <div className="io-item">
                <div className="io-label">
                  <span className="io-badge output">Y0</span>
                  <span>Device Control</span>
                </div>
                <div className={`io-status ${plcState.y0 ? 'active' : 'inactive'}`}>
                  {plcState.y0 ? 'HIGH' : 'LOW'}
                </div>
              </div>
              
              <div className="io-item">
                <div className="io-label">
                  <span className="io-badge input">X0</span>
                  <span>Device Feedback</span>
                </div>
                <div className={`io-status ${plcState.x0 ? 'active' : 'inactive'}`}>
                  {plcState.x0 ? 'HIGH' : 'LOW'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="dashboard-footer">
        <div className="footer-content">
          <span>Protocol: Modbus TCP</span>
          <span className="separator">•</span>
          <span>PLC: FX5U-32</span>
          <span className="separator">•</span>
          <span>
            Last update: {plcState.timestamp 
              ? new Date(plcState.timestamp).toLocaleTimeString() 
              : 'N/A'}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default Dashboard;
