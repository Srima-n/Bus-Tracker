/**
 * Interactive Demo & Real Log Evaluator
 */

import { RouteConfidenceScorer, TelemetrySample } from './confidence_scorer';
import routeData from './data/sample_route.json';
import stopsData from './data/stops.json';

const coordinates = routeData.features[0].geometry.coordinates as [number, number][];
const scorer = new RouteConfidenceScorer(coordinates, stopsData);

// 1. Synthetic Test 1: Active Bus Ride right on route with 5G cell tower match
const sampleOnBus: TelemetrySample = {
  timestamp: new Date().toISOString(),
  latitude: 17.019401,
  longitude: 82.255905,
  speed_kmh: 32.5,
  accel_variance: 0.8731,
  cell: {
    type: 'NR',
    identifier: '405-854-177-4312907778',
    dbm: -108,
  },
};

// 2. Synthetic Test 2: User Walking parallel to road (Low speed, high step variance)
const sampleWalking: TelemetrySample = {
  timestamp: new Date().toISOString(),
  latitude: 17.019450,
  longitude: 82.255920,
  speed_kmh: 3.2,
  accel_variance: 4.85,
  cell: {
    type: 'NR',
    identifier: '405-854-177-4312907778',
  },
};

// 3. Synthetic Test 3: Vehicle far off-route (Deviated by 400 meters)
const sampleOffRoute: TelemetrySample = {
  timestamp: new Date().toISOString(),
  latitude: 17.022000,
  longitude: 82.262000,
  speed_kmh: 45.0,
  accel_variance: 0.95,
  cell: {
    type: 'LTE',
    identifier: '405-854-999-1111111111',
  },
};

console.log('===============================================================');
console.log('🚌 BUS TRACKER CONFIDENCE SCORING DEMO (Track B)');
console.log('===============================================================\n');

function printResult(name: string, ping: TelemetrySample) {
  const result = scorer.evaluatePing(ping);
  console.log(`📍 Test Case: [${name}]`);
  console.log(`   Total Confidence: ${result.totalScore}% -> ${result.isMatched ? '✅ MATCHED BUS RIDE' : '❌ NOT A MATCH'}`);
  console.log(`   ├── Cross-track Distance: ${result.metrics.crossTrackDistanceMeters}m (Score: ${result.factors.routeDistanceScore}%)`);
  console.log(`   ├── Speed: ${result.metrics.observedSpeedKmh} km/h (Score: ${result.factors.speedScore}%)`);
  console.log(`   ├── Accel Variance: ${result.metrics.accelVariance} (Score: ${result.factors.accelVarianceScore}%)`);
  console.log(`   └── Cell Tower Match: ${result.metrics.cellMatched ? 'YES' : 'NO'} (Score: ${result.factors.cellIdScore}%)`);
  console.log('---------------------------------------------------------------');
}

printResult('Scenario 1: Verified Transit Ping (Your Real Cell ID + Coords)', sampleOnBus);
printResult('Scenario 2: Pedestrian Walking Along Route', sampleWalking);
printResult('Scenario 3: Car driving off-route (Wrong Corridor)', sampleOffRoute);
