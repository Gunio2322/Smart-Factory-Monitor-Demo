# 🏭 PLC Dashboard - Mitsubishi FX5U-32 Controller

**Real-time Web Dashboard for Mitsubishi PLC Control via Modbus TCP**

System sterowania i monitoringu sterownika PLC z wykorzystaniem Node.js, React i Modbus TCP.
Projekt edukacyjny pokazujący komunikację SCADA web → PLC.

## 📋 Spis treści

1. [Przegląd projektu](#-przegląd-projektu)
2. [Architektura systemu](#-architektura-systemu)
3. [Wymagania](#-wymagania)
4. [Instalacja](#-instalacja-krok-po-kroku)
5. [Konfiguracja PLC](#-konfiguracja-plc-fx5u-32)
6. [Uruchomienie](#-uruchomienie)
7. [Jak to działa](#-jak-to-działa)
8. [Program PLC (Structured Text)](#-program-plc-structured-text)
9. [API Reference](#-api-reference)
10. [Rozwój projektu](#-rozwój-projektu)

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

### Tryb Development (z Hot Reload)

**Terminal 1 - Backend:**
```bash
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd client
npm start
```

Dashboard otworzy się automatycznie: `http://localhost:3000`

### Tryb Production

**Build frontendu:**
```bash
cd client
npm run build
cd ..
```

**Uruchom serwer:**
```bash
npm start
```

Otwórz przeglądarkę: `http://localhost:3000`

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
