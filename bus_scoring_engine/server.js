const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { evaluateBusConfidence } = require('./engine');
const { MultiUserQuorumBuffer } = require('./quorum_buffer');
const { calculateStopETAs } = require('./eta_calculator');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Define Reference Bus Route (Rajamahendravaram Corridor)
const activeRoutePolyline = [
  { latitude: 17.0005, longitude: 82.2300 },
  { latitude: 17.0050, longitude: 82.2350 },
  { latitude: 17.0100, longitude: 82.2400 },
  { latitude: 17.0150, longitude: 82.2450 },
  { latitude: 17.0193, longitude: 82.2558 },
  { latitude: 17.0250, longitude: 82.2600 }
];

// Load Bus Stops
const stopsFilePath = path.join(__dirname, 'data', 'stops.json');
let routeStops = [];
if (fs.existsSync(stopsFilePath)) {
  routeStops = JSON.parse(fs.readFileSync(stopsFilePath, 'utf8'));
}

const corridorCellTowers = [
  '405-854-177-4312907793',
  '405-854-177-4312907778',
  '405-854-177-4312907794',
  '4312907794',
  '4312907793',
  '4312907778'
];

// Initialize In-Memory Quorum Clustering Buffer
const quorumBuffer = new MultiUserQuorumBuffer({
  windowSeconds: 20,
  clusterRadiusMeters: 50,
  minQuorumForHighConfidence: 2
});

let sseClients = [];

// 1. Ingestion Endpoint for Flutter App (Driver / Passenger Broadcaster)
app.post('/api/telemetry', (req, res) => {
  const payload = req.body;
  
  if (!payload || !payload.latitude || !payload.longitude) {
    return res.status(400).json({ error: 'Invalid telemetry payload' });
  }

  // 1. Run Confidence Scoring Engine on individual device
  const evaluation = evaluateBusConfidence(payload, activeRoutePolyline, corridorCellTowers);
  const enrichedPayload = { ...payload, evaluation };

  // 2. Add to Multi-User Quorum Buffer
  quorumBuffer.addPing(enrichedPayload);

  // 3. Recompute Active Fused Bus Fleet
  let activeBuses = quorumBuffer.computeActiveBuses(activeRoutePolyline);

  // 4. Attach Dynamic ETAs to each active bus
  activeBuses = activeBuses.map(bus => {
    const etas = calculateStopETAs(
      { latitude: bus.latitude, longitude: bus.longitude },
      bus.speedKmh,
      routeStops,
      activeRoutePolyline
    );
    return { ...bus, stopETAs: etas };
  });

  console.log(`[${new Date().toLocaleTimeString()}] 📱 Device Ping: Lat ${payload.latitude.toFixed(5)}, Lng ${payload.longitude.toFixed(5)} | Score: ${evaluation.confidenceScore}% | Active Buses: ${activeBuses.length}`);

  // Broadcast fused fleet & ETAs to all connected passenger dashboards
  const broadcastData = {
    latestPing: enrichedPayload,
    activeBuses,
    stops: routeStops
  };

  sseClients.forEach(client => client.res.write(`data: ${JSON.stringify(broadcastData)}\n\n`));

  res.json({ success: true, evaluation, activeBuses });
});

// 2. REST Endpoint: Get Static Stops & Route Metadata
app.get('/api/route-info', (req, res) => {
  res.json({
    routeName: "Rajamahendravaram - Kakinada Express Corridor",
    routePolyline: activeRoutePolyline,
    stops: routeStops
  });
});

// 3. Server-Sent Events (SSE) Stream for Live Passenger & Fleet Dashboard
app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const clientId = Date.now();
  sseClients.push({ id: clientId, res });

  // Send initial state on connection
  let activeBuses = quorumBuffer.computeActiveBuses(activeRoutePolyline);
  activeBuses = activeBuses.map(bus => {
    const etas = calculateStopETAs(
      { latitude: bus.latitude, longitude: bus.longitude },
      bus.speedKmh,
      routeStops,
      activeRoutePolyline
    );
    return { ...bus, stopETAs: etas };
  });

  res.write(`data: ${JSON.stringify({ activeBuses, stops: routeStops })}\n\n`);

  req.on('close', () => {
    sseClients = sseClients.filter(c => c.id !== clientId);
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n===============================================================`);
  console.log(`🚀 Bus Tracking & Passenger ETA Server running at http://localhost:${PORT}`);
  console.log(`🚏 Stop ETA Predictions & Quorum Active on /api/stream`);
  console.log(`===============================================================\n`);
});
