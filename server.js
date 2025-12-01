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
app.use(express.static('client/dist'));

// ============================================================================
// PLC STATE & CONFIGURATION
// ============================================================================

let modbusClient = null;
let connected = false;

const deviceState = {
  y0: false,          // Coil 0 - Control device (Start/Stop)
  x0: false,          // Discrete Input 0 - Feedback from device (Running/Stopped)
  timestamp: new Date().toISOString()
};

const config = {
  host: process.env.PLC_HOST || '192.168.1.100',
  port: parseInt(process.env.PLC_PORT) || 502,
  unitId: parseInt(process.env.PLC_UNIT_ID) || 1,
  plcType: 'FX5U',
  timeout: 3000,
  coilY0: 0,          // Y0 mapped to Coil 0
  inputX0: 0          // X0 mapped to Discrete Input 0
};

// ============================================================================
// PLC CONNECTION
// ============================================================================

const initializePLC = async () => {
  try {
    modbusClient = new ModbusRTU();
    
    console.log(`🔌 Connecting to PLC at ${config.host}:${config.port}`);
    
    await modbusClient.connectTCP(config.host, { port: config.port });
    modbusClient.setID(config.unitId);
    modbusClient.setTimeout(config.timeout);

    connected = true;
    console.log('✅ PLC Connected successfully (Modbus TCP)');

    startCyclicRead();

  } catch (error) {
    console.error('❌ PLC Connection failed:', error.message);
    console.log('⚠️  Running in OFFLINE mode - simulating PLC');
    connected = false;
    
    startSimulationMode();
  }
};

const disconnectPLC = async () => {
  if (connected && modbusClient) {
    await modbusClient.close();
    console.log('🔌 PLC Disconnected');
  }
};

// ============================================================================
// WRITE OPERATIONS
// ============================================================================

const setY0 = async (state) => {
  const value = state ? true : false;
  
  try {
    if (connected && modbusClient) {
      await modbusClient.writeCoil(config.coilY0, value);
      deviceState.y0 = state;
      console.log(`✅ Y0 (Coil ${config.coilY0}) set to ${state ? 'HIGH (START)' : 'LOW (STOP)'}`);
      return { success: true, y0: state };
    } else {
      // Simulation mode
      deviceState.y0 = state;
      console.log(`⚠️  [SIMULATION] Y0 set to ${state ? 'HIGH' : 'LOW'}`);
      
      // Simulate X0 feedback with delay
      setTimeout(() => {
        deviceState.x0 = state;
        broadcastState();
      }, 500);
      
      return { success: true, y0: state, simulated: true };
    }
  } catch (error) {
    console.error('❌ Error writing to Y0:', error.message);
    throw error;
  }
};

// ============================================================================
// READ OPERATIONS
// ============================================================================

const readX0 = async () => {
  try {
    if (connected && modbusClient) {
      const result = await modbusClient.readDiscreteInputs(config.inputX0, 1);
      deviceState.x0 = result.data[0];
      return deviceState.x0;
    } else {
      return deviceState.x0;
    }
  } catch (error) {
    console.error('❌ Error reading X0:', error.message);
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
    return deviceState;
  }
};

const getState = () => deviceState;

// ============================================================================
// CYCLIC OPERATIONS
// ============================================================================

const startCyclicRead = () => {
  setInterval(async () => {
    await readAllStates();
    broadcastState();
  }, 500);
};

const startSimulationMode = () => {
  console.log('🎮 Simulation mode active');
  setInterval(() => {
    deviceState.timestamp = new Date().toISOString();
    broadcastState();
  }, 500);
};

const broadcastState = () => {
  broadcast({
    type: 'plc-update',
    data: deviceState
  });
};

// Initialize PLC connection
initializePLC();

// ============================================================================
// WEBSOCKET HANDLING
// ============================================================================

wss.on('connection', (ws) => {
  console.log('🔌 Client connected');
  
  // Send initial state
  ws.send(JSON.stringify({ 
    type: 'init', 
    data: getState(),
    connected: connected
  }));
  
  ws.on('message', async (message) => {
    try {
      const msg = JSON.parse(message);
      
      if (msg.type === 'control') {
        // Handle device control commands
        if (msg.action === 'start') {
          await setY0(true);
        } else if (msg.action === 'stop') {
          await setY0(false);
        }
        
        // Send updated state
        ws.send(JSON.stringify({ 
          type: 'plc-update', 
          data: getState() 
        }));
      }
    } catch (e) {
      console.error('Error parsing message:', e);
    }
  });

  ws.on('close', () => {
    console.log('🔌 Client disconnected');
  });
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
    }
  });
});

// Serve React app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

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
