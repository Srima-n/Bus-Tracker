const { evaluateBusConfidence } = require('./engine');

// Mock Bus Route Polyline (Rajamahendravaram Corridor)
const busRoute = [
  { latitude: 17.0005, longitude: 82.2300 },
  { latitude: 17.0050, longitude: 82.2350 },
  { latitude: 17.0100, longitude: 82.2400 },
  { latitude: 17.0150, longitude: 82.2450 },
  { latitude: 17.0200, longitude: 82.2500 }
];

const cellCorridor = ['405-854-177-4312907793', '405-854-177-4312907800'];

// 1. Telemetry from someone on the bus
const onBusPing = {
  timestamp: new Date().toISOString(),
  latitude: 17.0052,
  longitude: 82.2351,
  speed_kmh: 34.5,
  accel_variance: 0.075,
  cell: { identifier: '405-854-177-4312907793' }
};

// 2. Telemetry from someone walking on a side street
const pedestrianPing = {
  timestamp: new Date().toISOString(),
  latitude: 17.0070,
  longitude: 82.2395,
  speed_kmh: 4.8,
  accel_variance: 0.620, // High gait bounce
  cell: { identifier: '405-854-999-1111111111' }
};

// 3. Telemetry from your test at home
const stationaryAtHomePing = {
  timestamp: new Date().toISOString(),
  latitude: 17.0193,
  longitude: 82.2558,
  speed_kmh: 0.6,
  accel_variance: 0.0001,
  cell: { identifier: '405-854-177-4312907793' }
};

console.log('===============================================================');
console.log('🚌 TRACK B SPEC SIMULATION: CONFIDENCE SCORING TEST');
console.log('===============================================================\n');

console.log('=== TEST 1: Passenger On Bus ===');
console.log(evaluateBusConfidence(onBusPing, busRoute, cellCorridor));

console.log('\n=== TEST 2: Pedestrian Walking ===');
console.log(evaluateBusConfidence(pedestrianPing, busRoute, cellCorridor));

console.log('\n=== TEST 3: At Home Stationary ===');
console.log(evaluateBusConfidence(stationaryAtHomePing, busRoute, cellCorridor));
console.log('\n===============================================================');
