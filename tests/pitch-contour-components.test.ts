import { describe, expect, it } from 'vitest';
import {
  analyzePitchContourComponents,
  type PitchContourComponentOptions,
} from '../src/core/pitch-contour-components';
import type { PitchTracePoint } from '../src/core/ornament';

function traceFromCents(
  values: readonly number[],
  intervalMs = 20,
  referenceHz = 440,
): PitchTracePoint[] {
  return values.map((cents, index) => ({
    timeMs: index * intervalMs,
    frequencyHz: referenceHz * 2 ** (cents / 1_200),
  }));
}

describe('analyzePitchContourComponents', () => {
  it('extracts a long stable note as a constant-pitch note component', () => {
    const result = analyzePitchContourComponents(traceFromCents(Array.from({ length: 31 }, () => 0)));

    expect(result.segmentCount).toBe(1);
    expect(result.constantPitchNotes).toHaveLength(1);
    expect(result.constantPitchNotes[0]!.durationMs).toBeGreaterThanOrEqual(120);
    expect(result.constantPitchNotes[0]!.medianFrequencyHz).toBeCloseTo(440, 6);
    expect(result.constantPitchNotes[0]!.pitchSpreadCents).toBeCloseTo(0, 6);
    expect(result.stationaryPoints).toHaveLength(0);
  });

  it('preserves asymmetric P05 and P95 offsets instead of centring their width', () => {
    const points = traceFromCents([-10, -3, -2, -1, 0, 1, 2, 3, 40]);
    const result = analyzePitchContourComponents(points, {
      medianFilterWindowSamples: 1,
      stationaryThresholdCentsPerSecond: 10_000,
      minConstantPitchDurationMs: 1,
    });
    const [note] = result.constantPitchNotes;

    expect(result.constantPitchNotes).toHaveLength(1);
    expect(note!.p05Cents - note!.medianCents).toBeCloseTo(-7.2, 1);
    expect(note!.p95Cents - note!.medianCents).toBeCloseTo(25.2, 1);
    expect(note!.pitchSpreadCents).toBeCloseTo(note!.p95Cents - note!.p05Cents, 9);
    expect(Math.abs(note!.p05Cents - note!.medianCents)).not.toBeCloseTo(
      note!.p95Cents - note!.medianCents,
      1,
    );
  });

  it('extracts stable swaras before and after a monotonic meend without inventing a turning point', () => {
    const values = [
      ...Array.from({ length: 16 }, () => 0),
      ...Array.from({ length: 26 }, (_, index) => index * 4),
      ...Array.from({ length: 16 }, () => 100),
    ];
    const result = analyzePitchContourComponents(traceFromCents(values));

    expect(result.constantPitchNotes.length).toBeGreaterThanOrEqual(2);
    expect(result.stationaryPoints).toHaveLength(0);
  });

  it('finds an ascending-to-descending maximum on a curved contour', () => {
    const values = [
      ...Array.from({ length: 26 }, (_, index) => index * 4),
      ...Array.from({ length: 26 }, (_, index) => 100 - index * 4),
    ];
    const result = analyzePitchContourComponents(traceFromCents(values));

    expect(result.stationaryPoints).toHaveLength(1);
    expect(result.stationaryPoints[0]!.extremum).toBe('maximum');
    expect(result.stationaryPoints[0]!.frequencyHz).toBeGreaterThan(440 * 2 ** (95 / 1_200));
    expect(result.stationaryPoints[0]!.incomingDirection).toBe('ascending');
    expect(result.stationaryPoints[0]!.outgoingDirection).toBe('descending');
    expect(result.stationaryPoints[0]!.prominenceCents).toBeGreaterThan(80);
  });

  it('finds a descending-to-ascending minimum', () => {
    const values = [
      ...Array.from({ length: 26 }, (_, index) => 100 - index * 4),
      ...Array.from({ length: 26 }, (_, index) => index * 4),
    ];
    const result = analyzePitchContourComponents(traceFromCents(values));

    expect(result.stationaryPoints).toHaveLength(1);
    expect(result.stationaryPoints[0]!.extremum).toBe('minimum');
    expect(result.stationaryPoints[0]!.incomingDirection).toBe('descending');
    expect(result.stationaryPoints[0]!.outgoingDirection).toBe('ascending');
  });

  it('ignores turning points below the configured prominence threshold', () => {
    const values = [
      ...Array.from({ length: 26 }, (_, index) => index * 0.2),
      ...Array.from({ length: 26 }, (_, index) => 5 - index * 0.2),
    ];
    const result = analyzePitchContourComponents(traceFromCents(values), {
      minTurningPointProminenceCents: 12,
    });

    expect(result.stationaryPoints).toHaveLength(0);
  });

  it('does not interpolate across long gaps in the pitch trace', () => {
    const first = traceFromCents(Array.from({ length: 16 }, (_, index) => index * 2), 20);
    const second = traceFromCents(Array.from({ length: 16 }, (_, index) => 80 + index * 2), 20)
      .map((point) => ({ ...point, timeMs: point.timeMs + 2_000 }));
    const result = analyzePitchContourComponents([...first, ...second]);

    expect(result.segmentCount).toBe(2);
    expect(result.gaps).toHaveLength(1);
    expect(result.gaps[0]!.durationMs).toBeGreaterThan(1_000);
    expect(result.stationaryPoints).toHaveLength(0);
  });

  it('keeps one cents reference across segments split by a long gap', () => {
    const first = traceFromCents(Array.from({ length: 16 }, () => 0), 20, 440);
    const second = traceFromCents(Array.from({ length: 16 }, () => 100), 20, 440)
      .map((point) => ({ ...point, timeMs: point.timeMs + 2_000 }));
    const result = analyzePitchContourComponents([...first, ...second]);

    expect(result.segmentCount).toBe(2);
    expect(result.constantPitchNotes).toHaveLength(2);
    expect(result.constantPitchNotes[0]!.medianCents).toBeCloseTo(0, 6);
    expect(result.constantPitchNotes[1]!.medianCents).toBeCloseTo(100, 6);
    expect(result.constantPitchNotes[1]!.p05Cents).toBeCloseTo(100, 6);
    expect(result.constantPitchNotes[1]!.p95Cents).toBeCloseTo(100, 6);
  });

  it('resamples small timestamp jitter within a continuous segment', () => {
    const points = traceFromCents(Array.from({ length: 41 }, (_, index) => index * 2));
    const jittered = points.map((point, index) => ({
      ...point,
      timeMs: point.timeMs + (index % 3) - 1,
    }));
    const result = analyzePitchContourComponents(jittered);

    expect(result.segmentCount).toBe(1);
    expect(result.stationaryPoints).toHaveLength(0);
  });

  it('uses the specified stationary and minimum-duration thresholds', () => {
    const values = [
      ...Array.from({ length: 8 }, () => 0),
      ...Array.from({ length: 10 }, (_, index) => index * 3),
      ...Array.from({ length: 8 }, () => 27),
    ];
    const trace = traceFromCents(values);
    const defaultResult = analyzePitchContourComponents(trace);
    const stricterResult = analyzePitchContourComponents(trace, {
      stationaryThresholdCentsPerSecond: 1,
      minConstantPitchDurationMs: 200,
    });

    expect(defaultResult.constantPitchNotes.length).toBeGreaterThan(0);
    expect(stricterResult.constantPitchNotes.length).toBeLessThanOrEqual(
      defaultResult.constantPitchNotes.length,
    );
  });

  it('rejects invalid traces and unsafe thresholds', () => {
    const valid = traceFromCents([0, 1, 2, 3]);
    expect(() => analyzePitchContourComponents(valid.slice(0, 3))).toThrow(RangeError);
    expect(() => analyzePitchContourComponents([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 10, frequencyHz: 441 },
      { timeMs: 10, frequencyHz: 442 },
      { timeMs: 30, frequencyHz: 443 },
    ])).toThrow(RangeError);
    expect(() => analyzePitchContourComponents(valid, {
      medianFilterWindowSamples: 4,
    })).toThrow(RangeError);
    expect(() => analyzePitchContourComponents(valid, {
      maxGapFactor: 1,
    })).toThrow(RangeError);
  });

  it('allows threshold overrides without changing the input trace', () => {
    const points = traceFromCents(Array.from({ length: 40 }, (_, index) => 0.5 * index));
    const original = points.map((point) => ({ ...point }));
    const options: PitchContourComponentOptions = {
      minTurningPointProminenceCents: 5,
      velocityWindowMs: 60,
    };

    analyzePitchContourComponents(points, options);
    expect(points).toEqual(original);
  });
});
