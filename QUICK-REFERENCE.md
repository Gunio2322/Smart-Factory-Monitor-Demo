# 🚀 Quick Reference Card - Auto-Reconnect

## 📊 Status Checks

```bash
# Quick status
curl -s localhost:3000/api/health | jq '.status'

# Is PLC connected?
curl -s localhost:3000/api/health | jq '.plc.connected'

# Full health report
curl -s localhost:3000/api/health | jq '.'

# Monitor live (updates every 2s)
watch -n 2 'curl -s localhost:3000/api/health | jq ".plc"'
```

## 🔄 Manual Actions

```bash
# Force reconnect
curl -X POST localhost:3000/api/plc/reconnect

# Get PLC state
curl -s localhost:3000/api/plc/state | jq '.'

# Start device
curl -X POST localhost:3000/api/plc/start

# Stop device  
curl -X POST localhost:3000/api/plc/stop
```

## 🧪 Test Scripts

```bash
# Full test suite
./test-reconnect.sh

# Interactive health check
./health-check.sh

# Cron monitoring (setup once)
crontab -e
# Add: */5 * * * * /path/to/monitor-cron.sh
```

## 📝 Configuration (.env)

```bash
# Required
PLC_HOST=192.168.3.250
PLC_PORT=502
PLC_UNIT_ID=1

# Optional (defaults in server.js)
RECONNECT_DELAY=5000
MAX_RECONNECT_DELAY=60000
RECONNECT_BACKOFF=1.5
WATCHDOG_INTERVAL=30000
```

## 🔍 Troubleshooting

### PLC not connecting?

```bash
# 1. Check network
ping 192.168.3.250

# 2. Check port 502
nc -zv 192.168.3.250 502

# 3. Check server logs
tail -f /path/to/server.log

# 4. Force reconnect
curl -X POST localhost:3000/api/plc/reconnect
```

### Server not responding?

```bash
# Check if running
ps aux | grep 'node server.js'

# Check port 3000
lsof -i :3000

# Restart
pkill -f 'node server.js'
node server.js &
```

### High reconnect attempts?

```bash
# Check current attempts
curl -s localhost:3000/api/health | jq '.plc.reconnectAttempts'

# If > 10, something is wrong
# Check PLC, network, or Modbus config

# Reset with manual reconnect
curl -X POST localhost:3000/api/plc/reconnect
```

## 📊 Log Patterns

```
✅ PLC Connected           - Success
❌ PLC Connection failed   - Initial failure
⚠️  Connection lost        - Runtime disconnect
⏳ Reconnecting in X.Xs    - Auto-reconnect scheduled
🔌 Connecting to PLC       - Connection attempt
⚠️  Watchdog: No read      - Watchdog triggered
```

## 🎯 Quick Diagnostics

```bash
# One-liner health check
curl -s localhost:3000/api/health | jq '{status, connected: .plc.connected, attempts: .plc.reconnectAttempts, clients: .websocket.clients}'

# Output example:
{
  "status": "healthy",
  "connected": true,
  "attempts": 0,
  "clients": 2
}
```

## 🔗 Useful Links

- Full docs: [RECOVERY-GUIDE.md](RECOVERY-GUIDE.md)
- Main README: [README.md](README.md)
- PLC Program: [plc/DeviceControl.st](plc/DeviceControl.st)

## 💡 Pro Tips

1. **Monitor uptime**: Check `.uptime` field in `/api/health`
2. **WebSocket clients**: Normal = 1-3, High (>10) may indicate issues
3. **Time since read**: Should be < 5s when connected
4. **Reconnect attempts**: 0 = stable, >5 = investigate
5. **Use watchdog**: Catches silent failures automatically

## 🚨 Emergency Commands

```bash
# Kill all Node processes (use with caution!)
pkill -9 node

# Find and kill specific server
ps aux | grep 'node server.js' | grep -v grep | awk '{print $2}' | xargs kill

# Quick restart
cd /path/to/Smart-Factory-Monitor-Demo && node server.js &

# Check if working
sleep 3 && curl -s localhost:3000/api/health | jq '.status'
```
