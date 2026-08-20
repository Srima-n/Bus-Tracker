/**
 * Confidence Scoring Model
 * Evaluates whether an incoming telemetry stream represents an active bus ride.
 */

import { LatLng, findNearestPolylineMatch } from './spatial_engine';

export interface TelemetrySample {
  timestamp: string;
  latitude: number;
  longitude: number;
  speed_kmh: number;
  altitude?: number;
  accuracy?: number;
  accel_variance: number;
  cell?: {
    type: string;
    mcc?: number;
    mnc?: number;
    lac?: number;
    cid?: number;
    dbm?: number;
    identifier?: string;
  };
}

export interface StopGroundTruth {
  stop_id: string;
  name: string;
  sequence: number;
  lat: number;
  lng: number;
  expected_cell_ids?: string[];
}

export interface ConfidenceScoreBreakdown {
  totalScore: number; // 0 - 100
  isMatched: boolean; // Threshold (e.g. >= 60)
  factors: {
    routeDistanceScore: number; // 0 - 100
    speedScore: number;         // 0 - 100
    cellIdScore: number;        // 0 - 100
    accelVarianceScore: number; // 0 - 100
  };
  metrics: {
    crossTrackDistanceMeters: number;
    observedSpeedKmh: number;
    accelVariance: number;
    cellMatched: boolean;
  };
}

export class RouteConfidenceScorer {
  private routePolyline: LatLng[];
  private stops: StopGroundTruth[];

  // Configurable weights (Sum = 1.0)
  private weights = {
    distance: 0.40, // 40% weight on spatial alignment
    speed: 0.25,    // 25% weight on vehicle kinematics
    cellId: 0.20,   // 20% weight on cellular tower confirmation
    accel: 0.15,    // 15% weight on road vibration profile
  };

  constructor(routeCoords: [number, number][], stops: StopGroundTruth[] = []) {
    // GeoJSON is [longitude, latitude], convert to {lat, lng}
    this.routePolyline = routeCoords.map(([lng, lat]) => ({ lat, lng }));
    this.stops = stops;
  }

  public evaluatePing(ping: TelemetrySample): ConfidenceScoreBreakdown {
    const point: LatLng = { lat: ping.latitude, lng: ping.longitude };
    const match = findNearestPolylineMatch(point, this.routePolyline);

    // 1. Route Distance Score (Max at <= 15m, 0 at >= 100m)
    const dist = match.crossTrackDistanceMeters;
    let distScore = 0;
    if (dist <= 15) {
      distScore = 100;
    } else if (dist <= 100) {
      distScore = Math.max(0, 100 * (1 - (dist - 15) / 85));
    }

    // 2. Speed Score (Ideal bus speed 15 - 60 km/h, acceptable 5 - 80 km/h, 0 for walking < 4 or impossible > 110)
    const speed = ping.speed_kmh;
    let speedScore = 0;
    if (speed >= 15 && speed <= 60) {
      speedScore = 100;
    } else if (speed >= 5 && speed < 15) {
      // Slow traffic / bus pulling into stop
      speedScore = 70 + (speed - 5) * 3;
    } else if (speed > 60 && speed <= 90) {
      // Highway express stretch
      speedScore = 100 - (speed - 60) * 2;
    } else if (speed < 5) {
      // Idle / waiting at traffic light (partial credit)
      speedScore = 40;
    }

    // 3. Cell ID Score
    let cellMatched = false;
    let cellScore = 50; // Neutral baseline when no expected cells configured

    if (ping.cell?.identifier && this.stops.length > 0) {
      const knownCells = this.stops.flatMap((s) => s.expected_cell_ids || []);
      if (knownCells.includes(ping.cell.identifier)) {
        cellMatched = true;
        cellScore = 100;
      } else {
        cellScore = 40; // Recognized tower but unseen
      }
    }

    // 4. Accelerometer Variance Score (Bus motion: smooth vibration 0.2 - 2.5 vs walking/running > 4.0 or static 0.0)
    const variance = ping.accel_variance;
    let accelScore = 0;
    if (variance >= 0.1 && variance <= 3.0) {
      accelScore = 100; // Typical vehicular cabin vibration
    } else if (variance > 3.0 && variance <= 6.0) {
      accelScore = 40;  // High jerkiness / walking with phone
    } else if (variance < 0.1) {
      accelScore = 60;  // Standing still or static table
    }

    // Weighted Composite Score
    const totalScore =
      distScore * this.weights.distance +
      speedScore * this.weights.speed +
      cellScore * this.weights.cellId +
      accelScore * this.weights.accel;

    const roundedTotal = Math.round(totalScore * 10) / 10;

    return {
      totalScore: roundedTotal,
      isMatched: roundedTotal >= 65,
      factors: {
        routeDistanceScore: Math.round(distScore),
        speedScore: Math.round(speedScore),
        cellIdScore: Math.round(cellScore),
        accelVarianceScore: Math.round(accelScore),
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
