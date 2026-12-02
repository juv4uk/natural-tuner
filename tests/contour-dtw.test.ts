import { describe, expect, it } from 'vitest';
import {
  comparePitchContoursDtw,
  type PitchContourDtwOptions,
} from '../src/core/contour-dtw';
import type { PitchTracePoint } from '../src/core/ornament';

function traceFromCents(
  values: readonly number[],
  intervalMs = 20,
  startHz = 440,
): PitchTracePoint[] {
  return values.map((cents, index) => ({
    timeMs: index * intervalMs,
    frequencyHz: startHz * 2 ** (cents / 1_200),
  }));
}

describe('comparePitchContoursDtw', () => {
  it('compares the same contour independently of transposition and tempo', () => {
    const shape = [
      ...Array.from({ length: 16 }, () => 0),
      ...Array.from({ length: 33 }, (_, index) => index * 2),
      ...Array.from({ length: 16 }, () => 64),
    ];
    const reference = traceFromCents(shape, 20, 220);
    const candidate = traceFromCents(shape, 31, 330);
    const result = comparePitchContoursDtw(reference, candidate);

    expect(result.meanAbsoluteDeviationCents).toBeLessThan(0.1);
    expect(result.rootMeanSquareDeviationCents).toBeLessThan(0.1);
    expect(result.startOffsetCents).toBeCloseTo(1200 * Math.log2(330 / 220), 6);
    expect(result.durationRatio).toBeCloseTo(31 / 20, 5);
  });

  it('reports a larger deviation for a different contour shape', () => {
    const reference = traceFromCents(Array.from({ length: 41 }, () => 0));
    const candidate = traceFromCents(Array.from({ length: 41 }, (_, index) => index * 3));
    const result = comparePitchContoursDtw(reference, candidate);

    expect(result.meanAbsoluteDeviationCents).toBeGreaterThan(20);
    expect(result.maximumDeviationCents).toBeGreaterThan(result.meanAbsoluteDeviationCents);
  });

  it('uses a shared Sa reference when absolute pitch differences should remain visible', () => {
    const reference = traceFromCents([0, 10, 20, 30, 40], 20, 220);
    const candidate = traceFromCents([0, 10, 20, 30, 40], 20, 221);
    const shapeOnly = comparePitchContoursDtw(reference, candidate);
    const saAnchored = comparePitchContoursDtw(reference, candidate, { referenceHz: 220 });

    expect(shapeOnly.meanAbsoluteDeviationCents).toBeLessThan(0.1);
    expect(saAnchored.startOffsetCents).toBeCloseTo(1200 * Math.log2(221 / 220), 5);
    expect(saAnchored.sameTimeMeanAbsoluteDeviationCents).toBeGreaterThan(5);
    expect(saAnchored.sameTimeMeanAbsoluteDeviationCents).toBeLessThan(10);
  });

  it('returns a monotonic alignment path that includes both endpoints', () => {
    const reference = traceFromCents(Array.from({ length: 41 }, (_, index) => index * 2));
    const candidate = traceFromCents(Array.from({ length: 21 }, (_, index) => index * 4), 40);
    const result = comparePitchContoursDtw(reference, candidate);

    expect(result.pathLength).toBeGreaterThanOrEqual(result.sampleCount);
    expect(result.alignmentPath[0]).toEqual({ referenceIndex: 0, candidateIndex: 0 });
    expect(result.alignmentPath.at(-1)).toEqual({
      referenceIndex: result.sampleCount - 1,
      candidateIndex: result.sampleCount - 1,
    });
    for (let index = 1; index < result.alignmentPath.length; index += 1) {
      const previous = result.alignmentPath[index - 1]!;
      const current = result.alignmentPath[index]!;
      expect(current.referenceIndex).toBeGreaterThanOrEqual(previous.referenceIndex);
      expect(current.candidateIndex).toBeGreaterThanOrEqual(previous.candidateIndex);
      expect(current.referenceIndex - previous.referenceIndex).toBeLessThanOrEqual(1);
      expect(current.candidateIndex - previous.candidateIndex).toBeLessThanOrEqual(1);
    }
  });

  it('constrains the warping path to the configured diagonal window', () => {
    const reference = traceFromCents(Array.from({ length: 32 }, (_, index) => index));
    const candidate = traceFromCents(Array.from({ length: 32 }, (_, index) => index));
    const result = comparePitchContoursDtw(reference, candidate, {
      maxWarpRatio: 0,
    });

    expect(result.pathLength).toBe(result.sampleCount);
    expect(result.meanAbsoluteDeviationCents).toBeCloseTo(0, 6);
  });

  it('rejects a trace with a long measurement gap instead of bridging it', () => {
    const reference = traceFromCents([0, 1, 2, 3, 4, 5]);
    const candidate = [
      ...traceFromCents([0, 1, 2], 20),
      ...traceFromCents([3, 4, 5], 20).map((point) => ({
        ...point,
        timeMs: point.timeMs + 1_000,
      })),
    ];

    expect(() => comparePitchContoursDtw(reference, candidate)).toThrow(RangeError);
  });

  it('rejects invalid traces and option values', () => {
    const valid = traceFromCents([0, 1, 2, 3]);
    expect(() => comparePitchContoursDtw(valid.slice(0, 3), valid)).toThrow(RangeError);
    expect(() => comparePitchContoursDtw([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 10, frequencyHz: 441 },
      { timeMs: 10, frequencyHz: 442 },
      { timeMs: 30, frequencyHz: 443 },
    ], valid)).toThrow(RangeError);
    expect(() => comparePitchContoursDtw(valid, valid, { sampleCount: 8 })).toThrow(RangeError);
    expect(() => comparePitchContoursDtw(valid, valid, { maxWarpRatio: 1.1 })).toThrow(RangeError);
    expect(() => comparePitchContoursDtw(valid, valid, { referenceHz: 0 })).toThrow(RangeError);
  });

  it('rejects non-positive frequency estimates', () => {
    const invalid = [
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 20, frequencyHz: 441 },
      { timeMs: 40, frequencyHz: 0 },
      { timeMs: 60, frequencyHz: 443 },
    ];
    const valid = traceFromCents([0, 1, 2, 3]);
    expect(() => comparePitchContoursDtw(invalid, valid)).toThrow(RangeError);
  });

  it('can use a wider alignment window for strongly varied timing', () => {
    const reference = traceFromCents([
      ...Array.from({ length: 16 }, () => 0),
      ...Array.from({ length: 17 }, (_, index) => index * 5),
      ...Array.from({ length: 16 }, () => 80),
    ]);
    const candidate = traceFromCents([
      ...Array.from({ length: 8 }, () => 0),
      ...Array.from({ length: 33 }, (_, index) => index * 2.5),
      ...Array.from({ length: 8 }, () => 80),
    ]);
    const narrow = comparePitchContoursDtw(reference, candidate, { maxWarpRatio: 0.05 });
    const wide = comparePitchContoursDtw(reference, candidate, { maxWarpRatio: 0.35 });

    expect(wide.meanAbsoluteDeviationCents).toBeLessThanOrEqual(
      narrow.meanAbsoluteDeviationCents + 1e-8,
    );
  });

  it('validates the optional settings interface', () => {
    const valid = traceFromCents([0, 1, 2, 3]);
    const invalid: PitchContourDtwOptions[] = [
      { sampleCount: 1 },
      { maxGapFactor: 1 },
      { maxWarpRatio: -0.1 },
    ];

    for (const options of invalid) {
      expect(() => comparePitchContoursDtw(valid, valid, options)).toThrow(RangeError);
    }
  });
});
