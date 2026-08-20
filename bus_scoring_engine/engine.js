/**
 * Calculates the perpendicular distance (in meters) from a point P to a line segment AB.
 */
function pointToSegmentDistance(p, a, b) {
  // Convert lat/lng to projected flat Euclidean coordinates for local sub-kilometer precision
  const avgLat = ((a.latitude + b.latitude + p.latitude) / 3) * (Math.PI / 180);
  const kx = 111320 * Math.cos(avgLat);
  const ky = 110540;

  const px = p.longitude * kx;
  const py = p.latitude * ky;
  const ax = a.longitude * kx;
  const ay = a.latitude * ky;
  const bx = b.longitude * kx;
  const by = b.latitude * ky;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.sqrt((px - ax) ** 2 + (py - ay) ** 2);
  }

  // Projection scalar t on segment AB
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t)); // Clamp to segment

  const projX = ax + t * dx;
  const projY = ay + t * dy;

  const distMeters = Math.sqrt((px - projX) ** 2 + (py - projY) ** 2);
  return distMeters;
}

/**
 * Finds the minimum orthogonal distance from point P to an entire polyline.
 */
function getMinDistanceToPolyline(point, polyline) {
  let minDistance = Infinity;

  for (let i = 0; i < polyline.length - 1; i++) {
    const d = pointToSegmentDistance(point, polyline[i], polyline[i + 1]);
    if (d < minDistance) {
      minDistance = d;
    }
  }
  return minDistance;
}

/**
 * Core Scoring Function
 */
function evaluateBusConfidence(payload, routePolyline, routeCellCorridor = []) {
  let score = 0;
  const breakdown = {};

  // 1. Spatial Route Adherence (Max 40 pts)
  const distToRouteM = getMinDistanceToPolyline(
    { latitude: payload.latitude, longitude: payload.longitude },
    routePolyline
  );

  if (distToRouteM <= 25) {
    score += 40;
    breakdown.routeDistance = 40;
  } else if (distToRouteM <= 80) {
    const partial = 40 * (1 - (distToRouteM - 25) / 55);
    score += partial;
    breakdown.routeDistance = Math.round(partial);
  } else {
    breakdown.routeDistance = 0;
  }

  // 2. Speed Consistency (Max 25 pts)
  if (payload.speed_kmh >= 15 && payload.speed_kmh <= 75) {
    score += 25;
    breakdown.speed = 25;
  } else if (payload.speed_kmh > 5 && payload.speed_kmh < 15) {
    score += 15; // Slow traffic / heavy crawl
    breakdown.speed = 15;
  } else {
    breakdown.speed = 0; // Stationary or unrealistically fast
  }

  // 3. Accelerometer Vibration Variance (Max 20 pts)
  if (payload.accel_variance >= 0.02 && payload.accel_variance <= 0.25) {
    score += 20; // Classic vehicular road rumble
    breakdown.vibration = 20;
  } else if (payload.accel_variance < 0.02) {
    score += 5; // Stationary idling
    breakdown.vibration = 5;
  } else {
    score += 0; // > 0.3 indicates human walking or jogging
    breakdown.vibration = 0;
  }

  // 4. Cell Tower Corridor Match (Max 15 pts)
  if (payload.cell) {
    const cellIdStr = payload.cell.identifier;
    const cidStr = payload.cell.cid ? String(payload.cell.cid) : null;
    const isMatched = routeCellCorridor.some(t => t === cellIdStr || (cidStr && t.includes(cidStr)));
    if (isMatched) {
      score += 15;
      breakdown.cellTower = 15;
    } else {
      breakdown.cellTower = 0;
    }
  } else {
    breakdown.cellTower = 0;
  }

  const finalScore = Math.min(100, Math.round(score));
  const isOnBus = finalScore >= 65;

  return {
    timestamp: payload.timestamp,
    distanceToRouteMeters: parseFloat(distToRouteM.toFixed(1)),
    confidenceScore: finalScore,
    isOnBus,
    breakdown,
  };
}

module.exports = { evaluateBusConfidence, getMinDistanceToPolyline };
