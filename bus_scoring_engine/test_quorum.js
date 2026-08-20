/**
 * Multi-User Quorum Simulation Test
 * Simulates 3 different passengers on the SAME bus, plus 1 pedestrian on foot nearby.
 */

const { MultiUserQuorumBuffer } = require('./quorum_buffer');
const { evaluateBusConfidence } = require('./engine');

const activeRoutePolyline = [
  { latitude: 17.0005, longitude: 82.2300 },
  { latitude: 17.0050, longitude: 82.2350 },
  { latitude: 17.0100, longitude: 82.2400 },
  { latitude: 17.0150, longitude: 82.2450 },
  { latitude: 17.0193, longitude: 82.2558 },
  { latitude: 17.0250, longitude: 82.2600 }
];

const corridorCellTowers = ['405-854-177-4312907793'];

const buffer = new MultiUserQuorumBuffer({
  windowSeconds: 20,
  clusterRadiusMeters: 45,
  minQuorumForHighConfidence: 2
});

console.log('===============================================================');
console.log('🚌 MULTI-USER QUORUM & CLUSTERING TEST');
console.log('===============================================================\n');

// Passenger 1 on Bus (Front Seat)
const rider1 = {
  deviceId: 'DEV_01',
  latitude: 17.0100,
  longitude: 82.2401,
  speed_kmh: 36.2,
  accel_variance: 0.08,
  cell: { identifier: '405-854-177-4312907793' }
};

// Passenger 2 on Same Bus (Back Seat - ~12 meters away)
const rider2 = {
  deviceId: 'DEV_02',
  latitude: 17.0101,
  longitude: 82.2402,
  speed_kmh: 36.0,
  accel_variance: 0.11,
  cell: { identifier: '405-854-177-4312907793' }
};

// Pedestrian on Side Footpath (Walking)
const pedestrian = {
  deviceId: 'DEV_WALKER',
  latitude: 17.0120,
  longitude: 82.2420,
  speed_kmh: 4.2,
  accel_variance: 0.65,
  cell: { identifier: '405-854-999-0000000000' }
};

// Evaluate and add to quorum
[rider1, rider2, pedestrian].forEach(dev => {
  const evaluation = evaluateBusConfidence(dev, activeRoutePolyline, corridorCellTowers);
  buffer.addPing({ ...dev, evaluation });
});

const activeFleet = buffer.computeActiveBuses(activeRoutePolyline);

console.log(`📊 Ingested 3 device streams (2 Riders on Bus, 1 Pedestrian).`);
console.log(`🚍 Detected Fused Bus Fleet: ${activeFleet.length} Virtual Bus(es)\n`);

activeFleet.forEach(bus => {
  console.log(`📍 [${bus.busId}] -> Status: ${bus.quorumStatus}`);
  console.log(`   ├── Clustered Passengers: ${bus.passengerCount} Rider(s)`);
  console.log(`   ├── Average Speed: ${bus.speedKmh} km/h`);
  console.log(`   ├── Fused Confidence: ${bus.fusedConfidenceScore}%`);
  console.log(`   └── Snapped Bus Coords: ${bus.latitude}, ${bus.longitude}`);
});

console.log('\n===============================================================');
