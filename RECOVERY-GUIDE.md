# 🔄 Auto-Reconnect & Recovery System

## Przegląd

System automatycznego przywracania połączeń dla PLC Dashboard z następującymi mechanizmami:

### 1. **Modbus TCP Auto-Reconnect**
- ✅ Automatyczne wykrywanie utraty połączenia
- ✅ Exponential backoff (opóźnienie zwiększa się przy każdej próbie)
- ✅ Watchdog monitorujący aktywność połączenia
- ✅ Graceful error handling

### 2. **WebSocket Heartbeat**
- ✅ Ping/Pong co 30 sekund
- ✅ Automatyczne usuwanie martwych połączeń
- ✅ Client-side reconnection support

### 3. **Health Check API**
- ✅ Endpoint `/api/health` do monitorowania
- ✅ Endpoint `/api/plc/reconnect` do ręcznego restartu

---

## Konfiguracja (server.js)

Parametry reconnect w `config`:

```javascript
reconnectDelay: 5000,         // Początkowe opóźnienie (5s)
maxReconnectDelay: 60000,     // Max opóźnienie (60s)
reconnectBackoff: 1.5,        // Mnożnik exponential backoff
maxReconnectAttempts: 0,      // 0 = nieskończone próby
connectionTimeout: 10000,     // Timeout połączenia (10s)
watchdogInterval: 30000       // Sprawdzanie co 30s
```

**Strategia reconnect:**
- Próba 1: 5s
- Próba 2: 7.5s (5 × 1.5)
- Próba 3: 11.25s (7.5 × 1.5)
- ...
- Max: 60s

---

## API Endpoints

### 1. Health Check
```bash
GET /api/health
```

**Odpowiedź (healthy):**
```json
{
  "status": "healthy",
  "plc": {
    "connected": true,
    "host": "192.168.3.250",
    "port": 502,
    "lastSuccessfulRead": "2025-12-21T12:00:00.000Z",
    "timeSinceLastRead": "2.5s",
    "reconnectAttempts": 0,
    "lastError": null
  },
  "websocket": {
    "clients": 3,
    "active": 3
  },
  "uptime": 125.456,
  "timestamp": "2025-12-21T12:00:00.000Z"
}
```

**Odpowiedź (unhealthy):**
```json
{
  "status": "unhealthy",
  "plc": {
    "connected": false,
    "reconnectAttempts": 5,
    "lastError": "Connection timeout"
  }
}
```

### 2. Manual Reconnect
```bash
POST /api/plc/reconnect
```

**Odpowiedź:**
```json
{
  "success": true,
  "message": "Reconnect initiated",
  "connected": true
}
```

---

## Skrypty pomocnicze

### 1. Health Check Script
```bash
./health-check.sh
```

Sprawdza status i oferuje ręczny reconnect.

### 2. Monitoring w pętli (cron/systemd)
```bash
# Sprawdzaj co 5 minut
*/5 * * * * /path/to/health-check.sh
```

### 3. Curl one-liner
```bash
# Sprawdź status
curl -s http://localhost:3000/api/health | jq '.status'

# Wymuś reconnect
curl -X POST http://localhost:3000/api/plc/reconnect

# Monitor w pętli
watch -n 5 'curl -s http://localhost:3000/api/health | jq'
```

---

## Logi systemowe

Aplikacja loguje wszystkie zdarzenia:

```
🔌 Connecting to PLC at 192.168.3.250:502 (attempt 1)
✅ PLC Connected successfully (Modbus TCP)
❌ Error reading X0: Port Not Open
⚠️  Connection lost - attempting reconnect...
⏳ Reconnecting in 5.0s... (attempt 1)
⚠️  Watchdog: No successful read for 35s - triggering reconnect
```

---

## Jak to działa

### Scenariusz 1: Utrata połączenia
1. Błąd podczas odczytu/zapisu (np. "Port Not Open")
2. `handleConnectionLoss()` wywoływane
3. Cykliczny odczyt zatrzymany
4. Rozpoczyna się auto-reconnect z exponential backoff
5. Po udanym połączeniu wznawia cykliczny odczyt

### Scenariusz 2: Watchdog Timeout
1. Co 30s sprawdzane jest `lastSuccessfulRead`
2. Jeśli > 30s, uznaje połączenie za martwe
3. Wywołuje `handleConnectionLoss()`
4. Auto-reconnect

### Scenariusz 3: WebSocket disconnect
1. Ping/pong co 30s
2. Jeśli klient nie odpowiada → terminate
3. Klient może sam reconnectować

### Scenariusz 4: Ręczny restart
```bash
curl -X POST http://localhost:3000/api/plc/reconnect
```

---

## Testowanie

### Test 1: Symuluj utratę połączenia PLC
```bash
# Wyłącz PLC lub odłącz kabel sieciowy
# Obserwuj logi - powinien rozpocząć reconnect

# Włącz PLC z powrotem
# Połączenie powinno zostać automatycznie przywrócone
```

### Test 2: Health monitoring
```bash
# Terminal 1: Uruchom serwer
node server.js

# Terminal 2: Monitor health
watch -n 2 'curl -s http://localhost:3000/api/health | jq ".plc.connected, .plc.timeSinceLastRead"'

# Terminal 3: Wyłącz PLC
# Obserwuj status w Terminal 2
```

### Test 3: WebSocket heartbeat
```javascript
// W browser console
const ws = new WebSocket('ws://localhost:3000');
ws.onmessage = (e) => console.log('Received:', JSON.parse(e.data).type);

// Obserwuj ping/pong w network tab
```

---

## Troubleshooting

### Problem: Ciągłe reconnect loops
**Przyczyna:** PLC niedostępny lub błędny adres IP

**Rozwiązanie:**
```bash
# Sprawdź ping
ping 192.168.3.250

# Sprawdź port 502
nc -zv 192.168.3.250 502

# Popraw .env
PLC_HOST=<correct_ip>
```

### Problem: WebSocket disconnects
**Przyczyna:** Firewall lub reverse proxy

**Rozwiązanie:**
- Sprawdź timeout proxy
- Dodaj keep-alive headers
- Zwiększ `wsHeartbeat` interval

### Problem: "Too many reconnect attempts"
**Rozwiązanie:**
```bash
# Reset counter ręcznie
curl -X POST http://localhost:3000/api/plc/reconnect
```

---

## Monitoring produkcyjny

### Prometheus metrics (do zaimplementowania)
```javascript
plc_connected{host="192.168.3.250"} 1
plc_reconnect_attempts 5
plc_last_read_seconds 2.5
websocket_clients 3
```

### Alerting (przykład)
```yaml
# AlertManager rule
- alert: PLCDisconnected
  expr: plc_connected == 0
  for: 5m
  annotations:
    summary: "PLC disconnected for 5+ minutes"
```

---

## Zmienne środowiskowe (.env)

Dodaj opcjonalne:
```bash
# Auto-reconnect settings
RECONNECT_DELAY=5000
MAX_RECONNECT_DELAY=60000
RECONNECT_BACKOFF=1.5
MAX_RECONNECT_ATTEMPTS=0

# Watchdog
WATCHDOG_INTERVAL=30000
CONNECTION_TIMEOUT=10000
```

---

## Best Practices

1. ✅ Używaj `/api/health` w external monitoring (Nagios, Zabbix, Prometheus)
2. ✅ Loguj wszystkie reconnect attempts
3. ✅ Monitoruj `reconnectAttempts` - jeśli > 10, sprawdź PLC
4. ✅ Testuj recovery przed deployment
5. ✅ Miej backup plan (manual control)

---

## Komendy szybkie

```bash
# Status
curl -s localhost:3000/api/health | jq '.status'

# PLC connected?
curl -s localhost:3000/api/health | jq '.plc.connected'

# Reconnect
curl -X POST localhost:3000/api/plc/reconnect

# Monitor (live)
watch -n 1 'curl -s localhost:3000/api/health | jq ".plc.connected, .plc.timeSinceLastRead"'

# Health check script
./health-check.sh
```

---

**System jest teraz odporny na:**
- ✅ Restart PLC
- ✅ Problemy sieciowe
- ✅ Timeout połączeń
- ✅ WebSocket disconnects
- ✅ Długotrwałe awarie (simulation mode)
