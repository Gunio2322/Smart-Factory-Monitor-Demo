import net from 'net';

/**
 * Mitsubishi MC Protocol Implementation for FX5U
 * Supports binary 3E frame format
 */
export class MCProtocol {
  constructor(options = {}) {
    this.host = options.host || '192.168.1.100';
    this.port = options.port || 5007;
    this.timeout = options.timeout || 3000;
    this.socket = null;
    this.connected = false;
    this.networkNo = 0x00;
    this.pcNo = 0xFF;
    this.unitIONo = 0x03FF;
    this.unitStationNo = 0x00;
  }

  /**
   * Connect to PLC
   */
  async connect() {
    return new Promise((resolve, reject) => {
      this.socket = new net.Socket();
      
      const timeout = setTimeout(() => {
        this.socket.destroy();
        reject(new Error('Connection timeout'));
      }, this.timeout);

      this.socket.connect(this.port, this.host, () => {
        clearTimeout(timeout);
        this.connected = true;
        console.log(`✅ Connected to PLC at ${this.host}:${this.port}`);
        resolve();
      });

      this.socket.on('error', (err) => {
        clearTimeout(timeout);
        this.connected = false;
        reject(err);
      });

      this.socket.on('close', () => {
        this.connected = false;
        console.log('🔌 PLC connection closed');
      });
    });
  }

  /**
   * Disconnect from PLC
   */
  disconnect() {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
      this.connected = false;
    }
  }

  /**
   * Read bit device (X, Y, M, etc.)
   * @param {string} device - Device name (e.g., 'X0', 'Y0', 'M100')
   * @param {number} points - Number of points to read
   * @returns {Promise<Array<number>>} Array of values (0 or 1)
   */
  async readBitDevice(device, points = 1) {
    const { deviceCode, deviceNumber } = this.parseDevice(device);
    
    // Build MC Protocol request (3E Binary)
    const subheader = Buffer.from([0x50, 0x00]); // Subheader
    const networkNo = Buffer.from([this.networkNo]);
    const pcNo = Buffer.from([this.pcNo]);
    const unitIONo = Buffer.from([this.unitIONo & 0xFF, (this.unitIONo >> 8) & 0xFF]);
    const unitStationNo = Buffer.from([this.unitStationNo]);
    
    // Command: Bit Read (0x0401)
    const command = Buffer.from([0x01, 0x04]);
    const subCommand = Buffer.from([0x01, 0x00]); // Bit units
    
    // Device data
    const deviceNumberBuf = Buffer.alloc(3);
    deviceNumberBuf.writeUIntLE(deviceNumber, 0, 3);
    const deviceCodeBuf = Buffer.from([deviceCode]);
    const pointsBuf = Buffer.from([points & 0xFF, (points >> 8) & 0xFF]);
    
    // Data length (from command to end)
    const dataLength = 12; // command(2) + subCommand(2) + deviceNumber(3) + deviceCode(1) + points(2)
    const dataLengthBuf = Buffer.from([dataLength & 0xFF, (dataLength >> 8) & 0xFF]);
    
    const request = Buffer.concat([
      subheader,
      networkNo,
      pcNo,
      unitIONo,
      unitStationNo,
      dataLengthBuf,
      Buffer.from([0x00, 0x00]), // CPU monitoring timer (0 = no wait)
      command,
      subCommand,
      deviceNumberBuf,
      deviceCodeBuf,
      pointsBuf
    ]);

    return this.sendRequest(request, points);
  }

  /**
   * Write bit device
   * @param {string} device - Device name (e.g., 'Y0', 'M100')
   * @param {Array<number>|number} values - Values to write (0 or 1)
   * @returns {Promise<boolean>}
   */
  async writeBitDevice(device, values) {
    const valuesArray = Array.isArray(values) ? values : [values];
    const { deviceCode, deviceNumber } = this.parseDevice(device);
    
    const subheader = Buffer.from([0x50, 0x00]);
    const networkNo = Buffer.from([this.networkNo]);
    const pcNo = Buffer.from([this.pcNo]);
    const unitIONo = Buffer.from([this.unitIONo & 0xFF, (this.unitIONo >> 8) & 0xFF]);
    const unitStationNo = Buffer.from([this.unitStationNo]);
    
    // Command: Bit Write (0x1401)
    const command = Buffer.from([0x01, 0x14]);
    const subCommand = Buffer.from([0x01, 0x00]); // Bit units
    
    const deviceNumberBuf = Buffer.alloc(3);
    deviceNumberBuf.writeUIntLE(deviceNumber, 0, 3);
    const deviceCodeBuf = Buffer.from([deviceCode]);
    const pointsBuf = Buffer.from([valuesArray.length & 0xFF, (valuesArray.length >> 8) & 0xFF]);
    
    // Convert values to bits
    const bitValues = Buffer.from(valuesArray.map(v => v ? 0x10 : 0x00));
    
    const dataLength = 12 + bitValues.length;
    const dataLengthBuf = Buffer.from([dataLength & 0xFF, (dataLength >> 8) & 0xFF]);
    
    const request = Buffer.concat([
      subheader,
      networkNo,
      pcNo,
      unitIONo,
      unitStationNo,
      dataLengthBuf,
      Buffer.from([0x00, 0x00]),
      command,
      subCommand,
      deviceNumberBuf,
      deviceCodeBuf,
      pointsBuf,
      bitValues
    ]);

    await this.sendRequest(request, 0);
    return true;
  }

  /**
   * Send request and receive response
   */
  async sendRequest(request, expectedDataLength) {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.socket) {
        reject(new Error('Not connected to PLC'));
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error('Request timeout'));
      }, this.timeout);

      this.socket.once('data', (data) => {
        clearTimeout(timeout);
        
        // Parse response
        const endCode = data.readUInt16LE(9);
        
        if (endCode !== 0) {
          reject(new Error(`PLC Error: ${endCode.toString(16)}`));
          return;
        }

        if (expectedDataLength === 0) {
          resolve(true);
          return;
        }

        // Extract bit data
        const bitData = [];
        for (let i = 0; i < expectedDataLength; i++) {
          const byteIndex = 11 + i;
          bitData.push(data[byteIndex] === 0x10 ? 1 : 0);
        }
        
        resolve(bitData);
      });

      this.socket.write(request);
    });
  }

  /**
   * Parse device string (e.g., 'X0', 'Y10', 'M100')
   */
  parseDevice(device) {
    const match = device.match(/^([A-Z]+)(\d+)$/);
    if (!match) {
      throw new Error(`Invalid device format: ${device}`);
    }

    const deviceType = match[1];
    const deviceNumber = parseInt(match[2]);

    // Device codes for FX5U
    const deviceCodes = {
      'X': 0x9C,  // Input
      'Y': 0x9D,  // Output
      'M': 0x90,  // Internal relay
      'L': 0x92,  // Latch relay
      'F': 0x93,  // Annunciator
      'B': 0xA0,  // Link relay
      'D': 0xA8,  // Data register
      'W': 0xB4,  // Link register
    };

    const deviceCode = deviceCodes[deviceType];
    if (deviceCode === undefined) {
      throw new Error(`Unsupported device type: ${deviceType}`);
    }

    return { deviceCode, deviceNumber };
  }

  isConnected() {
    return this.connected;
  }
}
