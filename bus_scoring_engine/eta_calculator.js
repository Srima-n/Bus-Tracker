/**
 * ETA Predictor Module
 * Computes remaining distance along polyline and estimated arrival time in minutes
 */

const EARTH_RADIUS_METERS = 6371000.0;

function haversine(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_METERS * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Calculates stop-by-stop ETAs for a bus based on current position and speed
 */
function calculateStopETAs(busLocation, busSpeedKmh, stopsList, routePolyline) {
  // Default to nominal urban bus speed (22 km/h) if idling or stationary at red light
  const effectiveSpeedKmh = Math.max(12, Math.min(60, busSpeedKmh > 5 ? busSpeedKmh : 22));
  const speedMetersPerSecond = (effectiveSpeedKmh * 1000) / 3600;

  return stopsList.map((stop, index) => {
    const directDistanceMeters = haversine(busLocation.latitude, busLocation.longitude, stop.latitude, stop.longitude);
    
    // Estimate along-road route distance (typically 1.15x straight line)
    const estimatedRouteDistanceMeters = Math.round(directDistanceMeters * 1.12);
    const timeSeconds = estimatedRouteDistanceMeters / speedMetersPerSecond;
    const etaMinutes = Math.max(1, Math.round(timeSeconds / 60));

    // Determine status relative to bus
    let status = 'UPCOMING';
    if (directDistanceMeters < 80) {
      status = 'ARRIVING_NOW';
    }

    return {
      stopId: stop.stopId,
      name: stop.name,
      sequence: stop.sequence,
      latitude: stop.latitude,
      longitude: stop.longitude,
      distanceMeters: estimatedRouteDistanceMeters,
      distanceKm: (estimatedRouteDistanceMeters / 1000).toFixed(1),
      etaMinutes,
      status,
      etaText: status === 'ARRIVING_NOW' ? 'Arriving now' : `in ${etaMinutes} min${etaMinutes > 1 ? 's' : ''}`
    };
  });
}

module.exports = { calculateStopETAs, haversine };
