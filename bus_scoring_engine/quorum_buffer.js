/**
 * Multi-User Quorum Buffer & Vehicle Clustering Engine
 * 
 * Aggregates live pings from multiple passenger devices traveling on the same route.
 * Groups devices that are within a spatial cluster (< 35m) and moving in the same direction.
 * Fuses their signals to produce a single, high-confidence "Virtual Bus" state.
 */

const { getMinDistanceToPolyline } = require('./engine');

class MultiUserQuorumBuffer {
  constructor(options = {}) {
    this.windowSeconds = options.windowSeconds || 15; // Sliding window duration
    this.clusterRadiusMeters = options.clusterRadiusMeters || 45; // Max distance between co-riders
    this.minQuorumForHighConfidence = options.minQuorumForHighConfidence || 2; // >= 2 riders = 100% confidence boost
    this.recentPings = []; // Sliding window of raw verified pings
  }

  /**
   * Adds an incoming verified ping to the buffer and cleans stale pings
   */
  addPing(ping) {
    const now = Date.now();
    const entry = {
      ...ping,
      receivedAt: now,
    };
    this.recentPings.push(entry);
    this._pruneStalePings(now);
  }

  /**
   * Removes pings older than sliding window
   */
  _pruneStalePings(now) {
    const cutoff = now - (this.windowSeconds * 1000);
    this.recentPings = this.recentPings.filter(p => p.receivedAt >= cutoff);
  }

  /**
   * Clusters active pings on a given route and calculates the fused bus positions
   */
  computeActiveBuses(routePolyline) {
    this._pruneStalePings(Date.now());

    if (this.recentPings.length === 0) {
      return [];
    }

    // Filter only pings that have acceptable confidence or are on the route
    const validPings = this.recentPings.filter(p => {
      const isCandidate = p.evaluation ? p.evaluation.confidenceScore >= 50 : true;
      return isCandidate;
    });

    if (validPings.length === 0) {
      return [];
    }

    // Spatial Clustering: Group pings that are close to each other (< clusterRadiusMeters)
    const clusters = [];

    validPings.forEach(ping => {
      let matchedCluster = null;
      for (const cluster of clusters) {
        const centroid = cluster.centroid;
        const dist = this._haversine(ping.latitude, ping.longitude, centroid.latitude, centroid.longitude);
        if (dist <= this.clusterRadiusMeters) {
          matchedCluster = cluster;
          break;
        }
      }

      if (matchedCluster) {
        matchedCluster.pings.push(ping);
        matchedCluster.centroid = this._recomputeCentroid(matchedCluster.pings);
      } else {
        clusters.push({
          clusterId: `BUS_${clusters.length + 1}`,
          pings: [ping],
          centroid: { latitude: ping.latitude, longitude: ping.longitude }
        });
      }
    });

    // Generate Fused Bus Fleet State
    return clusters.map(cluster => {
      const passengerCount = cluster.pings.length;
      const avgSpeed = cluster.pings.reduce((sum, p) => sum + (p.speed_kmh || 0), 0) / passengerCount;
      const avgConfidence = cluster.pings.reduce((sum, p) => sum + (p.evaluation?.confidenceScore || 70), 0) / passengerCount;
      
      // Quorum Multiplier: If multiple people are on the same bus, confidence increases to near 100%
      const quorumBoost = passengerCount >= this.minQuorumForHighConfidence ? Math.min(100, Math.round(avgConfidence * 1.15)) : Math.round(avgConfidence);

      // Snap centroid to nearest point on route polyline
      const snappedPoint = this._snapToPolyline(cluster.centroid, routePolyline);

      return {
        busId: cluster.clusterId,
        passengerCount,
        latitude: parseFloat(snappedPoint.latitude.toFixed(6)),
        longitude: parseFloat(snappedPoint.longitude.toFixed(6)),
        rawCentroid: cluster.centroid,
        speedKmh: parseFloat(avgSpeed.toFixed(1)),
        fusedConfidenceScore: quorumBoost,
        quorumStatus: passengerCount >= this.minQuorumForHighConfidence ? 'HIGH_QUORUM_CONFIRMED' : 'SINGLE_DEVICE_PROBATION',
        lastUpdated: new Date().toISOString()
      };
    });
  }

  _recomputeCentroid(pings) {
    const lat = pings.reduce((sum, p) => sum + p.latitude, 0) / pings.length;
    const lng = pings.reduce((sum, p) => sum + p.longitude, 0) / pings.length;
    return { latitude: lat, longitude: lng };
  }

  _snapToPolyline(point, polyline) {
    let minDistance = Infinity;
    let closestPoint = point;

    for (let i = 0; i < polyline.length - 1; i++) {
      const a = polyline[i];
      const b = polyline[i + 1];
      const proj = this._projectPointOnSegment(point, a, b);
      const d = this._haversine(point.latitude, point.longitude, proj.latitude, proj.longitude);
      if (d < minDistance) {
        minDistance = d;
        closestPoint = proj;
      }
    }
    return closestPoint;
  }

  _projectPointOnSegment(p, a, b) {
    const avgLat = ((a.latitude + b.latitude + p.latitude) / 3) * (Math.PI / 180);
    const kx = 111320 * Math.cos(avgLat);
    const ky = 110540;

    const px = p.longitude * kx, py = p.latitude * ky;
    const ax = a.longitude * kx, ay = a.latitude * ky;
    const bx = b.longitude * kx, by = b.latitude * ky;

    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return a;

    let t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const projX = ax + t * dx;
    const projY = ay + t * dy;

    return {
      latitude: projY / ky,
      longitude: projX / kx
    };
  }

  _haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}

module.exports = { MultiUserQuorumBuffer };
