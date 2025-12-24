#!/bin/bash
# Quick test script for auto-reconnect functionality

echo "🧪 Testing Auto-Reconnect & Recovery System"
echo "==========================================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if server is running
echo "1. Checking if server is running..."
if curl -s http://localhost:3000/api/health > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Server is running${NC}"
else
    echo -e "${RED}❌ Server is NOT running${NC}"
    echo "   Start server with: node server.js"
    exit 1
fi

echo ""
echo "2. Getting health status..."
HEALTH=$(curl -s http://localhost:3000/api/health)
STATUS=$(echo $HEALTH | jq -r '.status')
PLC_CONNECTED=$(echo $HEALTH | jq -r '.plc.connected')
RECONNECT_ATTEMPTS=$(echo $HEALTH | jq -r '.plc.reconnectAttempts')

echo "   Status: $STATUS"
echo "   PLC Connected: $PLC_CONNECTED"
echo "   Reconnect Attempts: $RECONNECT_ATTEMPTS"

echo ""
echo "3. Testing API endpoints..."

# Test state endpoint
echo -n "   GET /api/plc/state ... "
if curl -s http://localhost:3000/api/plc/state | jq -e '.success' > /dev/null 2>&1; then
    echo -e "${GREEN}✅${NC}"
else
    echo -e "${RED}❌${NC}"
fi

# Test info endpoint
echo -n "   GET /api/plc/info ... "
if curl -s http://localhost:3000/api/plc/info | jq -e '.connected' > /dev/null 2>&1; then
    echo -e "${GREEN}✅${NC}"
else
    echo -e "${RED}❌${NC}"
fi

# Test health endpoint
echo -n "   GET /api/health ... "
if curl -s http://localhost:3000/api/health | jq -e '.status' > /dev/null 2>&1; then
    echo -e "${GREEN}✅${NC}"
else
    echo -e "${RED}❌${NC}"
fi

echo ""
echo "4. WebSocket status..."
WS_CLIENTS=$(echo $HEALTH | jq -r '.websocket.clients')
WS_ACTIVE=$(echo $HEALTH | jq -r '.websocket.active')
echo "   Connected clients: $WS_CLIENTS"
echo "   Active clients: $WS_ACTIVE"

echo ""
echo "5. Connection details..."
echo "$HEALTH" | jq '{
  plc: .plc,
  websocket: .websocket,
  uptime: .uptime
}'

echo ""
if [ "$PLC_CONNECTED" = "true" ]; then
    echo -e "${GREEN}✅ All systems operational!${NC}"
    echo ""
    echo "Test manual reconnect? (y/n)"
    read -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "🔄 Testing manual reconnect..."
        curl -s -X POST http://localhost:3000/api/plc/reconnect | jq '.'
        
        echo ""
        echo "⏳ Waiting 3 seconds..."
        sleep 3
        
        echo "📊 New health status:"
        curl -s http://localhost:3000/api/health | jq '{status: .status, plc: .plc.connected}'
    fi
else
    echo -e "${YELLOW}⚠️  PLC is not connected${NC}"
    echo ""
    echo "Possible reasons:"
    echo "  • PLC is offline or unreachable"
    echo "  • Wrong IP address in .env (current: $(echo $HEALTH | jq -r '.plc.host'))"
    echo "  • Network connectivity issues"
    echo "  • Modbus TCP not enabled on PLC"
    echo ""
    echo "The system will keep trying to reconnect automatically."
    echo "Current attempt: $RECONNECT_ATTEMPTS"
fi

echo ""
echo "📝 Full health report saved to: health-report.json"
echo "$HEALTH" | jq '.' > health-report.json

echo ""
echo "💡 Tip: Monitor in real-time with:"
echo "   watch -n 2 'curl -s http://localhost:3000/api/health | jq \".plc.connected\"'"
