import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import ModbusRTU from 'modbus-serial';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json());
app.use(express.static('public'));
// React app served by webpack-dev-server in development
// app.use(express.static('client/build')); // Uncomment for production

// ============================================================================
// PLC STATE & CONFIGURATION
// ============================================================================

let modbusClient = null;
let connected = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let cyclicReadInterval = null;
let lastSuccessfulRead = Date.now();

const deviceState = {
  y0: false,          // Coil 0 - Control device (Start/Stop)
  x0: false,          // Discrete Input 0 - Feedback from device (Running/Stopped)
  timestamp: new Date().toISOString(),
  connectionAttempts: 0,
  lastConnected: null,
  lastError: null
};

// Mitsubishi FX5U - mapowanie adresów Modbus TCP
const DEVICE_ADDRESSES = {
  // Wyjścia Y (Outputs)
  Y: {
    base: 0x0500,  // 1280 decimal - adres bazowy wyjść
    count: 128     // Y0-Y177 (octal)
  },
  // Wejścia X (Inputs)
  X: {
    base: 0x0400,  // 1024 decimal - adres bazowy wejść
    count: 128     // X0-X177 (octal)
  },
  // Rejestry danych D
  D: {
    base: 0x1000,  // 4096 decimal - adres bazowy rejestrów
    count: 8000    // D0-D7999
  },
  // Bity pomocnicze M
  M: {
    base: 0x0800,  // 2048 decimal - adres bazowy bitów M
    count: 8000    // M0-M7999
  }
};

const config = {
  host: process.env.PLC_HOST || '192.168.1.100',
  port: parseInt(process.env.PLC_PORT) || 502,
  unitId: parseInt(process.env.PLC_UNIT_ID) || 1,
  plcType: 'FX5U',
  timeout: 3000,
  
  // Mapowanie używając DEVICE_ADDRESSES
  coilY0: DEVICE_ADDRESSES.Y.base + 0,      // Y0 = 1280 (0x0500)
  coilY1: DEVICE_ADDRESSES.Y.base + 1,      // Y1 = 1281 (0x0501) - StatusLED
  inputX0: DEVICE_ADDRESSES.X.base + 0,     // X0 = 1024 (0x0400)
  memoryM0: DEVICE_ADDRESSES.M.base + 0,    // M0 = 2048 (0x0800) - DeviceRunning
  memoryM1: DEVICE_ADDRESSES.M.base + 1,    // M1 = 2049 - StartConfirmed
  memoryM2: DEVICE_ADDRESSES.M.base + 2,    // M2 = 2050 - WaitingForFeedback
  memoryM10: DEVICE_ADDRESSES.M.base + 10,  // M10 = 2058 (0x080A) - StartRequest
  memoryM11: DEVICE_ADDRESSES.M.base + 11,  // M11 = 2059 (0x080B) - StopRequest
  memoryM100: DEVICE_ADDRESSES.M.base + 100, // M100 = 2148 (0x0864) - FeedbackAlarm
  
  reconnectDelay: 5000,        // Initial reconnect delay (5s)
  maxReconnectDelay: 60000,    // Max reconnect delay (60s)
  reconnectBackoff: 1.5,       // Exponential backoff multiplier
  maxReconnectAttempts: 0,     // 0 = infinite
  connectionTimeout: 10000,    // Connection timeout (10s)
  watchdogInterval: 30000      // Check connection health every 30s
};

// ============================================================================
// PLC CONNECTION WITH AUTO-RECONNECT
// ============================================================================

const initializePLC = async () => {
  // Clear any existing reconnect timer
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    console.log(`🔌 Connecting to PLC at ${config.host}:${config.port} (attempt ${reconnectAttempts + 1})`);
    
    // Close existing connection if any
    if (modbusClient && modbusClient.isOpen) {
      try {
        await modbusClient.close();
      } catch (e) {
        console.log('⚠️  Error closing old connection:', e.message);
      }
    }
    
    modbusClient = new ModbusRTU();
    
    // Set connection timeout
    const connectTimeout = setTimeout(() => {
      if (!connected) {
        console.error('❌ Connection timeout');
        scheduleReconnect();
      }
    }, config.connectionTimeout);
    
    await modbusClient.connectTCP(config.host, { port: config.port });
    clearTimeout(connectTimeout);
    
    modbusClient.setID(config.unitId);
    modbusClient.setTimeout(config.timeout);

    // Setup error handlers (only if _client exists)
    if (modbusClient._client) {
      modbusClient._client.on('error', (err) => {
        console.error('❌ Modbus client error:', err.message);
        deviceState.lastError = err.message;
        handleConnectionLoss();
      });

      modbusClient._client.on('close', () => {
        console.log('🔌 Modbus connection closed');
        if (connected) {
          handleConnectionLoss();
        }
      });
    }

    connected = true;
    reconnectAttempts = 0;
    deviceState.lastConnected = new Date().toISOString();
    deviceState.connectionAttempts = reconnectAttempts;
    deviceState.lastError = null;
    lastSuccessfulRead = Date.now();
    
    console.log('✅ PLC Connected successfully (Modbus TCP)');
    
    // Broadcast connection status to all clients
    broadcastConnectionStatus();
    
    startCyclicRead();
    startWatchdog();

  } catch (error) {
    console.error('❌ PLC Connection failed:', error.message);
    deviceState.lastError = error.message;
    connected = false;
    
    scheduleReconnect();
  }
};

const handleConnectionLoss = () => {
  if (!connected) return;
  
  connected = false;
  console.log('⚠️  Connection lost - attempting reconnect...');
  
  // Broadcast disconnection to all clients
  broadcastConnectionStatus();
  
  // Stop cyclic read
  if (cyclicReadInterval) {
    clearInterval(cyclicReadInterval);
    cyclicReadInterval = null;
  }
  
  scheduleReconnect();
};

const scheduleReconnect = () => {
  if (reconnectTimer) return; // Already scheduled
  
  reconnectAttempts++;
  deviceState.connectionAttempts = reconnectAttempts;
  
  // Calculate delay with exponential backoff
  let delay = Math.min(
    config.reconnectDelay * Math.pow(config.reconnectBackoff, reconnectAttempts - 1),
    config.maxReconnectDelay
  );
  
  // Check max attempts (0 = infinite)
  if (config.maxReconnectAttempts > 0 && reconnectAttempts >= config.maxReconnectAttempts) {
    console.error(`❌ Max reconnect attempts (${config.maxReconnectAttempts}) reached. Giving up.`);
    return;
  }
  
  console.log(`⏳ Reconnecting in ${(delay / 1000).toFixed(1)}s... (attempt ${reconnectAttempts})`);
  
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    initializePLC();
  }, delay);
};

const disconnectPLC = async () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  
  if (cyclicReadInterval) {
    clearInterval(cyclicReadInterval);
    cyclicReadInterval = null;
  }
  
  if (modbusClient && modbusClient.isOpen) {
    try {
      await modbusClient.close();
      console.log('🔌 PLC Disconnected');
    } catch (e) {
      console.error('Error disconnecting:', e.message);
    }
  }
  
  connected = false;
};

// ============================================================================
// WRITE OPERATIONS ZAPIS OPERACJI DO PLC
// ============================================================================

const setY0 = async (state) => {
  const value = state ? true : false;
  
  try {
    if (!connected || !modbusClient || !modbusClient.isOpen) {
      throw new Error('PLC not connected');
    }
    
    // Zapis do Y0 używając prawidłowego adresu Modbus
    await modbusClient.writeCoil(config.coilY0, value);
    deviceState.y0 = state;
    console.log(`✅ Y0 (Modbus: ${config.coilY0}/0x${config.coilY0.toString(16)}) set to ${state ? 'HIGH (START)' : 'LOW (STOP)'}`);
    return { success: true, y0: state };
  } catch (error) {
    console.error('❌ Error writing to Y0:', error.message);
    deviceState.lastError = `Write Y0: ${error.message}`;
    
    // Trigger reconnect on persistent errors
    if (error.message.includes('Port Not Open') || error.message.includes('Timed out')) {
      handleConnectionLoss();
    }
    
    throw error;
  }
};

// Funkcja pomocnicza: Odczyt Y1 (StatusLED)
const readY1 = async () => {
  try {
    if (connected && modbusClient && modbusClient.isOpen) {
      const result = await modbusClient.readCoils(config.coilY1, 1);
      return result.data[0];
    }
    return false;
  } catch (error) {
    console.error('❌ Error reading Y1:', error.message);
    return false;
  }
};

// Funkcja pomocnicza: Odczyt M100 (FeedbackAlarm)
const readM100 = async () => {
  try {
    if (connected && modbusClient && modbusClient.isOpen) {
      const result = await modbusClient.readCoils(config.memoryM100, 1);
      return result.data[0];
    }
    return false;
  } catch (error) {
    console.error('❌ Error reading M100:', error.message);
    return false;
  }
};

// ============================================================================
// READ OPERATIONS WITH ERROR HANDLING
// ============================================================================

const readX0 = async () => {
  try {
    if (connected && modbusClient && modbusClient.isOpen) {
      // Odczyt X0 używając prawidłowego adresu Modbus (1024)
      const result = await modbusClient.readDiscreteInputs(config.inputX0, 1);
      deviceState.x0 = result.data[0];
      lastSuccessfulRead = Date.now();
      console.log(`📥 X0 (Modbus: ${config.inputX0}/0x${config.inputX0.toString(16)}) = ${deviceState.x0 ? 'HIGH' : 'LOW'}`);
      return deviceState.x0;
    } else {
      return deviceState.x0;
    }
  } catch (error) {
    console.error('❌ Error reading X0:', error.message);
    deviceState.lastError = `Read X0: ${error.message}`;
    
    // Trigger reconnect on persistent errors
    if (error.message.includes('Port Not Open') || error.message.includes('Timed out')) {
      handleConnectionLoss();
    }
    
    return deviceState.x0;
  }
};

const readAllStates = async () => {
  try {
    await readX0();
    deviceState.timestamp = new Date().toISOString();
    return deviceState;
  } catch (error) {
    console.error('❌ Error reading PLC states:', error.message);
    deviceState.lastError = error.message;
    return deviceState;
  }
};

const getState = () => deviceState;

// ============================================================================
// CYCLIC OPERATIONS & WATCHDOG
// ============================================================================

const startCyclicRead = () => {
  // Clear existing interval if any
  if (cyclicReadInterval) {
    clearInterval(cyclicReadInterval);
  }
  
  cyclicReadInterval = setInterval(async () => {
    if (connected) {
      await readAllStates();
      broadcastState();
    }
  }, 500);
};

const startWatchdog = () => {
  setInterval(() => {
    if (connected) {
      const timeSinceLastRead = Date.now() - lastSuccessfulRead;
      
      if (timeSinceLastRead > config.watchdogInterval) {
        console.log(`⚠️  Watchdog: No successful read for ${(timeSinceLastRead / 1000).toFixed(0)}s - triggering reconnect`);
        handleConnectionLoss();
      }
    }
  }, config.watchdogInterval);
};

const broadcastState = () => {
  broadcast({
    type: 'plc-update',
    data: deviceState,
    connected: connected
  });
};

const broadcastConnectionStatus = () => {
  broadcast({
    type: 'connection-status',
    connected: connected,
    data: deviceState
  });
};

// Initialize PLC connection
initializePLC();

// ============================================================================
// WEBSOCKET HANDLING WITH HEARTBEAT
// ============================================================================

wss.on('connection', (ws) => {
  console.log('🔌 Client connected');
  
  ws.isAlive = true;
  
  // Send initial state with current connection status
  ws.send(JSON.stringify({ 
    type: 'init', 
    data: getState(),
    connected: connected,
    plcConnected: connected
  }));
  
  // Setup ping/pong heartbeat
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  
  ws.on('message', async (message) => {
    try {
      const msg = JSON.parse(message);
      
      if (msg.type === 'ping') {
        // Respond to client ping
        ws.send(JSON.stringify({ type: 'pong' }));
      } else if (msg.type === 'control') {
        // Handle device control commands
        if (msg.action === 'start') {
          await setY0(true);
        } else if (msg.action === 'stop') {
          await setY0(false);
        }
        
        // Send updated state
        ws.send(JSON.stringify({ 
          type: 'plc-update', 
          data: getState(),
          connected: connected
        }));
      }
    } catch (e) {
      console.error('Error parsing message:', e);
    }
  });

  ws.on('close', () => {
    console.log('🔌 Client disconnected');
  });
  
  ws.on('error', (error) => {
    console.error('WebSocket error:', error.message);
  });
});

// WebSocket heartbeat - check every 30s
const wsHeartbeat = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      console.log('⚠️  Terminating dead WebSocket connection');
      return ws.terminate();
    }
    
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on('close', () => {
  clearInterval(wsHeartbeat);
});

function broadcast(data) {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
}

// ============================================================================
// REST API ENDPOINTS
// ============================================================================

// Get current PLC state
app.get('/api/plc/state', async (req, res) => {
  try {
    const state = await readAllStates();
    res.json({
      success: true,
      connected: connected,
      data: state
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Start device (Set Y0 HIGH)
app.post('/api/plc/start', async (req, res) => {
  try {
    const result = await setY0(true);
    res.json({
      success: true,
      action: 'start',
      data: getState()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Stop device (Set Y0 LOW)
app.post('/api/plc/stop', async (req, res) => {
  try {
    const result = await setY0(false);
    res.json({
      success: true,
      action: 'stop',
      data: getState()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get connection info
app.get('/api/plc/info', (req, res) => {
  res.json({
    connected: connected,
    config: {
      host: config.host,
      port: config.port,
      plcType: config.plcType
    },
    // Dodanie mapowania adresów do info
    addressMapping: {
      Y0: { modbus: config.coilY0, hex: `0x${config.coilY0.toString(16)}` },
      Y1: { modbus: config.coilY1, hex: `0x${config.coilY1.toString(16)}` },
      X0: { modbus: config.inputX0, hex: `0x${config.inputX0.toString(16)}` },
      M0: { modbus: config.memoryM0, hex: `0x${config.memoryM0.toString(16)}` },
      M10: { modbus: config.memoryM10, hex: `0x${config.memoryM10.toString(16)}` },
      M11: { modbus: config.memoryM11, hex: `0x${config.memoryM11.toString(16)}` },
      M100: { modbus: config.memoryM100, hex: `0x${config.memoryM100.toString(16)}` }
    }
  });
});

// NOWY ENDPOINT: Diagnostyka adresów Modbus
app.get('/api/plc/addresses', (req, res) => {
  res.json({
    deviceAddresses: DEVICE_ADDRESSES,
    currentMapping: {
      Y0: { plc: 'Y0', modbus: config.coilY0, hex: `0x${config.coilY0.toString(16)}`, type: 'Coil (Output)' },
      Y1: { plc: 'Y1', modbus: config.coilY1, hex: `0x${config.coilY1.toString(16)}`, type: 'Coil (StatusLED)' },
      X0: { plc: 'X0', modbus: config.inputX0, hex: `0x${config.inputX0.toString(16)}`, type: 'Discrete Input' },
      M0: { plc: 'M0', modbus: config.memoryM0, hex: `0x${config.memoryM0.toString(16)}`, type: 'Memory Bit (DeviceRunning)' },
      M1: { plc: 'M1', modbus: config.memoryM1, hex: `0x${config.memoryM1.toString(16)}`, type: 'Memory Bit (StartConfirmed)' },
      M2: { plc: 'M2', modbus: config.memoryM2, hex: `0x${config.memoryM2.toString(16)}`, type: 'Memory Bit (WaitingForFeedback)' },
      M10: { plc: 'M10', modbus: config.memoryM10, hex: `0x${config.memoryM10.toString(16)}`, type: 'Memory Bit (StartRequest)' },
      M11: { plc: 'M11', modbus: config.memoryM11, hex: `0x${config.memoryM11.toString(16)}`, type: 'Memory Bit (StopRequest)' },
      M100: { plc: 'M100', modbus: config.memoryM100, hex: `0x${config.memoryM100.toString(16)}`, type: 'Memory Bit (FeedbackAlarm)' }
    },
    usage: {
      readX0: `modbusClient.readDiscreteInputs(${config.inputX0}, 1)`,
      writeY0: `modbusClient.writeCoil(${config.coilY0}, true/false)`,
      readY1: `modbusClient.readCoils(${config.coilY1}, 1)`,
      readM100: `modbusClient.readCoils(${config.memoryM100}, 1)`
    }
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  const timeSinceLastRead = Date.now() - lastSuccessfulRead;
  const isHealthy = connected && timeSinceLastRead < config.watchdogInterval;
  
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'healthy' : 'unhealthy',
    plc: {
      connected: connected,
      host: config.host,
      port: config.port,
      lastSuccessfulRead: new Date(lastSuccessfulRead).toISOString(),
      timeSinceLastRead: `${(timeSinceLastRead / 1000).toFixed(1)}s`,
      reconnectAttempts: reconnectAttempts,
      lastError: deviceState.lastError
    },
    websocket: {
      clients: wss.clients.size,
      active: Array.from(wss.clients).filter(ws => ws.readyState === 1).length
    },
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// Manual reconnect trigger
app.post('/api/plc/reconnect', async (req, res) => {
  try {
    console.log('🔄 Manual reconnect triggered');
    reconnectAttempts = 0;
    await disconnectPLC();
    await initializePLC();
    
    res.json({
      success: true,
      message: 'Reconnect initiated',
      connected: connected
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Serve React app (only for production build)
// In development, React runs on webpack-dev-server
if (process.env.NODE_ENV === 'production') {
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'client/build/index.html'));
  });
} else {
  // Development: return 404 for unknown routes (React dev server handles frontend)
  app.get('*', (req, res) => {
    res.status(404).json({ 
      error: 'Not found', 
      message: 'This is the backend API. Frontend runs on webpack-dev-server.'
    });
  });
}

// ============================================================================
// SERVER STARTUP
// ============================================================================

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║  🏭 PLC Dashboard - Mitsubishi FX5U-32 Controller        ║
╠═══════════════════════════════════════════════════════════╣
║  Server: http://localhost:${PORT}                           ║
║  WebSocket: ws://localhost:${PORT}                          ║
║                                                           ║
║  PLC Configuration:                                       ║
║  • Type: ${config.plcType}                                     ║
║  • Host: ${config.host}                        ║
║  • Port: ${config.port} (Modbus TCP)                                  ║
║  • Unit ID: ${config.unitId}                                       ║
║  • Status: ${connected ? 'CONNECTED ✅' : 'OFFLINE ⚠️ '}                               ║
║                                                           ║
║  API Endpoints:                                           ║
║  • GET  /api/plc/state       - Get current PLC state     ║
║  • POST /api/plc/start       - Start device (Y0 HIGH)    ║
║  • POST /api/plc/stop        - Stop device (Y0 LOW)      ║
║  • GET  /api/plc/info        - Connection info           ║
║                                                           ║
║  Modbus I/O Mapping:                                      ║
║  • Coil 0 (Y0) - Device Control (Output)                 ║
║  • Discrete Input 0 (X0) - Device Status (Input)         ║
║                                                           ║
║  🚀 Dashboard ready!                                      ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n⏹️  Shutting down...');
  await disconnectPLC();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n⏹️  Shutting down...');
  await disconnectPLC();
  process.exit(0);
});

// Graceful shutdown handlers already defined above
