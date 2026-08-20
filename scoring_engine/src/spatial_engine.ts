/**
 * Spatial Engine: Cross-Track Distance and Polyline Projections
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteSegmentMatch {
  nearestPoint: LatLng;
  crossTrackDistanceMeters: number;
  segmentIndex: number;
  fractionAlongSegment: number;
}

const EARTH_RADIUS_METERS = 6371000.0;

/**
 * Calculates Haversine distance between two coordinates in meters
 */
export function haversineDistance(p1: LatLng, p2: LatLng): number {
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

/**
 * Computes shortest perpendicular distance from a point to a line segment [p1 -> p2] in meters
 */
export function distanceToSegment(p: LatLng, p1: LatLng, p2: LatLng): { distance: number; projection: LatLng; t: number } {
  // Convert spherical coords to equirectangular Cartesian approximation for local segment projection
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
    const dist = haversineDistance(p, p1);
    return { distance: dist, projection: p1, t: 0 };
  }

  // Projection scalar t along segment [0, 1]
  let t = ((xp - x1) * dx + (yp - y1) * dy) / segmentLengthSq;
  t = Math.max(0, Math.min(1, t));

  const projLat = p1.lat + t * (p2.lat - p1.lat);
  const projLng = p1.lng + t * (p2.lng - p1.lng);
  const projection: LatLng = { lat: projLat, lng: projLng };

  const distance = haversineDistance(p, projection);
  return { distance, projection, t };
}

/**
 * Finds shortest distance from a GPS point to an entire polyline
 */
export function findNearestPolylineMatch(point: LatLng, polyline: LatLng[]): RouteSegmentMatch {
  if (polyline.length < 2) {
    throw new Error('Polyline must contain at least 2 points.');
  }

  let minDistance = Infinity;
  let bestMatch: RouteSegmentMatch = {
    nearestPoint: polyline[0],
    crossTrackDistanceMeters: Infinity,
    segmentIndex: 0,
    fractionAlongSegment: 0,
  };

  for (let i = 0; i < polyline.length - 1; i++) {
    const p1 = polyline[i];
    const p2 = polyline[i + 1];
    const res = distanceToSegment(point, p1, p2);

    if (res.distance < minDistance) {
      minDistance = res.distance;
      bestMatch = {
        nearestPoint: res.projection,
        crossTrackDistanceMeters: res.distance,
        segmentIndex: i,
        fractionAlongSegment: res.t,
      };
    }
  }

  return bestMatch;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
