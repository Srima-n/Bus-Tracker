# Bus Tracker & Crowdsourced Transit Platform - Complete Walkthrough

An end-to-end crowdsourced bus fleet tracking and real-time arrival estimation platform built with Flutter (Android native hardware telemetry extraction), Node.js (spatial polyline cross-track distance calculations, 4-factor confidence scoring, multi-user quorum buffer, and dynamic stop ETA prediction), and a real-time Leaflet Web Dashboard.

---

## 🏗️ Architecture Overview

```mermaid
flowchart TD
    subgraph Mobile [📱 Mobile App - Driver & Passenger Modes]
        GPS[GPS Coordinates & Speed]
        Sensors[3-Axis Accel Rolling Variance]
        Cell[Native 5G NR / LTE Cell Tower CID & dBm]
        Logger[Local JSON Log Exporter]
        Stream[Asynchronous HTTP Streamer]
        
        GPS --> Stream
        Sensors --> Stream
        Cell --> Stream
        GPS --> Logger
    end

    subgraph Backend [💻 Node.js Ingestion & Scoring Engine]
        Server[Express Server POST /api/telemetry]
        Scorer[engine.js: 4-Factor Confidence Scoring]
        Quorum[quorum_buffer.js: Spatial Clustering & Polyline Snapping]
        ETA[eta_calculator.js: Dynamic Stop Arrival Predictor]

        Server --> Scorer
        Scorer --> Quorum
        Quorum --> ETA
    end

    subgraph Consumers [👥 Passenger Interfaces]
        Web[🌐 Web Dashboard: http://localhost:3000]
        PassengerApp[📱 Mobile App: Live Passenger Transit Screen]
    end

    Stream -->|5-Second Telemetry Payloads| Server
    ETA -->|SSE Stream /api/stream| Web
    ETA -->|REST Polling /api/route-info| PassengerApp
```

---

## 📦 Implemented Modules & Features

### 1. 📱 Native Device Extractor (Track A)
- **Native Android Telephony Extractor** ([MainActivity.kt](file:///c:/Bharga/bus_tracker_app/android/app/src/main/kotlin/com/bustracker/app/bus_tracker_app/MainActivity.kt) & [telephony_service.dart](file:///c:/Bharga/bus_tracker_app/lib/services/telephony_service.dart)):
  - Extracts active 5G NR, LTE, WCDMA, and GSM Cell Identity (`CID`/`NCI`), Tracking Area Code (`TAC`/`LAC`), MCC, MNC, and signal strength (`dBm`).
- **Kinematics & Inertial Sensor Stream** ([telemetry_collector.dart](file:///c:/Bharga/bus_tracker_app/lib/services/telemetry_collector.dart)):
  - Continuous GPS coordinates, speed in km/h, horizontal accuracy ($\pm X\text{m}$), and rolling 3-second accelerometer variance ($\sigma^2$) to differentiate vehicular rumble from human footsteps.
- **Dual-Mode Mobile Interface**:
  - **Driver/Broadcaster Screen** ([field_logger_screen.dart](file:///c:/Bharga/bus_tracker_app/lib/screens/field_logger_screen.dart)): Start/Stop logging, live diagnostics, one-tap JSON file export & sharing.
  - **Passenger Live View** ([passenger_live_screen.dart](file:///c:/Bharga/bus_tracker_app/lib/screens/passenger_live_screen.dart)): Stop-by-stop arrival forecast countdowns and corridor status.

---

### 2. 🧮 Spatial Polyline & Confidence Scoring Engine (Track B)
- **Cross-Track Distance Calculation** ([engine.js](file:///c:/Bharga/bus_scoring_engine/engine.js)):
  - Orthogonal projection from raw GPS pings to the bus route polyline with sub-meter precision.
- **4-Factor Composite Scoring Formula ($0 - 100\%$)**:
  $$\text{Score} = S_{\text{dist}} (40\%) + S_{\text{speed}} (25\%) + S_{\text{vibration}} (20\%) + S_{\text{cell}} (15\%)$$
- **Multi-User Quorum Buffer & Clustering** ([quorum_buffer.js](file:///c:/Bharga/bus_scoring_engine/quorum_buffer.js)):
  - 20-second sliding time window aggregating multiple passenger devices.
  - Spatial clustering ($< 45\text{m}$) fusing multiple signals into a single virtual bus entity (`BUS_1`).
  - Automatic polyline snapping and quorum confirmation boosts when $\ge 2$ passengers are detected together.

---

### 3. 🚏 Dynamic Stop ETAs & Web Dashboard
- **ETA Prediction Algorithm** ([eta_calculator.js](file:///c:/Bharga/bus_scoring_engine/eta_calculator.js)):
  - Calculates real-time arrival minutes for each stop along the route based on live vehicle speed and along-road route distances.
- **Real-Time Fleet & Passenger Dashboard** ([public/index.html](file:///c:/Bharga/bus_scoring_engine/public/index.html)):
  - Leaflet OpenStreetMap with reference transit corridor, bus stop pins (🚏), live bus markers (🚌), and dynamic arrival timelines via Server-Sent Events (SSE).

---

## 🧪 Validation & Test Results

| Test Scenario | Evaluated Conditions | Confidence Score | Decision |
| :--- | :--- | :---: | :---: |
| **Passenger On Moving Bus** | Cross-track $< 10\text{m}$, Speed $34.5\text{ km/h}$, Vibration $0.075$, 5G Cell Match | **`100%`** | ✅ **VERIFIED ACTIVE BUS** |
| **Pedestrian Walking Nearby** | Cross-track $191.7\text{m}$, Speed $4.8\text{ km/h}$, Gait Vibration $0.620$, Unknown Cell | **`0%`** | ❌ **REJECTED** |
| **Stationary at Home / Bus Stop** | Cross-track $622.2\text{m}$, Speed $0.6\text{ km/h}$, Vibration $0.0001$, Cell Match | **`20%`** | ⏸️ **PROBATION (Stationary)** |
| **Live Device in Transit (Physical Test)** | Cross-track $4.9 - 7.2\text{m}$, Idle Crawl $1.19\text{ km/h}$, Jio 5G NR Cell `4312907793` | **`60 - 69%`** | 🟡 **STATION IDLE / PROBATION** |

---

## 🚀 How to Run the Platform

### 1. Start the Ingestion & Scoring Server
```powershell
cd C:\Bharga\bus_scoring_engine
node server.js
```
*Server and SSE stream start at `http://localhost:3000`.*

### 2. Launch the Web Passenger Dashboard
Open your browser and navigate to:
👉 **[http://localhost:3000](http://localhost:3000)**

### 3. Launch the Mobile App (Driver / Passenger)
```powershell
cd C:\Bharga\bus_tracker_app
flutter run
```
- In **Driver Mode**, tap **"Start Ride"** to stream live telemetry.
- Tap the **Passenger Icon (`👥`)** on the top-right to view the **Live Arrival Forecast**.
