/**
 * Automated Unit Test Suite for Track B Spatial & Scoring Engine
 * Uses Node.js Built-in Test Runner (`node --test`)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineDistance, distanceToSegment, findNearestPolylineMatch, LatLng } from '../src/spatial_engine';
import { RouteConfidenceScorer, TelemetrySample, StopGroundTruth } from '../src/confidence_scorer';

test('Track B - Spatial Engine Tests', async (t) => {
  await t.test('haversineDistance calculates accurate distance between two coordinates', () => {
    // Distance between (0, 0) and (0, 1) degree longitude along equator is approx 111.32 km
    const p1: LatLng = { lat: 0, lng: 0 };
    const p2: LatLng = { lat: 0, lng: 1 };
    const dist = haversineDistance(p1, p2);
    assert.ok(dist > 111000 && dist < 111500, `Expected ~111.3km, got ${dist}`);
  });

  await t.test('distanceToSegment correctly computes perpendicular distance', () => {
    // Line segment along equator: (0, 0) to (0, 2)
    const p1: LatLng = { lat: 0, lng: 0 };
    const p2: LatLng = { lat: 0, lng: 2 };
    // Point displaced north by ~111km: (1, 1)
    const point: LatLng = { lat: 1, lng: 1 };

    const result = distanceToSegment(point, p1, p2);
    assert.ok(result.distance > 111000 && result.distance < 111500, `Expected ~111.3km perpendicular distance, got ${result.distance}`);
    assert.equal(result.t, 0.5, 'Projection scalar t should be exactly at midpoint (0.5)');
    assert.equal(Math.round(result.projection.lat), 0);
    assert.equal(Math.round(result.projection.lng), 1);
  });

  await t.test('findNearestPolylineMatch finds closest polyline segment', () => {
    const polyline: LatLng[] = [
      { lat: 17.010, lng: 82.250 },
      { lat: 17.020, lng: 82.255 },
      { lat: 17.030, lng: 82.260 },
    ];
    const ping: LatLng = { lat: 17.0201, lng: 82.2551 };
    const match = findNearestPolylineMatch(ping, polyline);

    assert.ok(match.crossTrackDistanceMeters < 50, `Expected close match (<50m), got ${match.crossTrackDistanceMeters}m`);
  });
});

test('Track B - Multi-Factor Confidence Scorer Tests', async (t) => {
  const routeCoords: [number, number][] = [
    [82.250000, 17.010000],
    [82.252000, 17.014000],
    [82.255905, 17.019401],
    [82.258000, 17.023000],
    [82.265000, 17.035000],
  ];

  const stops: StopGroundTruth[] = [
    {
      stop_id: 'STOP_01',
      name: 'Central Junction',
      sequence: 1,
      lat: 17.019401,
      lng: 82.255905,
      expected_cell_ids: ['405-854-177-4312907778'],
    },
  ];

  const scorer = new RouteConfidenceScorer(routeCoords, stops);

  await t.test('High confidence for genuine bus transit (on-route, bus speed, valid cell tower, smooth cabin vibration)', () => {
    const transitPing: TelemetrySample = {
      timestamp: new Date().toISOString(),
      latitude: 17.019401,
      longitude: 82.255905,
      speed_kmh: 35.0,
      accel_variance: 0.85,
      cell: {
        type: 'NR',
        identifier: '405-854-177-4312907778',
      },
    };

    const evaluation = scorer.evaluatePing(transitPing);
    assert.ok(evaluation.totalScore >= 95, `Expected score >= 95%, got ${evaluation.totalScore}%`);
    assert.equal(evaluation.isMatched, true);
    assert.equal(evaluation.factors.routeDistanceScore, 100);
    assert.equal(evaluation.factors.speedScore, 100);
    assert.equal(evaluation.factors.cellIdScore, 100);
  });

  await t.test('Rejects off-route vehicle (deviated by > 500m)', () => {
    const offRoutePing: TelemetrySample = {
      timestamp: new Date().toISOString(),
      latitude: 17.025000,
      longitude: 82.265000,
      speed_kmh: 45.0,
      accel_variance: 0.90,
      cell: {
        type: 'LTE',
        identifier: '405-854-999-0000000000',
      },
    };

    const evaluation = scorer.evaluatePing(offRoutePing);
    assert.ok(evaluation.totalScore < 60, `Expected score < 60%, got ${evaluation.totalScore}%`);
    assert.equal(evaluation.isMatched, false);
    assert.equal(evaluation.factors.routeDistanceScore, 0);
  });

  await t.test('Penalizes pedestrian walking along the same route', () => {
    const walkingPing: TelemetrySample = {
      timestamp: new Date().toISOString(),
      latitude: 17.019401,
      longitude: 82.255905,
      speed_kmh: 3.5, // Walking speed
      accel_variance: 5.5, // Step shocks
      cell: {
        type: 'NR',
        identifier: '405-854-177-4312907778',
      },
    };

    const evaluation = scorer.evaluatePing(walkingPing);
    assert.ok(evaluation.factors.speedScore < 50, 'Speed score should be penalised for pedestrian pace');
    assert.ok(evaluation.factors.accelVarianceScore < 50, 'Accel score should be penalised for high walking variance');
  });
});
