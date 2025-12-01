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
    
    // Pamięć wewnętrzna
    DeviceRunning : BOOL;           // M0 - Stan urządzenia
    StartRequest : BOOL;            // M10 - Żądanie startu (z SCADA/Modbus)
    StopRequest : BOOL;             // M11 - Żądanie stopu (z SCADA/Modbus)
    
    // Timery i pomocnicze
    StartTimer : TON;               // Timer opóźnienia startu
    FeedbackTimeout : TON;          // Timer timeout feedback
    StartConfirmed : BOOL;          // Potwierdzenie startu
    
    // Stałe czasowe
    START_DELAY : TIME := T#500ms;  // Opóźnienie startu
    FEEDBACK_TIMEOUT : TIME := T#5s; // Timeout na feedback
END_VAR

// ============================================================================
// MAPOWANIE ADRESÓW FIZYCZNYCH
// ============================================================================
// Przypisanie zmiennych do rzeczywistych adresów I/O
DeviceFeedback := X0;               // Odczyt wejścia X0
DeviceControl := Y0;                // Zapis na wyjście Y0

// Odczyt żądań z Modbus (mapowane na M10, M11)
StartRequest := M10;
StopRequest := M11;

// ============================================================================
// LOGIKA GŁÓWNA - START/STOP
// ============================================================================

// --- LOGIKA STOP ---
// Priorytet ma zawsze STOP - natychmiastowe zatrzymanie
IF StopRequest THEN
    DeviceRunning := FALSE;
    DeviceControl := FALSE;
    StartConfirmed := FALSE;
    M11 := FALSE;                   // Reset request stop
END_IF;

// --- LOGIKA START ---
// Start tylko gdy nie ma żądania stopu
IF StartRequest AND NOT DeviceRunning AND NOT StopRequest THEN
    // Uruchom timer opóźnienia startu
    StartTimer(IN := TRUE, PT := START_DELAY);
    
    // Po upływie czasu opóźnienia
    IF StartTimer.Q THEN
        DeviceControl := TRUE;      // Ustaw Y0 na HIGH
        DeviceRunning := TRUE;
        M10 := FALSE;               // Reset request start
        StartTimer(IN := FALSE);    // Reset timera
    END_IF;
ELSE
    StartTimer(IN := FALSE);
END_IF;

// ============================================================================
// MONITOROWANIE FEEDBACK
// ============================================================================

// Sprawdzenie czy urządzenie rzeczywiście startowało
IF DeviceRunning THEN
    // Uruchom timer timeout
    FeedbackTimeout(IN := NOT DeviceFeedback, PT := FEEDBACK_TIMEOUT);
    
    // Jeśli X0 = HIGH, urządzenie potwierdza działanie
    IF DeviceFeedback THEN
        StartConfirmed := TRUE;
        FeedbackTimeout(IN := FALSE);
    END_IF;
    
    // Timeout - urządzenie nie odpowiada
    IF FeedbackTimeout.Q THEN
        DeviceRunning := FALSE;
        DeviceControl := FALSE;     // Wyłącz Y0
        StartConfirmed := FALSE;
        // Tu można dodać alarm M100 := TRUE;
    END_IF;
    
    // Jeśli urządzenie przestało działać (X0 = LOW)
    IF StartConfirmed AND NOT DeviceFeedback THEN
        DeviceRunning := FALSE;
        DeviceControl := FALSE;
        StartConfirmed := FALSE;
    END_IF;
ELSE
    FeedbackTimeout(IN := FALSE);
END_IF;

// ============================================================================
// ZAPISY DO PAMIĘCI (dla odczytu przez SCADA)
// ============================================================================
M0 := DeviceRunning;                // Stan urządzenia dostępny przez Modbus
Y0 := DeviceControl;                // Wyjście sterujące

END_PROGRAM


(*
    ============================================================================
    MAPOWANIE MODBUS DLA DASHBOARDU
    ============================================================================
    
    COILS (Read/Write) - Sterowanie:
    ├─ Coil 0 (Y0)      → Wyjście sterujące urządzeniem
    ├─ Coil 10 (M10)    → Request START (pisz 1 aby wystartować)
    └─ Coil 11 (M11)    → Request STOP (pisz 1 aby zatrzymać)
    
    DISCRETE INPUTS (Read Only) - Status:
    ├─ Input 0 (X0)     → Feedback z urządzenia (1=działa, 0=zatrzymane)
    └─ Input 1 (M0)     → Stan wewnętrzny urządzenia
    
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
    
    3. Adresowanie:
       X0  → Discrete Input 0
       Y0  → Coil 0
       M0  → Coil 8192 (lub 0 w zależności od offsetu)
       M10 → Coil 8202
    
    4. Dashboard używa:
       - writeCoil(0, true/false)           → Sterowanie Y0
       - readDiscreteInputs(0, 1)          → Odczyt X0
    
    ============================================================================
*)
