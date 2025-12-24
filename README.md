# 🏭 PLC Dashboard - Mitsubishi FX5U-32 Controller

**Real-time Web Dashboard for Mitsubishi PLC Control via Modbus TCP**

System sterowania i monitoringu sterownika PLC z wykorzystaniem Node.js, React i Modbus TCP.
Projekt edukacyjny pokazujący komunikację SCADA web → PLC.

![Dashboard Preview](dashboard.png)

## ✨ Nowe funkcje v2.0

### 🔄 Auto-Reconnect & Recovery System
- ✅ **Automatyczne ponowne łączenie** z PLC przy utracie połączenia
- ✅ **Exponential backoff** - inteligentne opóźnienia między próbami
- ✅ **Watchdog monitoring** - wykrywanie zawieszeń połączenia
- ✅ **WebSocket heartbeat** - automatyczne usuwanie martwych połączeń
- ✅ **Health check API** - monitoring stanu systemu (`/api/health`)
- ✅ **Manual reconnect** - ręczne wymuszenie reconnect (`/api/plc/reconnect`)

**Zobacz:** [RECOVERY-GUIDE.md](RECOVERY-GUIDE.md) - Pełna dokumentacja systemu recovery

**Szybki test:**
```bash
./test-reconnect.sh        # Sprawdź status i przetestuj reconnect
./health-check.sh          # Health check z możliwością manual reconnect
```

---

## 📋 Spis treści

1. [Przegląd projektu](#-przegląd-projektu)
2. [Co to są rejestry PLC - podstawy](#-co-to-są-rejestry-plc---podstawy-dla-początkujących)
3. [Protokół Modbus TCP](#-protokół-modbus-tcp)
4. [Biblioteka modbus-serial](#-biblioteka-modbus-serial)
5. [WebSocket - komunikacja real-time](#-websocket---komunikacja-real-time)
6. [Architektura systemu](#-architektura-systemu)
7. [Wymagania](#-wymagania)
8. [Instalacja](#-instalacja-krok-po-kroku)
9. [Konfiguracja PLC](#-konfiguracja-plc-fx5u-32)
10. [Uruchomienie](#-uruchomienie)
11. [Jak to działa](#-jak-to-działa)
12. [Program PLC (Structured Text)](#-program-plc-structured-text)
13. [API Reference](#-api-reference)
14. [Auto-Reconnect & Recovery](#-auto-reconnect--recovery)
15. [Przykłady pracy z rejestrami](#-przykłady-pracy-z-rejestrami)
16. [Rozwój projektu](#-rozwój-projektu)

---

## 📚 Co to są rejestry PLC - podstawy (dla początkujących)

### Czym jest PLC?

**PLC (Programmable Logic Controller)** to programowalny sterownik, który kontroluje maszyny i procesy przemysłowe. Działa jak komputer, ale jest zaprojektowany do pracy w trudnych warunkach (wilgoć, kurz, wibracje).

### Rejestry - "pamięć" PLC

Rejestry to miejsca w pamięci PLC, gdzie przechowywane są dane. Wyobraź sobie je jak szuflady w szafie - każda ma swój numer i może przechowywać określony typ informacji.

#### **Główne typy rejestrów w Mitsubishi FX5U:**

| Typ rejestru | Oznaczenie | Co przechowuje | Przykład użycia |
|--------------|------------|----------------|-----------------|
| **Input** (Wejście) | X0, X1, X2... | Stan czujników, przycisków | X0 = czujnik ruchu |
| **Output** (Wyjście) | Y0, Y1, Y2... | Sterowanie urządzeniami | Y0 = silnik ON/OFF |
| **Data Register** | D0, D1, D2... | Liczby (0-65535) | D0 = temperatura |
| **Memory** (Pamięć) | M0, M1, M2... | Flagi (0/1, True/False) | M0 = tryb automatyczny |
| **Timer** | T0, T1, T2... | Odmierzanie czasu | T0 = opóźnienie 5s |
| **Counter** | C0, C1, C2... | Liczenie impulsów | C0 = ilość produktów |

### Modbus - "język" komunikacji

**Modbus** to protokół komunikacyjny - sposób, w jaki urządzenia rozmawiają ze sobą. To jak wspólny język między komputerem a PLC.

#### **Typy danych w Modbus:**

| Typ Modbus | Opis | Zakres | PLC Mitsubishi |
|------------|------|--------|----------------|
| **Coil** (Cewka) | 1 bit (ON/OFF) | 0 lub 1 | Y0-Y7 (Outputs) |
| **Discrete Input** | 1 bit tylko odczyt | 0 lub 1 | X0-X7 (Inputs) |
| **Holding Register** | 16-bit liczba | 0-65535 | D0-D999 (Data) |
| **Input Register** | 16-bit tylko odczyt | 0-65535 | D0-D999 (odczyt) |

### Mapowanie adresów

W naszym projekcie:

```
┌─────────────────────────────────────────────┐
│  DASHBOARD           MODBUS         PLC     │
├─────────────────────────────────────────────┤
│  Przycisk START  →  Coil 0      →   Y0     │
│  Przycisk STOP   →  Coil 0      →   Y0     │
│  LED Indicator   ←  Disc.Input 0 ←  X0     │
└─────────────────────────────────────────────┘
```

**Wyjaśnienie:**
- **Y0** (Output/Coil) - Sterujemy silnikiem/urządzeniem
- **X0** (Input) - Czujnik potwierdza, że urządzenie działa

---

## 🔌 Protokół Modbus TCP

### Co to jest Modbus TCP?

**Modbus TCP** to protokół przemysłowy do komunikacji przez sieć Ethernet. Pozwala komputerowi "rozmawiać" z PLC przez zwykły kabel sieciowy.

### Dlaczego Modbus TCP?

✅ **Prosty** - łatwy do nauczenia
✅ **Uniwersalny** - działa z wieloma producentami PLC
✅ **Szybki** - komunikacja przez Ethernet (10-100 Mbps)
✅ **Otwarty standard** - darmowy, bez licencji

### Komendy Modbus użyte w projekcie

| Kod funkcji | Nazwa | Co robi | Użycie w projekcie |
|-------------|-------|---------|-------------------|
| **01 (0x01)** | Read Coils | Odczyt wyjść (Y) | Sprawdzamy Y0 |
| **02 (0x02)** | Read Discrete Inputs | Odczyt wejść (X) | **Odczytujemy X0** ✅ |
| **05 (0x05)** | Write Single Coil | Zapis 1 wyjścia | **Sterujemy Y0** ✅ |
| **03 (0x03)** | Read Holding Registers | Odczyt rejestrów D | Potencjalne rozszerzenie |

**W skrócie:**
- Chcemy WŁĄCZYĆ Y0? → **Write Coil (0x05)** → Wyślij `1` do adresu 0
- Chcemy SPRAWDZIĆ X0? → **Read Discrete Input (0x02)** → Odczytaj adres 0

---

## 📦 Biblioteka modbus-serial

### Co to jest modbus-serial?

**modbus-serial** to biblioteka JavaScript (Node.js), która implementuje protokół Modbus. Zamiast pisać niskopoziomowy kod sieciowy, używamy prostych funkcji.

### Instalacja

```bash
npm install modbus-serial
```

### Jak działa w naszym projekcie?

#### 1️⃣ **Inicjalizacja połączenia**

```javascript
import ModbusRTU from 'modbus-serial';

const client = new ModbusRTU();

// Połącz z PLC przez Ethernet
await client.connectTCP('192.168.1.100', { port: 502 });
client.setID(1);  // Unit ID sterownika
```

**Co się dzieje:**
- Tworzymy klienta Modbus
- Łączymy się z PLC po IP: `192.168.1.100`
- Port `502` to standardowy port Modbus TCP
- `setID(1)` - numer sterownika (zazwyczaj 1)

#### 2️⃣ **Zapis do cewki (Y0) - START/STOP**

```javascript
// START - Włącz Y0
async function setY0(state) {
  await client.writeCoil(0, state);  // Adres 0 = Y0
}

// Użycie:
await setY0(true);   // Y0 = HIGH (włączone)
await setY0(false);  // Y0 = LOW (wyłączone)
```

**Funkcja Modbus:** `writeCoil(adres, wartość)`
- `adres: 0` → Y0
- `wartość: true/false` → 1/0

#### 3️⃣ **Odczyt wejścia (X0) - Feedback**

```javascript
// Odczytaj status X0
async function readX0() {
  const result = await client.readDiscreteInputs(0, 1);
  // result.data[0] = true/false
  return result.data[0];
}

// Użycie:
const x0State = await readX0();
console.log('X0 is:', x0State ? 'HIGH' : 'LOW');
```

**Funkcja Modbus:** `readDiscreteInputs(startAdres, ilość)`
- `adres: 0` → X0
- `ilość: 1` → czytamy tylko 1 bit

#### 4️⃣ **Odczyt rejestru danych (D0)**

```javascript
// Przykład: odczyt temperatury z D0
async function readD0() {
  const result = await client.readHoldingRegisters(0, 1);
  return result.data[0];  // Liczba 0-65535
}
```

### Kluczowe funkcje modbus-serial

| Funkcja | Parametry | Zwraca | Przykład |
|---------|-----------|--------|----------|
| `writeCoil(addr, val)` | adres, true/false | Promise | Sterowanie Y0 |
| `readDiscreteInputs(addr, cnt)` | adres, ilość | `{data: [bool]}` | Odczyt X0 |
| `readCoils(addr, cnt)` | adres, ilość | `{data: [bool]}` | Odczyt Y0-Y7 |
| `writeRegister(addr, val)` | adres, liczba | Promise | Zapis D0 |
| `readHoldingRegisters(addr, cnt)` | adres, ilość | `{data: [num]}` | Odczyt D0 |

---

## 🌐 WebSocket - komunikacja real-time

### Czym jest WebSocket?

**WebSocket** to protokół umożliwiający **dwukierunkową komunikację** między przeglądarką a serwerem w czasie rzeczywistym.

### HTTP vs WebSocket

#### **Tradycyjne HTTP:**
```
Przeglądarka → [Pytanie] → Serwer
Przeglądarka ← [Odpowiedź] ← Serwer
(połączenie zamknięte)
```
❌ Każde pytanie = nowe połączenie
❌ Przeglądarka musi pytać ciągle ("polling")
❌ Wolne, nieefektywne

#### **WebSocket:**
```
Przeglądarka ←═══════════════════════════════╗
               [Otwarte połączenie 24/7]     ║
Serwer     ═══════════════════════════════╝
```
✅ Jedno połączenie, otwarte cały czas
✅ Serwer może wysłać dane gdy chce
✅ Szybkie, efektywne (idealne dla real-time)

### Jak działa w naszej aplikacji?

#### **1. Serwer (server.js) - Nadawca**

```javascript
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ server });

// Funkcja broadcast - wyślij do wszystkich
function broadcastState(data) {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        type: 'plc-update',
        data: data
      }));
    }
  });
}

// Co 500ms wysyłamy aktualny stan PLC
setInterval(async () => {
  const state = await readAllStates();
  broadcastState(state);
}, 500);
```

**Co się dzieje:**
- Tworzymy serwer WebSocket na porcie 3000
- Co pół sekundy czytamy PLC (Y0 i X0)
- Wysyłamy dane do **wszystkich** podłączonych przeglądarek

#### **2. Klient (Dashboard.js) - Odbiorca**

```javascript
// Połączenie z WebSocket
const ws = new WebSocket('ws://localhost:3000');

// Nasłuchiwanie na wiadomości
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  
  if (message.type === 'plc-update') {
    // Aktualizuj stan na dashboardzie
    setDeviceState(message.data);
  }
};

// Wysyłanie komendy do serwera
function handleStart() {
  ws.send(JSON.stringify({
    type: 'control',
    action: 'start'
  }));
}
```

**Co się dzieje:**
- React nawiązuje połączenie WebSocket z backendem
- Nasłuchuje na wiadomości typu `plc-update`
- Gdy dostanie dane, aktualizuje LED i przyciski
- Może też wysłać komendę (START/STOP)

### Przepływ danych w czasie rzeczywistym

```
┌────────────────────────────────────────────────────┐
│  PLC (X0=1)                                        │
└────────────────────────────────────────────────────┘
                    ↓ (Modbus TCP - co 500ms)
┌────────────────────────────────────────────────────┐
│  Server.js: readX0() → x0State = true              │
└────────────────────────────────────────────────────┘
                    ↓ (WebSocket broadcast)
┌────────────────────────────────────────────────────┐
│  Dashboard.js: onmessage → LED zmienia kolor       │
│  🟢 "Running"                                       │
└────────────────────────────────────────────────────┘
```

**W 500ms PLC → Dashboard!**

### Dlaczego WebSocket jest kluczowy?

1. **Real-time monitoring** - widzisz zmiany natychmiast
2. **Niska opóźnienie** - <100ms update
3. **Efektywność** - jedno połączenie, nie tysiące requestów HTTP
4. **Skalowalność** - jeden serwer może obsłużyć wiele dashboardów jednocześnie

---

## 🎯 Przegląd projektu

### Co robi ten system?

Dashboard webowy pozwala na:
- ✅ **Sterowanie urządzeniem** - przycisk START/STOP na dashboardzie
- 📊 **Monitoring w czasie rzeczywistym** - odczyt statusu urządzenia co 500ms
- 🔄 **Dwukierunkowa komunikacja** - dashboard ↔ PLC przez Modbus TCP
- 💡 **Wizualna kontrolka** - LED indicator pokazujący stan urządzenia
- 🌐 **Dostęp przez przeglądarkę** - bez instalacji dodatkowego oprogramowania

### Mapowanie I/O

| Adres PLC | Typ | Funkcja | Dashboard |
|-----------|-----|---------|-----------|
| **Y0** | Output (Coil 0) | Sterowanie urządzeniem | Przycisk START/STOP |
| **X0** | Input (Discrete Input 0) | Feedback z urządzenia | LED Indicator |

**Logika:**
- Kliknięcie **START** → zapisz `1` do Y0 → urządzenie startuje → X0 = HIGH
- Kliknięcie **STOP** → zapisz `0` do Y0 → urządzenie zatrzymuje się → X0 = LOW

---

## 🏗️ Architektura systemu

```
┌─────────────────┐      Modbus TCP       ┌──────────────────┐
│   Web Browser   │◄────►  Port 502  ◄────►│  Mitsubishi      │
│   (Dashboard)   │                         │  FX5U-32 PLC     │
└────────┬────────┘                         └────────┬─────────┘
         │                                           │
         │ WebSocket                                 │
         │ (Real-time)                              │ I/O
         │                                           │
┌────────▼────────┐      Modbus Client      ┌───────▼──────────┐
│  Node.js Server │──────────────────────────►│   Y0 (Output)   │
│  + Express      │◄──────────────────────────│   X0 (Input)    │
│  + modbus-serial│                           │   Urządzenie    │
└─────────────────┘                           └──────────────────┘
```

**Przepływ danych:**
1. Użytkownik klika START w przeglądarce
2. WebSocket wysyła komendę do serwera Node.js
3. Server przez Modbus TCP zapisuje `1` do cewki Y0
4. PLC ustawia wyjście Y0 na HIGH
5. Urządzenie startuje i potwierdza przez X0 = HIGH
6. Server odczytuje X0 przez Modbus TCP
7. WebSocket przesyła status do przeglądarki
8. Dashboard aktualizuje kontrolkę LED na zieloną

---

## 📦 Wymagania

### Sprzęt
- **Sterownik PLC:** Mitsubishi FX5U-32 (lub FX5U-16, FX5U-64)
- **Moduł Ethernet:** FX5-ENET/IP (wbudowany w FX5U)
- **Sieć:** PLC i komputer w tej samej sieci LAN

### Oprogramowanie
- **Node.js** v18 lub nowszy
- **npm** v9 lub nowszy
- **GX Works3** (do programowania PLC)
- **Przeglądarka:** Chrome, Firefox, Edge (nowoczesna wersja)

---

## 🛠️ Instalacja krok po kroku

### Krok 1: Sklonuj repozytorium

```bash
cd ~/Projects
git clone https://github.com/twoj-user/plc-dashboard.git
cd plc-dashboard
```

### Krok 2: Zainstaluj zależności backendu

```bash
npm install
```

Instaluje:
- `express` - serwer HTTP
- `ws` - WebSocket dla real-time
- `modbus-serial` - komunikacja Modbus TCP z PLC
- `dotenv` - zarządzanie konfiguracją
- `cors` - obsługa CORS

### Krok 3: Zainstaluj zależności frontendu

```bash
cd client
npm install
```

**Uwaga:** Create React App instaluje się w tle (może zająć 2-3 minuty)

### Krok 4: Konfiguracja połączenia z PLC

Utwórz plik `.env` w głównym katalogu:

```bash
cp .env.example .env
nano .env
```

Edytuj wartości:

```env
# Adres IP Twojego PLC
PLC_HOST=192.168.1.100

# Port Modbus TCP (domyślnie 502)
PLC_PORT=502

# Modbus Unit ID (zazwyczaj 1)
PLC_UNIT_ID=1

# Port serwera webowego
PORT=3000
```

**Jak znaleźć IP PLC?**
1. W GX Works3: Online → Diagnostics → Ethernet Diagnostics
2. Lub sprawdź ustawienia routera

---

## ⚙️ Konfiguracja PLC FX5U-32

### Krok 1: Włącz Modbus TCP w GX Works3

1. Otwórz projekt w GX Works3
2. **Navigation Window** → Parameter → Module Parameter
3. Wybierz **Ethernet Port (built-in)**
4. Zakładka **Protocol**:
   - Protocol: **Modbus/TCP Server**
   - Port Number: **502**
   - Enable: **✓ Checked**

### Krok 2: Ustaw adres IP PLC

1. **Ethernet Port Settings**:
   - IP Address: `192.168.1.100` (dostosuj do swojej sieci)
   - Subnet Mask: `255.255.255.0`
   - Default Gateway: `192.168.1.1`

### Krok 3: Mapowanie adresów Modbus

FX5U-32 automatycznie mapuje:

| Device | Modbus Address | Function Code |
|--------|----------------|---------------|
| X0-X1F | 0-31 (Discrete Inputs) | FC02 (Read) |
| Y0-Y1F | 0-31 (Coils) | FC01/05/15 (Read/Write) |
| M0-MFFF | 8192-12287 (Coils) | FC01/05/15 |
| D0-DFFF | 0-4095 (Holding Registers) | FC03/06/16 |

**Dla naszego projektu:**
- Y0 → Coil 0
- X0 → Discrete Input 0

### Krok 4: Wgraj program PLC

1. Otwórz plik `plc/DeviceControl.st`
2. Skopiuj kod do GX Works3
3. **Build** → Convert → Write to PLC
4. Ustaw PLC w tryb **RUN**

---

## 🚀 Uruchomienie

### Tryb Development (z Hot Reload) 🔥

**Dla developmentu z automatycznym odświeżaniem:**

**Terminal 1 - Backend:**
```bash
node server.js
```

**Terminal 2 - Frontend (webpack-dev-server):**
```bash
cd client
npm start
```

Dashboard otworzy się automatycznie: `http://localhost:3000`

**Uwaga:** Komunikat webpack "not optimized" to normalne w development mode.

---

### Tryb Production (Optimized) ⚡

**Dla wdrożenia i optymalnej wydajności:**

**1. Zbuduj frontend:**
```bash
npm run build
```

**2. Uruchom serwer (serwuje zoptymalizowany build):**
```bash
node server.js
```

Otwórz przeglądarkę: `http://localhost:3000`

**Zobacz:** [DEPLOYMENT-GUIDE.md](DEPLOYMENT-GUIDE.md) - Pełny przewodnik deployment

---

### Production z PM2 (rekomendowane)

```bash
# Install PM2 globally
npm install -g pm2

# Build frontend
npm run build

# Start with PM2
pm2 start server.js --name plc-dashboard

# Monitor
pm2 monit

# Auto-restart on reboot
pm2 startup
pm2 save
```

---

## 🔍 Jak to działa

### 1. Połączenie z PLC (server.js)

```javascript
// Server nawiązuje połączenie Modbus TCP
await this.modbusClient.connectTCP('192.168.1.100', { port: 502 });
this.modbusClient.setID(1); // Unit ID
```

### 2. Sterowanie Y0 (START/STOP)

**Kliknięcie START:**
```javascript
// Backend API: POST /api/plc/start
await modbusClient.writeCoil(0, true);  // Y0 = HIGH
```

**Kliknięcie STOP:**
```javascript
// Backend API: POST /api/plc/stop
await modbusClient.writeCoil(0, false); // Y0 = LOW
```

### 3. Odczyt X0 (Feedback)

```javascript
// Cykliczne odczyty co 500ms
setInterval(async () => {
  const result = await modbusClient.readDiscreteInputs(0, 1);
  const x0State = result.data[0]; // true/false
  broadcastToClients({ x0: x0State });
}, 500);
```

### 4. WebSocket Real-time

**Backend:**
```javascript
wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'init', data: currentState }));
});
```

**Frontend (React):**
```javascript
useEffect(() => {
  const ws = new WebSocket('ws://localhost:3000');
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    setDeviceState(data);
  };
}, []);
```

### 5. Wizualizacja statusu

```jsx
<div className={`led-indicator ${x0 ? 'active' : 'inactive'}`}>
  {x0 ? '🟢 RUNNING' : '🔴 STOPPED'}
</div>
```

---

## 📝 Program PLC (Structured Text)

Pełny program znajduje się w `plc/DeviceControl.st`

### Główna logika

```structured-text
// Mapowanie I/O
DeviceFeedback := X0;  // Wejście feedback
DeviceControl := Y0;   // Wyjście sterujące

// STOP - zawsze priorytet
IF StopRequest THEN
    DeviceControl := FALSE;
    DeviceRunning := FALSE;
END_IF;

// START - z opóźnieniem bezpieczeństwa
IF StartRequest AND NOT DeviceRunning THEN
    StartTimer(IN := TRUE, PT := T#500ms);
    IF StartTimer.Q THEN
        DeviceControl := TRUE;
        DeviceRunning := TRUE;
    END_IF;
END_IF;

// Monitoring feedback
IF DeviceRunning AND NOT DeviceFeedback THEN
    // Urządzenie nie odpowiada - alarm
    DeviceControl := FALSE;
END_IF;
```

### Funkcje bezpieczeństwa

1. **Timer opóźnienia startu** - 500ms przed aktywacją
2. **Monitoring feedback** - sprawdzanie X0 po starcie
3. **Timeout feedback** - 5s na potwierdzenie startu
4. **Priorytet STOP** - natychmiastowe zatrzymanie

---

## 🔌 API Reference

### REST Endpoints

#### GET /api/plc/state
Pobierz aktualny stan PLC

**Response:**
```json
{
  "success": true,
  "connected": true,
  "data": {
    "y0": false,
    "x0": false,
    "timestamp": "2025-12-01T21:30:45.123Z"
  }
}
```

#### POST /api/plc/start
Uruchom urządzenie (Y0 = HIGH)

**Response:**
```json
{
  "success": true,
  "action": "start",
  "data": {
    "y0": true,
    "x0": false,
    "timestamp": "2025-12-01T21:30:50.456Z"
  }
}
```

#### POST /api/plc/stop
Zatrzymaj urządzenie (Y0 = LOW)

**Response:**
```json
{
  "success": true,
  "action": "stop",
  "data": {
    "y0": false,
    "x0": false,
    "timestamp": "2025-12-01T21:30:55.789Z"
  }
}
```

#### GET /api/plc/info
Informacje o połączeniu

**Response:**
```json
{
  "connected": true,
  "config": {
    "host": "192.168.1.100",
    "port": 502,
    "plcType": "FX5U"
  }
}
```

### WebSocket Events

**Client → Server:**
```json
{
  "type": "control",
  "action": "start"  // lub "stop"
}
```

**Server → Client:**
```json
{
  "type": "plc-update",
  "data": {
    "y0": true,
    "x0": true,
    "timestamp": "2025-12-01T21:31:00.123Z"
  }
}
```

---

## 🚦 Troubleshooting

### PLC nie łączy się

**Problem:** `❌ PLC Connection failed: ETIMEDOUT`

**Rozwiązania:**
1. Sprawdź ping do PLC: `ping 192.168.1.100`
2. Zweryfikuj IP w `.env`
3. Sprawdź czy Modbus TCP jest włączony w GX Works3
4. Firewall - otwórz port 502
5. Sprawdź czy PLC jest w trybie RUN

### Offline Mode

Jeśli PLC nie jest dostępny, system działa w **trybie symulacji**:
```
⚠️  Running in OFFLINE mode - simulating PLC
```

W tym trybie X0 automatycznie odpowiada stanowi Y0 (z opóźnieniem 500ms).

### WebSocket disconnects

**Problem:** Częste rozłączenia WebSocket

**Rozwiązania:**
1. Sprawdź stabilność sieci
2. Zwiększ timeout w server.js
3. Zaimplementuj auto-reconnect w kliencie

---

## 🎨 Customizacja Dashboard

### Zmiana kolorów (src/App.css)

```css
:root {
  --primary-color: #00c8ff;    /* Niebieski neon */
  --success-color: #00ff88;    /* Zielony */
  --danger-color: #ff3366;     /* Czerwony */
  --background: #0a0a0a;       /* Czarne tło */
}
```

### Dodanie nowych kontrolek

1. Rozszerz mapowanie I/O w PLC
2. Dodaj odczyty/zapisy w `server.js`
3. Stwórz komponenty React dla nowych kontrolek

---

## 💻 Przykłady pracy z rejestrami

### Przykład 1: Odczyt wielu wejść (X0-X3)

**Scenariusz:** Masz 4 czujniki podłączone do X0, X1, X2, X3

```javascript
// server.js - funkcja odczytu wielu wejść
async function readMultipleInputs() {
  try {
    // Czytaj 4 kolejne wejścia zaczynając od X0
    const result = await modbusClient.readDiscreteInputs(0, 4);
    
    return {
      x0: result.data[0],  // Czujnik ruchu
      x1: result.data[1],  // Czujnik drzwi
      x2: result.data[2],  // Przycisk awaryjny
      x3: result.data[3]   // Czujnik temperatury
    };
  } catch (error) {
    console.error('Błąd odczytu:', error);
  }
}

// Użycie
const sensors = await readMultipleInputs();
console.log('Czujnik ruchu:', sensors.x0 ? 'WYKRYTO' : 'BRAK');
console.log('Drzwi:', sensors.x1 ? 'OTWARTE' : 'ZAMKNIĘTE');
```

### Przykład 2: Sterowanie wieloma wyjściami (Y0-Y3)

**Scenariusz:** Steruj 4 urządzeniami (silnik, lampa, wentylator, pompa)

```javascript
// Włącz/wyłącz pojedyncze wyjście
async function setOutput(outputNumber, state) {
  await modbusClient.writeCoil(outputNumber, state);
}

// Przykłady użycia
await setOutput(0, true);   // Y0 = ON (Silnik włączony)
await setOutput(1, false);  // Y1 = OFF (Lampa wyłączona)
await setOutput(2, true);   // Y2 = ON (Wentylator włączony)
await setOutput(3, false);  // Y3 = OFF (Pompa wyłączona)

// Włącz wszystko naraz
async function startAll() {
  await setOutput(0, true);  // Silnik
  await setOutput(1, true);  // Lampa
  await setOutput(2, true);  // Wentylator
  await setOutput(3, true);  // Pompa
}
```

### Przykład 3: Odczyt rejestru danych (temperatura)

**Scenariusz:** Czujnik temperatury zapisuje wartość w rejestrze D0

```javascript
// Odczyt temperatury z rejestru D0
async function readTemperature() {
  try {
    // Czytaj 1 rejestr zaczynając od D0
    const result = await modbusClient.readHoldingRegisters(0, 1);
    
    const rawValue = result.data[0];  // 0-65535
    const temperature = rawValue / 10; // Podziel przez 10 (jeśli PLC wysyła 235 = 23.5°C)
    
    return temperature;
  } catch (error) {
    console.error('Błąd odczytu temperatury:', error);
  }
}

// Użycie z WebSocket
setInterval(async () => {
  const temp = await readTemperature();
  broadcastState({
    temperature: temp,
    status: temp > 50 ? 'ALARM' : 'OK'
  });
}, 1000);
```

### Przykład 4: Zapis wartości do rejestru (nastawy)

**Scenariusz:** Ustaw docelową prędkość silnika w rejestrze D10

```javascript
// Ustaw prędkość silnika (0-3000 RPM)
async function setMotorSpeed(rpm) {
  if (rpm < 0 || rpm > 3000) {
    throw new Error('Prędkość poza zakresem 0-3000 RPM');
  }
  
  // Zapisz do rejestru D10
  await modbusClient.writeRegister(10, rpm);
  console.log(`Ustawiono prędkość: ${rpm} RPM`);
}

// Endpoint API dla dashboardu
app.post('/api/plc/speed', async (req, res) => {
  try {
    const { speed } = req.body;
    await setMotorSpeed(speed);
    res.json({ success: true, speed: speed });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
```

### Przykład 5: Odczyt wielu rejestrów (monitoring)

**Scenariusz:** Odczytaj dane procesowe z D0-D9

```javascript
async function readProcessData() {
  try {
    // Czytaj 10 rejestrów (D0-D9)
    const result = await modbusClient.readHoldingRegisters(0, 10);
    
    return {
      temperatura: result.data[0] / 10,     // D0: Temperatura (°C)
      cisnienie: result.data[1] / 100,      // D1: Ciśnienie (bar)
      predkosc: result.data[2],             // D2: Prędkość (RPM)
      licznikCykli: result.data[3],         // D3: Liczba cykli
      czasPracy: result.data[4] * 60,       // D4: Czas pracy (minuty → sekundy)
      alarm: result.data[5],                // D5: Kod alarmu (0 = brak)
      poziomCieczy: result.data[6],         // D6: Poziom (%)
      moc: result.data[7] / 10,             // D7: Moc (kW)
      napiecie: result.data[8] / 10,        // D8: Napięcie (V)
      prad: result.data[9] / 100            // D9: Prąd (A)
    };
  } catch (error) {
    console.error('Błąd odczytu danych:', error);
  }
}

// Dashboard - aktualizacja co sekundę
setInterval(async () => {
  const data = await readProcessData();
  broadcastState(data);
}, 1000);
```

### Przykład 6: Sekwencja kontrolna (automatyka)

**Scenariusz:** Uruchom proces w kolejności: Y0 → czekaj 2s → Y1 → czekaj 3s → Y2

```javascript
async function startSequence() {
  console.log('🚀 Start sekwencji...');
  
  // Krok 1: Włącz pompa (Y0)
  await modbusClient.writeCoil(0, true);
  console.log('✅ Pompa włączona (Y0)');
  await sleep(2000);  // Czekaj 2s
  
  // Krok 2: Włącz mieszadło (Y1)
  await modbusClient.writeCoil(1, true);
  console.log('✅ Mieszadło włączone (Y1)');
  await sleep(3000);  // Czekaj 3s
  
  // Krok 3: Włącz grzanie (Y2)
  await modbusClient.writeCoil(2, true);
  console.log('✅ Grzanie włączone (Y2)');
  
  // Sprawdź feedback z czujników
  const sensors = await modbusClient.readDiscreteInputs(0, 3);
  if (sensors.data[0] && sensors.data[1] && sensors.data[2]) {
    console.log('✅ Sekwencja zakończona - wszystko działa!');
  } else {
    console.log('⚠️ Ostrzeżenie - brak potwierdzenia z czujników');
  }
}

// Helper function
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// API endpoint
app.post('/api/plc/sequence/start', async (req, res) => {
  await startSequence();
  res.json({ success: true });
});
```

### Przykład 7: Monitoring z alarmami

**Scenariusz:** Sprawdzaj temperaturę i wysyłaj alarm gdy przekroczy 80°C

```javascript
let alarmActive = false;

async function monitorTemperature() {
  const result = await modbusClient.readHoldingRegisters(0, 1);
  const temperature = result.data[0] / 10;
  
  // Sprawdź warunek alarmowy
  if (temperature > 80 && !alarmActive) {
    alarmActive = true;
    
    // Wyłącz urządzenie (Y0 = OFF)
    await modbusClient.writeCoil(0, false);
    
    // Włącz lampę alarmową (Y5 = ON)
    await modbusClient.writeCoil(5, true);
    
    // Broadcast alarm do dashboardu
    broadcastState({
      alarm: true,
      message: `ALARM! Temperatura: ${temperature}°C`,
      temperature: temperature
    });
    
    console.log(`🚨 ALARM! Temperatura: ${temperature}°C - Urządzenie zatrzymane!`);
  }
  
  // Reset alarmu gdy temperatura spadnie
  if (temperature < 70 && alarmActive) {
    alarmActive = false;
    await modbusClient.writeCoil(5, false);  // Wyłącz lampę
    console.log('✅ Temperatura normalna - alarm zresetowany');
  }
}

// Monitoring co 500ms
setInterval(monitorTemperature, 500);
```

### Przykład 8: Tabela mapowania adresów

**Pełne mapowanie dla większego projektu:**

```javascript
// Konfiguracja mapowania I/O
const IO_MAP = {
  // WYJŚCIA (Coils)
  outputs: {
    MAIN_MOTOR: 0,      // Y0 - Silnik główny
    CONVEYOR: 1,        // Y1 - Przenośnik
    VALVE_1: 2,         // Y2 - Zawór 1
    VALVE_2: 3,         // Y3 - Zawór 2
    HEATER: 4,          // Y4 - Grzałka
    ALARM_LAMP: 5       // Y5 - Lampa alarmowa
  },
  
  // WEJŚCIA (Discrete Inputs)
  inputs: {
    MOTOR_RUNNING: 0,   // X0 - Feedback silnik
    EMERGENCY_STOP: 1,  // X1 - Przycisk STOP
    DOOR_SENSOR: 2,     // X2 - Czujnik drzwi
    LEVEL_SENSOR: 3,    // X3 - Czujnik poziomu
    TEMP_ALARM: 4       // X4 - Alarm temperatury
  },
  
  // REJESTRY DANYCH (Holding Registers)
  registers: {
    TEMPERATURE: 0,     // D0 - Temperatura x10
    PRESSURE: 1,        // D1 - Ciśnienie x100
    SPEED_SETPOINT: 10, // D10 - Nastawa prędkości
    SPEED_ACTUAL: 11,   // D11 - Aktualna prędkość
    CYCLE_COUNT: 20,    // D20 - Licznik cykli
    ERROR_CODE: 30      // D30 - Kod błędu
  }
};

// Funkcje pomocnicze z nazwami
async function setOutput(name, state) {
  const address = IO_MAP.outputs[name];
  await modbusClient.writeCoil(address, state);
  console.log(`${name} → ${state ? 'ON' : 'OFF'}`);
}

async function readInput(name) {
  const address = IO_MAP.inputs[name];
  const result = await modbusClient.readDiscreteInputs(address, 1);
  return result.data[0];
}

async function readRegister(name) {
  const address = IO_MAP.registers[name];
  const result = await modbusClient.readHoldingRegisters(address, 1);
  return result.data[0];
}

// Przykłady użycia
await setOutput('MAIN_MOTOR', true);
await setOutput('CONVEYOR', true);

const emergencyPressed = await readInput('EMERGENCY_STOP');
const temperature = await readRegister('TEMPERATURE') / 10;
```

### Przykład 9: Dashboard z wieloma kontrolkami

**Komponent React dla rozszerzonego dashboardu:**

```javascript
// Dashboard.js
function Dashboard() {
  const [plcData, setPlcData] = useState({
    outputs: { Y0: false, Y1: false, Y2: false },
    inputs: { X0: false, X1: false, X2: false },
    registers: { temperature: 0, speed: 0 }
  });
  
  useEffect(() => {
    const ws = new WebSocket('ws://localhost:3000');
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setPlcData(data);
    };
    
    return () => ws.close();
  }, []);
  
  const handleControl = async (output, state) => {
    await fetch(`/api/plc/output/${output}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state })
    });
  };
  
  return (
    <div className="dashboard">
      <h1>🏭 Panel Kontrolny</h1>
      
      {/* Wyjścia */}
      <section>
        <h2>Sterowanie</h2>
        <button onClick={() => handleControl('Y0', true)}>
          Włącz Silnik
        </button>
        <button onClick={() => handleControl('Y1', true)}>
          Włącz Przenośnik
        </button>
      </section>
      
      {/* Wejścia */}
      <section>
        <h2>Czujniki</h2>
        <LED label="Silnik" state={plcData.inputs.X0} />
        <LED label="Stop Awaryjny" state={plcData.inputs.X1} alert />
      </section>
      
      {/* Rejestry */}
      <section>
        <h2>Parametry</h2>
        <div>Temperatura: {plcData.registers.temperature}°C</div>
        <div>Prędkość: {plcData.registers.speed} RPM</div>
      </section>
    </div>
  );
}
```

---

## 🔄 Auto-Reconnect & Recovery

System automatycznego przywracania połączeń zapewnia niezawodność aplikacji.

### Funkcje

#### 1. Modbus TCP Auto-Reconnect
- **Wykrywanie utraty połączenia** - automatyczne przy błędach "Port Not Open", "Timeout"
- **Exponential backoff** - inteligentne opóźnienia: 5s → 7.5s → 11.25s → ... → 60s (max)
- **Nieskończone próby** - domyślnie bez limitu (konfigurowalny)
- **Watchdog** - sprawdza aktywność co 30s, wykrywa zawieszenia

#### 2. WebSocket Heartbeat
- **Ping/Pong** co 30 sekund
- **Automatyczne usuwanie** martwych połączeń
- **Graceful reconnect** po stronie klienta

#### 3. API Endpoints

**Health Check:**
```bash
curl http://localhost:3000/api/health
```

Odpowiedź:
```json
{
  "status": "healthy",
  "plc": {
    "connected": true,
    "host": "192.168.3.250",
    "timeSinceLastRead": "2.5s",
    "reconnectAttempts": 0
  },
  "websocket": {
    "clients": 3,
    "active": 3
  }
}
```

**Manual Reconnect:**
```bash
curl -X POST http://localhost:3000/api/plc/reconnect
```

### Konfiguracja

W `server.js` (config):
```javascript
reconnectDelay: 5000,         // Początkowe opóźnienie (5s)
maxReconnectDelay: 60000,     // Max opóźnienie (60s)
reconnectBackoff: 1.5,        // Mnożnik exponential backoff
maxReconnectAttempts: 0,      // 0 = nieskończone próby
watchdogInterval: 30000       // Sprawdzanie co 30s
```

### Skrypty pomocnicze

```bash
# Test reconnect i health check
./test-reconnect.sh

# Health check z interaktywnym reconnect
./health-check.sh

# Monitoring w czasie rzeczywistym
watch -n 2 'curl -s http://localhost:3000/api/health | jq ".plc.connected"'
```

### Scenariusze

#### Scenariusz 1: Restart PLC
1. PLC zostaje zrestartowany/wyłączony
2. Aplikacja wykrywa błąd odczytu
3. Rozpoczyna auto-reconnect z backoff
4. Po powrocie PLC - automatyczne połączenie
5. Dashboard wraca do normalnej pracy

#### Scenariusz 2: Problem sieciowy
1. Watchdog wykrywa brak odpowiedzi > 30s
2. Wymusza reconnect
3. Próbuje połączyć się co N sekund (backoff)
4. Po przywróceniu sieci - łączy się automatycznie

#### Scenariusz 3: Ręczny restart
```bash
curl -X POST http://localhost:3000/api/plc/reconnect
```
Resetuje licznik prób i wymusza natychmiastowe połączenie.

### Logi systemowe

```
🔌 Connecting to PLC at 192.168.3.250:502 (attempt 1)
✅ PLC Connected successfully (Modbus TCP)
❌ Error reading X0: Port Not Open
⚠️  Connection lost - attempting reconnect...
⏳ Reconnecting in 5.0s... (attempt 1)
⚠️  Watchdog: No successful read for 35s - triggering reconnect
```

### Dokumentacja szczegółowa

Zobacz [RECOVERY-GUIDE.md](RECOVERY-GUIDE.md) dla:
- Pełnej dokumentacji mechanizmów recovery
- Testowania i troubleshooting
- Konfiguracji produkcyjnej
- Best practices

---

## 🔮 Rozwój projektu

### Planowane rozszerzenia

#### Faza 1: Więcej I/O
```javascript
// Dodatkowe wejścia/wyjścia
Y1 - Drugi silnik
Y2 - Lampka sygnalizacyjna
X1 - Czujnik krańcowy
X2 - Przycisk awaryjny
```

#### Faza 2: Rejestry danych
```javascript
// Odczyt wartości analogowych
D0 - Temperatura (INT16)
D1 - Ciśnienie (INT16)
D2 - Prędkość obrotowa (INT16)
```

#### Faza 3: Monitoring zaawansowany
- 📊 Wykresy historyczne (Chart.js)
- 📈 Analiza trendów
- 🔔 System alarmów email/SMS
- 📱 Progressive Web App (PWA)
- 🔐 Uwierzytelnianie użytkowników

#### Faza 4: Baza danych
- PostgreSQL dla historii stanów
- InfluxDB dla danych time-series
- Grafana dla zaawansowanej wizualizacji

### Dodawanie nowych funkcji - przykład

**1. Dodaj nowe wyjście Y1:**

`server.js`:
```javascript
async setY1(state) {
  await this.modbusClient.writeCoil(1, state);
  this.deviceState.y1 = state;
}
```

**2. API endpoint:**
```javascript
app.post('/api/plc/y1/on', async (req, res) => {
  await plc.setY1(true);
  res.json({ success: true });
});
```

**3. Komponent React:**
```jsx
<button onClick={() => controlY1(true)}>
  Włącz Y1
</button>
```

---

## 📚 Zasoby edukacyjne

### Modbus TCP
- [Modbus Protocol Specification](https://modbus.org/specs.php)
- [Modbus Function Codes](https://www.simplymodbus.ca/FAQ.htm)

### Mitsubishi FX5U
- [FX5U Programming Manual](https://www.mitsubishielectric.com/fa/products/cnt/plc/index.html)
- [GX Works3 Operating Manual](https://www.mitsubishielectric.com/fa/products/cnt/plc/smerit/gxw3/index.html)

### Node.js + Modbus
- [modbus-serial Documentation](https://github.com/yaacov/node-modbus-serial)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)

---

## 🤝 Wkład w projekt

Chcesz pomóc w rozwoju? Super!

1. Fork repozytorium
2. Stwórz branch (`git checkout -b feature/NowaFunkcja`)
3. Commit zmian (`git commit -am 'Dodanie nowej funkcji'`)
4. Push do brancha (`git push origin feature/NowaFunkcja`)
5. Otwórz Pull Request

---

## 📄 Licencja

MIT License - możesz używać w projektach komercyjnych i edukacyjnych.

---

## 💡 FAQ

### Czy mogę użyć innego PLC?

Tak! System działa z dowolnym PLC obsługującym Modbus TCP:
- Siemens S7 (z modułem Ethernet)
- Allen Bradley
- Schneider Electric
- Omron
- Delta
- ...każdy z Modbus TCP

Może być potrzebna zmiana mapowania adresów.

### Czy muszę mieć fizyczny PLC?

Nie! Możesz użyć:
1. **Tryb symulacji** - wbudowany w aplikację
2. **ModbusPal** - symulator Modbus
3. **PLCSim** - symulator Mitsubishi

### Jak zmienić port serwera?

W pliku `.env`:
```env
PORT=8080
```

### Czy działa przez Internet?

Tak, ale wymaga:
1. Statycznego IP lub DDNS
2. Port forwarding w routerze
3. **HTTPS + uwierzytelnianie** (bezpieczeństwo!)

⚠️ **Nigdy nie wystawiaj PLC bezpośrednio na Internet bez zabezpieczeń!**

---

## 🐛 Zgłaszanie błędów

Znalazłeś bug? Otwórz [Issue na GitHub](https://github.com/twoj-user/plc-dashboard/issues)

Podaj:
- Opis problemu
- Kroki do reprodukcji
- Wersja Node.js (`node --version`)
- Typ PLC
- Logi z konsoli

---

## ✨ Autorzy

- **Twoje Imię** - Initial work
- Społeczność GitHub - Contributions

---

## 🙏 Podziękowania

- Mitsubishi Electric za dokumentację FX5U
- Społeczność Node.js
- Projekt modbus-serial
- Wszyscy kontrybutorzy

---

**Pytania? Issues? Pull Requests?**  
👉 [GitHub Repository](https://github.com/twoj-user/plc-dashboard)

**Made with ❤️ for Industry 4.0**

---

*Ostatnia aktualizacja: 1 grudnia 2025*
- 🔥 Temperatura wzrasta do 85°C
- 🔴 Status: ALARM (czerwony, pulsujący)
- 🚨 Alarm krytyczny: "CRITICAL: Immediate action required!"
- 📧 W rzeczywistym systemie: SMS/Email do managera

**Faza 4 (21-26s):** Rozwiązanie problemu
- ✅ Temperatura wraca do normy (62°C)
- ✅ Status: RUNNING
- 📝 Historia alarmów zachowana

**Loop:** Demo powtarza się automatycznie co 26 sekund

### 3. Interakcja (5 min)
- **Acknowledge alarmu:** Kliknij "✓ Acknowledge" przy alarmie
- **Obserwacja trendów:** Wykres produkcji 24h na dole
- **Mobile view:** Pokaż responsywność (resize okno)

## 💼 Value Proposition dla Klienta

### Przed wdrożeniem:
❌ Operator musi fizycznie sprawdzać maszyny  
❌ Problemy wykrywane z opóźnieniem  
❌ Przestoje kosztują 500€/godzina  
❌ Brak historii danych  

### Po wdrożeniu:
✅ Monitoring 24/7 ze smartfona/komputera  
✅ Instant powiadomienia o problemach  
✅ Redukcja przestojów o 30-50%  
✅ Pełna historia i analytics  
✅ **ROI w 3-6 miesięcy**

### Przykład oszczędności:
```
Przestój: 2h/tydzień × 52 tygodni = 104h/rok
Koszt: 104h × 500€ = 52,000€

Z systemem (redukcja 50%): Oszczędność 26,000€/rok
Koszt systemu: 3,600€/rok (300€/miesiąc)

ZYSK NETTO: 22,400€/rok
```

## 🛠️ Technologie

**Backend:**
- Node.js + Express
- WebSocket (real-time communication)
- Modbus simulator (kompatybilny z prawdziwymi PLC)

**Frontend:**
- Vanilla JavaScript (szybkie, bez dependencji)
- Chart.js (wykresy)
- Responsive CSS Grid

**W pełnej wersji:**
- React/Vue dla skalowalności
- MongoDB/PostgreSQL baza danych
- Redis dla cache
- node-opcua dla prawdziwych PLC
- Twilio/SendGrid dla SMS/Email

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/status` | Pełny status systemu |
| GET | `/api/machines` | Lista wszystkich maszyn |
| GET | `/api/alarms` | Aktywne alarmy |
| POST | `/api/demo/start` | Start demo scenario |
| POST | `/api/demo/stop` | Stop demo scenario |
| POST | `/api/alarms/:id/acknowledge` | Potwierdź alarm |

## 🔌 Integracje (produkcja)

System może łączyć się z:
- ✅ Siemens S7 (S7-1200, S7-1500)
- ✅ Modbus RTU/TCP
- ✅ Allen-Bradley (EtherNet/IP)
- ✅ Schneider Electric
- ✅ OPC UA (universal)

## 💰 Model Biznesowy

### Program Pilotażowy: **500€**
- 1 miesiąc monitoringu
- Integracja z 5 maszynami
- Podstawowy dashboard
- 100 SMS alarmów
- Wsparcie techniczne

### Subskrypcja: **300€/miesiąc**
- Nieograniczona liczba maszyn (jedna lokalizacja)
- Wszystkie funkcje
- Unlimited alarmy
- 24/7 support
- Każda dodatkowa lokalizacja: +200€/m

### Enterprise: **Wycena indywidualna**
- Multi-location
- Custom integracje
- AI/ML predictive maintenance
- Dedykowany account manager

## 📋 Checklist Przed Prezentacją

- [ ] Test demo 3x (sprawdź czy działa płynnie)
- [ ] Przygotuj backup video (na wypadek problemów z internetem)
- [ ] Zbadaj firmę klienta (jakie maszyny używają?)
- [ ] Przygotuj pytania o pain points
- [ ] Materiały do wysłania po spotkaniu:
  - [ ] PDF z podsumowaniem
  - [ ] Case study
  - [ ] Technical spec
  - [ ] Pricing

## 🎓 Tips dla Prezentacji

1. **Mniej technologii, więcej ROI** - klient chce wiedzieć ile zaoszczędzi
2. **Zadawaj pytania** - "Jakie są wasze największe problemy z przestojami?"
3. **Storytelling** - opowiedz historię, nie listę features
4. **Social proof** - "Podobna firma zredukowała przestoje o 40%"
5. **Call to action** - "Zróbmy pilot za 500€ na 1 miesiąc"

## 🔧 Development

### Struktura projektu:
```
Smart-Factory-Monitor-Demo/
├── server.js           # Backend + WebSocket + PLC Simulator
├── public/
│   └── index.html     # Frontend Dashboard
├── package.json
└── README.md
```

### Dodatkowe funkcje do rozbudowy:
- [ ] Baza danych (MongoDB) dla historii
- [ ] Autentykacja użytkowników
- [ ] Export raportów PDF
- [ ] Integracja prawdziwego PLC przez Modbus
- [ ] Mobile app (React Native)
- [ ] Predictive maintenance (ML)

## 📞 Support

Pytania? Kontakt: [Twój email/telefon]

---

**Made with 💙 for Industry 4.0**

*Demo stworzone do prezentacji B2B - pokazuje wartość systemu IoT dla przemysłu w prosty i efektowny sposób.*
