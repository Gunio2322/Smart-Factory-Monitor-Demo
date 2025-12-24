# 🚀 Development vs Production - Deployment Guide

## 📦 Struktura projektu

```
Smart-Factory-Monitor-Demo/
├── server.js              # Backend Node.js (Express + Modbus + WebSocket)
├── client/                # Frontend React
│   ├── src/              # React source code
│   ├── public/           # Static assets
│   ├── build/            # Production build (po npm run build)
│   └── package.json      # React dependencies
├── package.json          # Backend dependencies
└── .env                  # Configuration
```

---

## 🔧 Dwa tryby pracy

### **Mode 1: Development (Hot Reload)** 🔥

**Dla developmentu z hot reload:**

```bash
# Terminal 1: Backend
node server.js

# Terminal 2: Frontend (webpack-dev-server)
cd client
npm start
```

**Co się dzieje:**
- Backend działa na `localhost:3000` (API + WebSocket)
- Frontend ma własny webpack-dev-server
- Hot reload - zmiany w React od razu widoczne
- ⚠️ Komunikat "not optimized" to normalne w dev mode

**Kiedy używać:**
- ✅ Podczas rozwijania aplikacji
- ✅ Testowanie zmian w React
- ✅ Debug frontend

---

### **Mode 2: Production (Optimized Build)** ⚡

**Dla wdrożenia/produkcji:**

```bash
# 1. Zbuduj frontend (raz, lub gdy zmienisz React)
npm run build

# 2. Uruchom tylko backend (serwuje zbudowany frontend)
node server.js
```

**Co się dzieje:**
- `npm run build` tworzy `client/build/` z zoptymalizowanymi plikami
- Backend serwuje statyczne pliki z `client/build/`
- Wszystko na jednym porcie: `localhost:3000`
- Minifikacja, tree shaking, code splitting
- **Brak komunikatu webpack**

**Kiedy używać:**
- ✅ Deployment na serwer produkcyjny
- ✅ Testowanie finalnej wersji
- ✅ Gdy nie potrzebujesz hot reload

---

## 📋 Krok po kroku - Production Build

### Krok 1: Zbuduj frontend
```bash
cd /home/onion/VSCODE/Smart-Factory-Monitor-Demo
npm run build
```

**Output:**
```
> cd client && npm run build

Creating an optimized production build...
Compiled successfully!

File sizes after gzip:
  48.2 kB  build/static/js/main.abc123.js
  1.8 kB   build/static/css/main.def456.css

The build folder is ready to be deployed.
```

### Krok 2: Sprawdź build
```bash
ls -lh client/build/
```

Powinieneś zobaczyć:
```
index.html
static/
  js/
  css/
manifest.json
robots.txt
```

### Krok 3: Uruchom backend (serwuje build)
```bash
node server.js
```

### Krok 4: Otwórz przeglądarkę
```
http://localhost:3000
```

**Sprawdź w DevTools:**
- Network tab → JS files powinny być zminifikowane
- Brak webpack-dev-server komunikatów
- Szybsze ładowanie

---

## ⚙️ Konfiguracja serwera (server.js)

**Już poprawione:**
```javascript
// Serwuj statyczne pliki z production build
app.use(express.static('client/build'));

// Serve React app (SPA routing)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/build/index.html'));
});
```

---

## 🔄 Workflow

### Development Workflow:
```bash
# Start raz
node server.js         # Terminal 1
cd client && npm start # Terminal 2

# Pracujesz z hot reload...
# Zmiany w React → automatycznie odświeża
# Zmiany w server.js → restart node server.js
```

### Production Deployment:
```bash
# Build frontend (po każdej zmianie React)
npm run build

# Deploy (skopiuj te pliki na serwer):
- server.js
- client/build/
- node_modules/ (lub uruchom npm install na serwerze)
- .env
- package.json

# Uruchom na serwerze
node server.js
```

---

## 🐳 Docker Deployment (opcjonalnie)

Możesz utworzyć `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install backend dependencies
COPY package*.json ./
RUN npm install --production

# Install client dependencies and build
COPY client/package*.json ./client/
RUN cd client && npm install

# Copy source
COPY . .

# Build React app
RUN npm run build

# Expose port
EXPOSE 3000

# Start server
CMD ["node", "server.js"]
```

Build & Run:
```bash
docker build -t plc-dashboard .
docker run -p 3000:3000 --env-file .env plc-dashboard
```

---

## 🚀 PM2 Deployment (Production Process Manager)

```bash
# Install PM2
npm install -g pm2

# Start server with PM2
pm2 start server.js --name plc-dashboard

# Auto-restart on reboot
pm2 startup
pm2 save

# Monitor
pm2 monit

# Logs
pm2 logs plc-dashboard

# Restart after changes
npm run build
pm2 restart plc-dashboard
```

---

## 📊 Performance Comparison

| Aspect | Development | Production |
|--------|------------|------------|
| **Bundle size** | ~2-3 MB | ~50-100 KB (gzipped) |
| **Load time** | 2-3s | <500ms |
| **Hot reload** | ✅ Yes | ❌ No |
| **Source maps** | ✅ Yes | ❌ No (optional) |
| **Minification** | ❌ No | ✅ Yes |
| **Tree shaking** | ❌ No | ✅ Yes |
| **Code splitting** | ❌ No | ✅ Yes |

---

## ✅ Checklist przed deployment

- [ ] Zbuduj frontend: `npm run build`
- [ ] Sprawdź `client/build/` istnieje
- [ ] Skonfiguruj `.env` z produkcyjnymi wartościami
- [ ] Test lokalnie: `node server.js` → otwórz `localhost:3000`
- [ ] Sprawdź logi: brak błędów webpack
- [ ] Test API: `curl localhost:3000/api/health`
- [ ] Test PLC connection
- [ ] Ustaw NODE_ENV=production (opcjonalnie)
- [ ] Skonfiguruj reverse proxy (nginx/Apache) jeśli potrzeba
- [ ] Ustaw firewall rules (port 3000, 502)

---

## 🔍 Troubleshooting

### "Cannot GET /" po production build

**Problem:** `client/build/` nie istnieje

**Rozwiązanie:**
```bash
npm run build
node server.js
```

### Stare pliki JavaScript cache

**Problem:** Przeglądarka cache

**Rozwiązanie:**
- Ctrl+Shift+R (hard refresh)
- Lub dodaj cache busting w `client/public/index.html`

### Build fails

**Problem:** Błędy w React code

**Rozwiązanie:**
```bash
cd client
npm run build  # Zobacz dokładne błędy
```

---

## 💡 Best Practices

1. **Development:** Używaj webpack-dev-server (hot reload)
2. **Production:** Zawsze build przed deployment
3. **CI/CD:** Automatyzuj `npm run build` w pipeline
4. **Versioning:** Zmień `version` w `package.json` po buildzie
5. **Monitoring:** Użyj PM2 lub systemd na produkcji
6. **Reverse Proxy:** Nginx przed Node.js (SSL, load balancing)

---

## 🎯 Twoja sytuacja

**Obecnie:**
- ✅ Development mode - komunikat webpack to normalne
- ✅ Backend działa na port 3000
- ✅ PLC auto-reconnect zaimplementowany

**Jeśli chcesz production build:**
```bash
npm run build
node server.js
```

**Jeśli chcesz zostać w dev mode:**
- Zostaw jak jest, wszystko działa poprawnie
- Komunikat webpack możesz zignorować

---

## 📚 Komendy szybkie

```bash
# Development
node server.js              # Backend only
cd client && npm start      # Frontend dev server

# Production
npm run build               # Build frontend
node server.js              # Serve everything

# Check build
ls -lh client/build/

# Production with PM2
pm2 start server.js --name plc-dashboard
pm2 logs plc-dashboard

# Docker
docker build -t plc-dashboard .
docker run -p 3000:3000 --env-file .env plc-dashboard
```
