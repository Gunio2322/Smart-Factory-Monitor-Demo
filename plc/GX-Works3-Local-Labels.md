# 📋 Local Label Settings - GX Works3 (FX5U-32)

## 🎯 Konfiguracja zmiennych dla programu DeviceControl.st

### 📥 **WEJŚCIA (INPUTS)**

| Label Name | Device | Data Type | Comment |
|------------|--------|-----------|---------|
| DeviceFeedback | X0 | BOOL | Feedback z urządzenia - potwierdzenie działania (HIGH=działa) |

---

### 📤 **WYJŚCIA (OUTPUTS)**

| Label Name | Device | Data Type | Comment |
|------------|--------|-----------|---------|
| DeviceControl | Y0 | BOOL | Sygnał sterujący urządzeniem (HIGH=START, LOW=STOP) |
| StatusLED | Y1 | BOOL | Dioda/kontrolka potwierdzenia aktywnego stanu |

---

### 💾 **PAMIĘĆ WEWNĘTRZNA (MEMORY)**

| Label Name | Device | Data Type | Comment |
|------------|--------|-----------|---------|
| DeviceRunning | M0 | BOOL | Stan urządzenia (TRUE=działa, FALSE=zatrzymane) |
| StartConfirmed | M1 | BOOL | Potwierdzenie startu - X0 przyszło HIGH |
| WaitingForFeedback | M2 | BOOL | Flaga oczekiwania na potwierdzenie z X0 |
| StartRequest | M10 | BOOL | Żądanie startu z SCADA/Modbus (pisz 1=START) |
| StopRequest | M11 | BOOL | Żądanie stopu z SCADA/Modbus (pisz 1=STOP) |
| FeedbackAlarm | M100 | BOOL | **ALARM**: Brak potwierdzenia z X0 w ciągu 5s |

---

### ⏱️ **TIMERY**

| Label Name | Device | Timer Type | Preset Time | Comment |
|------------|--------|------------|-------------|---------|
| StartTimer | T0 | TON | T#500ms | Opóźnienie startu |
| FeedbackTimeout | T1 | TON | T#5s | Timeout oczekiwania na X0 (max 5 sekund) |

---

## 🔌 **OKABLOWANIE FIZYCZNE**

### Wejścia:
```
X0  ← Przekaźnik/styk zwrotny z urządzenia
      (HIGH gdy urządzenie działa, LOW gdy zatrzymane)
```

### Wyjścia:
```
Y0  → Przekaźnik/stycznik sterujący urządzeniem
      (HIGH uruchamia urządzenie, LOW zatrzymuje)

Y1  → Dioda LED / Lampka sygnalizacyjna
      (Świeci gdy X0=HIGH i urządzenie potwierdzone)
```

---

## 📊 **MAPOWANIE MODBUS TCP**

### Read Coils (FC01) / Write Coils (FC05):
| Modbus Address | Device | R/W | Opis |
|----------------|--------|-----|------|
| 0 | Y0 | R/W | Sterowanie urządzeniem |
| 1 | Y1 | R | Dioda statusu (tylko odczyt z poziomu Modbus) |
| 10 | M10 | W | Request START |
| 11 | M11 | W | Request STOP |

### Read Discrete Inputs (FC02):
| Modbus Address | Device | R/W | Opis |
|----------------|--------|-----|------|
| 0 | X0 | R | Feedback z urządzenia |
| 0* | M0 | R | Stan urządzenia (mapping jako coil) |
| 1* | M1 | R | Potwierdzenie startu |
| 2* | M2 | R | Oczekiwanie na feedback |
| 100* | M100 | R | **ALARM** - brak potwierdzenia |

*Uwaga: M-bity mogą być odczytywane jako Coils lub Discrete Inputs w zależności od konfiguracji Modbus.

---

## 🚀 **SEKWENCJA DZIAŁANIA**

### ✅ PRAWIDŁOWY START:
```
1. Dashboard → M10=1 (Request START)
2. PLC → Y0=HIGH (wysyła sygnał sterujący)
3. Urządzenie → X0=HIGH (potwierdzenie w ciągu 5s)
4. PLC → Y1=HIGH (zapala diodę) ✅
5. M0=TRUE, M1=TRUE (urządzenie działa)
```

### ⚠️ BŁĄD - BRAK POTWIERDZENIA:
```
1. Dashboard → M10=1 (Request START)
2. PLC → Y0=HIGH (wysyła sygnał sterujący)
3. Urządzenie → X0 nie przychodzi (timeout 5s)
4. PLC → Y0=LOW, Y1=LOW (wyłącza)
5. M100=TRUE (ALARM - brak potwierdzenia) ⚠️
```

### 🛑 STOP:
```
1. Dashboard → M11=1 (Request STOP)
2. PLC → Y0=LOW, Y1=LOW
3. M0=FALSE, M1=FALSE, M100=FALSE (reset)
```

---

## 💡 **INSTRUKCJA IMPORTU DO GX WORKS3**

### Krok 1: Otwórz Label Editor
1. W GX Works3 → **Navigation** → **Local Label**
2. Lub: **View** → **Label Editor**

### Krok 2: Dodaj zmienne ręcznie
1. Kliknij **"Add Row"** dla każdej zmiennej
2. Wpisz wartości z powyższych tabel:
   - **Label Name** (np. `DeviceFeedback`)
   - **Device** (np. `X0`)
   - **Data Type** (np. `BOOL`)
   - **Comment** (opis funkcji)

### Krok 3: Import z CSV (opcjonalnie)
1. Zapisz tabelę jako CSV
2. **File** → **Import** → **Label Data**
3. Wybierz plik CSV

### Krok 4: Kompilacja
1. **Build** → **Compile** (Ctrl+F7)
2. Sprawdź **Output Window** pod kątem błędów
3. **Build** → **Rebuild All** (Ctrl+Shift+F7)

### Krok 5: Transfer do PLC
1. **Online** → **Write to PLC**
2. Zaznacz: **Program**, **Parameter**, **Device/Label**
3. Kliknij **Execute**

---

## 🔍 **DIAGNOSTYKA**

### Sprawdzanie zmiennych w czasie rzeczywistym:
1. **Online** → **Monitor** → **Device/Buffer Memory Batch**
2. Dodaj monitorowane urządzenia:
   - `X0` (Feedback)
   - `Y0` (Control)
   - `Y1` (LED)
   - `M0` (Running)
   - `M1` (Confirmed)
   - `M100` (Alarm)

### Wymuszanie wartości (testowanie):
1. Tryb **STOP** na PLC
2. **Device Test** → wybierz urządzenie (np. X0)
3. Ustaw ON/OFF
4. Obserwuj reakcję Y1 i M100

---

## ⚙️ **PARAMETRY MODBUS TCP**

### Konfiguracja w GX Works3:
1. **Navigation** → **Parameter** → **Ethernet/CC IE Control Setting**
2. **Open Setting**:
   - Protocol: **Modbus/TCP Server**
   - Port Number: **502**
   - Unit ID: **1**
3. **Connection Configuration**:
   - Max connections: **8**
   - Communication timeout: **30s**

---

## 📝 **NOTATKI**

- **Y1 (StatusLED)** świeci **tylko** gdy X0=HIGH i urządzenie potwierdzone
- **M100 (FeedbackAlarm)** wymaga resetu przez STOP lub nowy START
- **Timeout 5s** można zmienić w zmiennej `FEEDBACK_TIMEOUT`
- **StartTimer (500ms)** zapobiega zbyt szybkiemu starcie

---

**Wersja:** 1.0  
**Data:** 21.12.2025  
**Plik programu:** `DeviceControl.st`
