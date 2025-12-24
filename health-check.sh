#!/bin/bash
# Recovery script for PLC Dashboard
# Use this script to check health and force reconnect if needed

echo "🏥 PLC Dashboard Health Check"
echo "=============================="

# Check if server is running
if ! curl -s http://localhost:3001/api/health > /dev/null 2>&1; then
    echo "❌ Server is not responding on port 3001"
    echo "   Run: node server.js"
    exit 1
fi

# Get health status (parse JSON without jq)
HEALTH=$(curl -s http://localhost:3001/api/health)
STATUS=$(echo "$HEALTH" | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
CONNECTED=$(echo "$HEALTH" | grep -o '"connected":[^,}]*' | head -1 | cut -d':' -f2)

echo ""
echo "Status: $STATUS"
echo "PLC Connected: $CONNECTED"
echo ""

if [ "$STATUS" = "unhealthy" ]; then
    echo ""
    echo "⚠️  System is unhealthy!"
    read -p "Do you want to trigger manual reconnect? (y/n) " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "🔄 Triggering reconnect..."
        RESULT=$(curl -s -X POST http://localhost:3001/api/plc/reconnect)
        echo "$RESULT"
        
        echo ""
        echo "⏳ Waiting 5 seconds..."
        sleep 5
        
        echo "🔍 Checking health again..."
        curl -s http://localhost:3001/api/health
    fi
else
    echo "✅ System is healthy!"
    echo ""
    echo "Full health info:"
    echo "$HEALTH" | python3 -m json.tool 2>/dev/null || echo "$HEALTH"
fi
