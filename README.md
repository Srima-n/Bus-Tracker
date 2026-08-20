# Bus Tracker & Crowdsourced Transit Platform

An end-to-end crowdsourced bus fleet tracking and real-time arrival estimation platform built with **Flutter** (Android native hardware telemetry extraction), **Node.js** (spatial polyline cross-track distance calculations, 4-factor confidence scoring, multi-user quorum buffer, and dynamic stop ETA prediction), and a real-time **Leaflet Web Dashboard**.

---

## 🏗️ Repository Structure

- [bus_tracker_app/](file:///c:/Bharga/bus_tracker_app): Flutter mobile app with native Android telephony (5G NR/LTE CID & dBm), GPS, and inertial sensor telemetry streaming.
- [bus_scoring_engine/](file:///c:/Bharga/bus_scoring_engine): Express/Node.js backend with spatial polyline matching, multi-user quorum buffer, ETA calculator, and SSE live web dashboard.
- [scoring_engine/](file:///c:/Bharga/scoring_engine): TypeScript & Node replay tools and diagnostic test runners.
- [walkthrough.md](file:///c:/Bharga/walkthrough.md): Comprehensive system architecture and validation report.

---

## 🚀 Quick Start

### 1. Ingestion & Scoring Server
```bash
cd bus_scoring_engine
npm install
node server.js
```
*Live dashboard and SSE stream available at `http://localhost:3000`.*

### 2. Mobile App (Driver & Passenger)
```bash
cd bus_tracker_app
flutter pub get
flutter run
```
