#!/bin/bash
# Cron monitoring script for PLC Dashboard
# Add to crontab: */5 * * * * /path/to/monitor-cron.sh

LOG_FILE="/var/log/plc-monitor.log"
WEBHOOK_URL=""  # Optional: Slack/Discord webhook for alerts

timestamp() {
    date "+%Y-%m-%d %H:%M:%S"
}

log() {
    echo "[$(timestamp)] $1" | tee -a "$LOG_FILE"
}

# Check if server is running
if ! curl -sf http://localhost:3000/api/health > /dev/null 2>&1; then
    log "ERROR: Server not responding"
    
    # Optional: Send webhook alert
    if [ -n "$WEBHOOK_URL" ]; then
        curl -X POST "$WEBHOOK_URL" \
            -H "Content-Type: application/json" \
            -d "{\"text\": \"⚠️ PLC Dashboard server not responding at $(hostname)\"}"
    fi
    
    exit 1
fi

# Get health status
HEALTH=$(curl -sf http://localhost:3000/api/health)
STATUS=$(echo "$HEALTH" | jq -r '.status')
PLC_CONNECTED=$(echo "$HEALTH" | jq -r '.plc.connected')
RECONNECT_ATTEMPTS=$(echo "$HEALTH" | jq -r '.plc.reconnectAttempts')

if [ "$STATUS" = "unhealthy" ]; then
    log "WARNING: System unhealthy - PLC Connected: $PLC_CONNECTED, Attempts: $RECONNECT_ATTEMPTS"
    
    # If reconnect attempts > threshold, trigger manual reconnect
    if [ "$RECONNECT_ATTEMPTS" -gt 10 ]; then
        log "INFO: Triggering manual reconnect (attempts > 10)"
        RESULT=$(curl -sf -X POST http://localhost:3000/api/plc/reconnect)
        log "INFO: Reconnect result: $RESULT"
    fi
elif [ "$PLC_CONNECTED" = "true" ]; then
    log "OK: System healthy - PLC connected"
else
    log "INFO: PLC disconnected but system operating (attempts: $RECONNECT_ATTEMPTS)"
fi

# Cleanup old logs (keep last 7 days)
find "$(dirname "$LOG_FILE")" -name "plc-monitor.log.*" -mtime +7 -delete 2>/dev/null

exit 0
