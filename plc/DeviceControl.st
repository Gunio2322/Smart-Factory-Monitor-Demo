PROGRAM DeviceControl
(*
    Program sterowania urządzeniem dla Mitsubishi FX5U-32
    Autor: PLC Dashboard Project
    Data: 2025-12-01
    
    Opis:
    Program obsługuje start/stop urządzenia z wykorzystaniem:
    - Y0: Wyjście sterujące (cewka)
    - X0: Wejście feedback z urządzenia
    - M0: Bit pamięci - stan urządzenia
    - M10: Bit pamięci - request start z SCADA
    - M11: Bit pamięci - request stop z SCADA
*)

VAR
    // Wejścia fizyczne
    DeviceFeedback : BOOL;          // X0 - Feedback z urządzenia (HIGH = działa)
    
    // Wyjścia fizyczne  
    DeviceControl : BOOL;           // Y0 - Sterowanie urządzeniem (HIGH = start)
    StatusLED : BOOL;               // Y1 - Dioda potwierdzenia aktywnego stanu
    
    // Pamięć wewnętrzna
    DeviceRunning : BOOL;           // M0 - Stan urządzenia
    StartRequest : BOOL;            // M10 - Żądanie startu (z SCADA/Modbus)
    StopRequest : BOOL;             // M11 - Żądanie stopu (z SCADA/Modbus)
    FeedbackAlarm : BOOL;           // M100 - Alarm: brak potwierdzenia z X0
    
    // Timery i pomocnicze
    StartTimer : TON;               // Timer opóźnienia startu
    FeedbackTimeout : TON;          // Timer timeout feedback
    StartConfirmed : BOOL;          // M1 - Potwierdzenie startu przez X0
    WaitingForFeedback : BOOL;      // M2 - Flaga oczekiwania na X0
    
    // Stałe czasowe
    START_DELAY : TIME := T#500ms;  // Opóźnienie startu
    FEEDBACK_TIMEOUT : TIME := T#5s; // Timeout na feedback (max czas oczekiwania na X0)
END_VAR

// ============================================================================
// MAPOWANIE ADRESÓW FIZYCZNYCH
// ============================================================================
// Przypisanie zmiennych do rzeczywistych adresów I/O
DeviceFeedback := X0;               // Odczyt wejścia X0
Y0 := DeviceControl;                // Zapis na wyjście Y0 (sterowanie)
Y1 := StatusLED;                    // Zapis na wyjście Y1 (dioda/kontrolka)

// Odczyt żądań z Modbus (mapowane na M10, M11)
StartRequest := M10;
StopRequest := M11;

// ============================================================================
// LOGIKA GŁÓWNA - START/STOP Z OCZEKIWANIEM NA POTWIERDZENIE
// ============================================================================

// --- LOGIKA STOP ---
// Priorytet ma zawsze STOP - natychmiastowe zatrzymanie
IF StopRequest THEN
    DeviceRunning := FALSE;
    DeviceControl := FALSE;
    StatusLED := FALSE;             // Zgaś diodę
    StartConfirmed := FALSE;
    WaitingForFeedback := FALSE;
    FeedbackAlarm := FALSE;         // Skasuj alarm
    M11 := FALSE;                   // Reset request stop
    FeedbackTimeout(IN := FALSE);   // Reset timera timeout
END_IF;

// --- LOGIKA START ---
// Start tylko gdy nie ma żądania stopu i urządzenie nie działa
IF StartRequest AND NOT DeviceRunning AND NOT StopRequest THEN
    // Uruchom timer opóźnienia startu
    StartTimer(IN := TRUE, PT := START_DELAY);
    
    // Po upływie czasu opóźnienia
    IF StartTimer.Q THEN
        DeviceControl := TRUE;          // Ustaw Y0 na HIGH (wyślij sygnał START)
        WaitingForFeedback := TRUE;     // Rozpocznij oczekiwanie na X0
        M10 := FALSE;                   // Reset request start
        StartTimer(IN := FALSE);        // Reset timera
    END_IF;
ELSE
    StartTimer(IN := FALSE);
END_IF;

// ============================================================================
// OCZEKIWANIE NA POTWIERDZENIE Z X0
// ============================================================================

// Jeśli wysłano sygnał START (Y0=HIGH) i czekamy na feedback z X0
IF WaitingForFeedback THEN
    // Uruchom timer timeout - maksymalny czas oczekiwania na X0
    FeedbackTimeout(IN := TRUE, PT := FEEDBACK_TIMEOUT);
    
    // SUKCES: X0 przyszło HIGH - urządzenie potwierdza działanie
    IF DeviceFeedback THEN
        DeviceRunning := TRUE;          // Ustaw stan działania
        StartConfirmed := TRUE;         // Potwierdź start (M1)
        StatusLED := TRUE;              // Zapal diodę/kontrolkę (Y1)
        WaitingForFeedback := FALSE;    // Zakończ oczekiwanie
        FeedbackAlarm := FALSE;         // Skasuj ewentualny alarm
        FeedbackTimeout(IN := FALSE);   // Reset timera
    END_IF;
    
    // BŁĄD: Timeout - X0 nie przyszło w wymaganym czasie
    IF FeedbackTimeout.Q THEN
        DeviceControl := FALSE;         // Wyłącz Y0
        StatusLED := FALSE;             // Zgaś diodę
        WaitingForFeedback := FALSE;    // Zakończ oczekiwanie
        FeedbackAlarm := TRUE;          // Ustaw ALARM (M100)
        FeedbackTimeout(IN := FALSE);   // Reset timera
        // Brak potwierdzenia - urządzenie nie odpowiada!
    END_IF;
// ============================================================================
// MONITOROWANIE STANU DZIAŁANIA
// ============================================================================

// Jeśli urządzenie już działa (StartConfirmed = TRUE)
IF DeviceRunning AND StartConfirmed THEN
    // Sprawdzaj czy X0 nadal jest HIGH
    IF DeviceFeedback THEN
        StatusLED := TRUE;          // Dioda świeci - wszystko OK
        FeedbackAlarm := FALSE;     // Brak alarmu
    ELSE
        // X0 przestało być HIGH - urządzenie się zatrzymało
        DeviceRunning := FALSE;
        DeviceControl := FALSE;     // Wyłącz Y0
        StatusLED := FALSE;         // Zgaś diodę
        StartConfirmed := FALSE;
        FeedbackAlarm := TRUE;      // Alarm: niespodziewane zatrzymanie
    END_IF;
END_IF;

// ============================================================================
// ZAPISY DO PAMIĘCI (dla odczytu przez SCADA)
// ============================================================================
M0 := DeviceRunning;                // Stan urządzenia dostępny przez Modbus
M1 := StartConfirmed;               // Potwierdzenie startu
M2 := WaitingForFeedback;           // Flaga oczekiwania
M100 := FeedbackAlarm;              // Alarm braku potwierdzenia

END_PROGRAM
(*
    ============================================================================
    MAPOWANIE MODBUS DLA DASHBOARDU
    ============================================================================
    
    COILS (Read/Write) - Sterowanie:
    ├─ Coil 0 (Y0)      → Wyjście sterujące urządzeniem (START)
    ├─ Coil 1 (Y1)      → Dioda/kontrolka potwierdzenia aktywnego stanu
    ├─ Coil 10 (M10)    → Request START (pisz 1 aby wystartować)
    └─ Coil 11 (M11)    → Request STOP (pisz 1 aby zatrzymać)
    
    DISCRETE INPUTS (Read Only) - Status:
    ├─ Input 0 (X0)     → Feedback z urządzenia (1=działa, 0=zatrzymane)
    ├─ Input 1 (M0)     → Stan wewnętrzny urządzenia
    ├─ Input 2 (M1)     → Potwierdzenie startu (X0 przyszło)
    ├─ Input 3 (M2)     → Flaga oczekiwania na feedback
    └─ Input 100 (M100) → ALARM: Brak potwierdzenia z X0
    
    ============================================================================
    LOGIKA DZIAŁANIA (NOWA)
    ============================================================================
    
    SEKWENCJA STARTU:
    1. Dashboard wysyła M10=1 (Request START)
    2. PLC ustawia Y0=HIGH (wysyła sygnał sterujący)
    3. PLC czeka max 5s na X0=HIGH (potwierdzenie z urządzenia)
    4a. SUKCES: X0=HIGH
        → M0=TRUE (DeviceRunning)
        → M1=TRUE (StartConfirmed)
        → Y1=HIGH (Zapala diodę/kontrolkę) ✅
    4b. BŁĄD: X0 nie przychodzi w ciągu 5s
        → Y0=LOW (Wyłącza sygnał)
        → Y1=LOW (Dioda zgaszona)
        → M100=TRUE (ALARM - brak potwierdzenia) ⚠️
    
    MONITOROWANIE:
    - Jeśli urządzenie działa (M0=TRUE) i nagle X0=LOW
      → Automatyczne zatrzymanie + M100=ALARM
    
    SEKWENCJA STOPU:
    1. Dashboard wysyła M11=1 (Request STOP)
    2. PLC ustawia Y0=LOW, Y1=LOW
    3. M0=FALSE, M1=FALSE, M100=FALSE (reset wszystkich flag)
    
    ============================================================================
    KONFIGURACJA FX5U-32 MODBUS TCP
    ============================================================================
    
    1. W GX Works3 włącz Modbus TCP:
       - Parameter → Module Parameter → Ethernet Port
       - Protocol: Modbus/TCP
       - Port Number: 502
       - Unit ID: 1
    
    2. Mapowanie adresów:
       Device Type    | Start Address | Modbus Function
       ---------------|---------------|------------------
       X (Input)      | 0             | FC02 (Read Discrete Inputs)
       Y (Output)     | 0             | FC01/05/15 (Read/Write Coils)
       M (Memory)     | 0             | FC01/05/15 (Read/Write Coils)
       D (Data Reg)   | 0             | FC03/04/06/16 (Read/Write Registers)
    
    3. Dashboard używa:
       - writeCoil(0, true/false)           → Sterowanie Y0
       - readDiscreteInputs(0, 1)          → Odczyt X0
       - readCoils(100, 1)                 → Odczyt M100 (alarm)
    
    4. NOWOŚĆ - Wyjścia do podłączenia:
       Y0  → Przekaźnik/stycznik urządzenia (sterowanie)
       Y1  → Dioda LED / Lampka sygnalizacyjna (potwierdzenie)
    
    ============================================================================
*)
