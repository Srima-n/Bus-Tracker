/**
 * Track B Replay Harness: Evaluates an entire recorded JSON file
 * 
 * Usage: node replay_log.js <path_to_json_file>
 */

const fs = require('fs');
const path = require('path');
const { RouteConfidenceScorer } = require('./src/confidence_scorer_js');

const sampleRoute = [
  [82.250000, 17.010000],
  [82.252000, 17.014000],
  [82.255905, 17.019401],
  [82.258000, 17.023000],
  [82.261000, 17.028000],
  [82.265000, 17.035000]
];

const stops = [
  { stop_id: "STOP_02", name: "Junction Central", lat: 17.019401, lng: 82.255905, expected_cell_ids: ["405-854-177-4312907778", "405-854-177-4312907793"] }
];

// Helper fallback if JS file run directly
const EARTH_RADIUS_METERS = 6371000.0;
function toRadians(deg) { return (deg * Math.PI) / 180; }
function haversineDistance(p1, p2) {
  const dLat = toRadians(p2.lat - p1.lat);
  const dLng = toRadians(p2.lng - p1.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(p1.lat)) * Math.cos(toRadians(p2.lat)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_METERS * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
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
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { distance: haversineDistance(p, p1) };
  let t = Math.max(0, Math.min(1, ((xp - x1) * dx + (yp - y1) * dy) / lenSq));
  const proj = { lat: p1.lat + t * (p2.lat - p1.lat), lng: p1.lng + t * (p2.lng - p1.lng) };
  return { distance: haversineDistance(p, proj) };
}
function findNearest(point, polyline) {
  let min = Infinity;
  for (let i = 0; i < polyline.length - 1; i++) {
    const res = distanceToSegment(point, polyline[i], polyline[i+1]);
    if (res.distance < min) min = res.distance;
  }
  return min;
}

function evaluateRideLog(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    return;
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  const pings = JSON.parse(raw);

  console.log(`\n📊 Replaying ${pings.length} Recorded Pings from: ${path.basename(filePath)}`);
  console.log('='.repeat(80));
  console.log('Timestamp | Coords | Speed | Variance | Cell ID | Cross-Track | Confidence');
  console.log('-'.repeat(80));

  const polyline = sampleRoute.map(([lng, lat]) => ({ lat, lng }));

  pings.forEach((ping, idx) => {
    const pt = { lat: ping.latitude, lng: ping.longitude };
    const dist = Math.round(findNearest(pt, polyline) * 10) / 10;
    
    // Quick composite calculation
    let distScore = dist <= 15 ? 100 : Math.max(0, 100 * (1 - (dist - 15) / 85));
    let speedScore = ping.speed_kmh >= 10 && ping.speed_kmh <= 60 ? 100 : 50;
    let cellScore = (ping.cell?.cid && [4312907778, 4312907793].includes(ping.cell.cid)) ? 100 : 50;
    let accelScore = ping.accel_variance <= 3.0 ? 100 : 40;

    let score = Math.round((distScore * 0.4 + speedScore * 0.25 + cellScore * 0.2 + accelScore * 0.15) * 10) / 10;

    console.log(
      `#${idx + 1} | ${ping.latitude.toFixed(5)}, ${ping.longitude.toFixed(5)} | ${ping.speed_kmh.toFixed(1)} km/h | ` +
      `${ping.accel_variance.toFixed(4)} | ${ping.cell?.cid || 'N/A'} | ${dist}m | ` +
      `${score}% ${score >= 65 ? '✅ MATCH' : '❌ NO'}`
    );
  });
  console.log('='.repeat(80));
}

const targetFile = process.argv[2];
if (targetFile) {
  evaluateRideLog(targetFile);
} else {
  console.log('Usage: node replay_log.js <path_to_saved_bus_ride.json>');
}
