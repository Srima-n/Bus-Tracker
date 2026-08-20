/**
 * Pure JavaScript Version for Instant Node execution without dependencies
 */

const EARTH_RADIUS_METERS = 6371000.0;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function haversineDistance(p1, p2) {
  const dLat = toRadians(p2.lat - p1.lat);
  const dLng = toRadians(p2.lng - p1.lng);
  const lat1 = toRadians(p1.lat);
  const lat2 = toRadians(p2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

function distanceToSegment(p, p1, p2) {
  const latMean = toRadians((p1.lat + p2.lat) / 2);
  const x1 = toRadians(p1.lng) * Math.cos(latMean) * EARTH_RADIUS_METERS;
  const y1 = toRadians(p1.lat) * EARTH_RADIUS_METERS;
  const x2 = toRadians(p2.lng) * Math.cos(latMean) * EARTH_RADIUS_METERS;
  const y2 = toRadians(p2.lat) * EARTH_RADIUS_METERS;
  const xp = toRadians(p.lng) * Math.cos(latMean) * EARTH_RADIUS_METERS;
  const yp = toRadians(p.lat) * EARTH_RADIUS_METERS;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const segmentLengthSq = dx * dx + dy * dy;

  if (segmentLengthSq === 0) {
    return { distance: haversineDistance(p, p1), projection: p1, t: 0 };
  }

  let t = ((xp - x1) * dx + (yp - y1) * dy) / segmentLengthSq;
  t = Math.max(0, Math.min(1, t));

  const projLat = p1.lat + t * (p2.lat - p1.lat);
  const projLng = p1.lng + t * (p2.lng - p1.lng);
  const projection = { lat: projLat, lng: projLng };

  const distance = haversineDistance(p, projection);
  return { distance, projection, t };
}

function findNearestPolylineMatch(point, polyline) {
  let minDistance = Infinity;
  let bestMatch = { nearestPoint: polyline[0], crossTrackDistanceMeters: Infinity, segmentIndex: 0 };

  for (let i = 0; i < polyline.length - 1; i++) {
    const res = distanceToSegment(point, polyline[i], polyline[i + 1]);
    if (res.distance < minDistance) {
      minDistance = res.distance;
      bestMatch = { nearestPoint: res.projection, crossTrackDistanceMeters: res.distance, segmentIndex: i };
    }
  }
  return bestMatch;
}

class RouteConfidenceScorer {
  constructor(routeCoords, stops = []) {
    this.routePolyline = routeCoords.map(([lng, lat]) => ({ lat, lng }));
    this.stops = stops;
    this.weights = { distance: 0.40, speed: 0.25, cellId: 0.20, accel: 0.15 };
  }

  evaluatePing(ping) {
    const point = { lat: ping.latitude, lng: ping.longitude };
    const match = findNearestPolylineMatch(point, this.routePolyline);

    // 1. Distance score
    const dist = match.crossTrackDistanceMeters;
    let distScore = 0;
    if (dist <= 15) distScore = 100;
    else if (dist <= 100) distScore = Math.max(0, 100 * (1 - (dist - 15) / 85));

    // 2. Speed score
    const speed = ping.speed_kmh;
    let speedScore = 0;
    if (speed >= 15 && speed <= 60) speedScore = 100;
    else if (speed >= 5 && speed < 15) speedScore = 70 + (speed - 5) * 3;
    else if (speed > 60 && speed <= 90) speedScore = 100 - (speed - 60) * 2;
    else if (speed < 5) speedScore = 40;

    // 3. Cell ID score
    let cellMatched = false;
    let cellScore = 50;
    if (ping.cell?.identifier && this.stops.length > 0) {
      const knownCells = this.stops.flatMap((s) => s.expected_cell_ids || []);
      if (knownCells.includes(ping.cell.identifier)) {
        cellMatched = true;
        cellScore = 100;
      } else {
        cellScore = 40;
      }
    }

    // 4. Accel variance
    const variance = ping.accel_variance;
    let accelScore = 0;
    if (variance >= 0.1 && variance <= 3.0) accelScore = 100;
    else if (variance > 3.0 && variance <= 6.0) accelScore = 40;
    else if (variance < 0.1) accelScore = 60;

    const total = distScore * this.weights.distance +
                  speedScore * this.weights.speed +
                  cellScore * this.weights.cellId +
                  accelScore * this.weights.accel;

    return {
      totalScore: Math.round(total * 10) / 10,
      isMatched: total >= 65,
      factors: {
        distanceScore: Math.round(distScore),
        speedScore: Math.round(speedScore),
        cellIdScore: Math.round(cellScore),
        accelScore: Math.round(accelScore),
      },
      metrics: {
        crossTrackDistanceMeters: Math.round(dist * 10) / 10,
        observedSpeedKmh: speed,
        accelVariance: variance,
        cellMatched,
      },
    };
  }
}

// Data
const sampleRoute = [
  [82.250000, 17.010000],
  [82.252000, 17.014000],
  [82.255905, 17.019401],
  [82.258000, 17.023000],
  [82.261000, 17.028000],
  [82.265000, 17.035000]
];

const stops = [
  { stop_id: "STOP_02", name: "Junction Central", lat: 17.019401, lng: 82.255905, expected_cell_ids: ["405-854-177-4312907778"] }
];

const scorer = new RouteConfidenceScorer(sampleRoute, stops);

console.log('================================================================');
console.log('🚌 BUS TRACKER MULTI-FACTOR SCORING ENGINE (Track B Demo)');
console.log('================================================================\n');

function runTest(name, ping) {
  const res = scorer.evaluatePing(ping);
  console.log(`📍 Test Case: [${name}]`);
  console.log(`   Confidence Score: ${res.totalScore}% -> ${res.isMatched ? '✅ MATCHED BUS RIDE' : '❌ REJECTED'}`);
  console.log(`   ├── Cross-track Distance: ${res.metrics.crossTrackDistanceMeters}m (Score: ${res.factors.distanceScore}%)`);
  console.log(`   ├── Observed Speed: ${res.metrics.observedSpeedKmh} km/h (Score: ${res.factors.speedScore}%)`);
  console.log(`   ├── Accel Variance: ${res.metrics.accelVariance} (Score: ${res.factors.accelScore}%)`);
  console.log(`   └── Cell Tower Match: ${res.metrics.cellMatched ? 'YES (Jio 5G)' : 'NO'} (Score: ${res.factors.cellIdScore}%)`);
  console.log('----------------------------------------------------------------');
}

runTest('1. Real Transit Ping (Your Recorded 5G Cell + Location + 32 km/h)', {
  latitude: 17.019401,
  longitude: 82.255905,
  speed_kmh: 32.0,
  accel_variance: 0.8731,
  cell: { identifier: '405-854-177-4312907778' }
});

runTest('2. Pedestrian Walking Along Route (Slow Speed + Step Jerkiness)', {
  latitude: 17.019410,
  longitude: 82.255910,
  speed_kmh: 3.5,
  accel_variance: 5.20,
  cell: { identifier: '405-854-177-4312907778' }
});

runTest('3. Vehicle Completely Off Route (Deviated by 650m)', {
  latitude: 17.025000,
  longitude: 82.265000,
  speed_kmh: 40.0,
  accel_variance: 0.90,
  cell: { identifier: '405-854-999-0000000000' }
});
