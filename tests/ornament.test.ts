import { describe, expect, it } from 'vitest';
import { analyzeOrnamentTrace, type PitchTracePoint } from '../src/core/ornament';

function traceFromCents(
  values: readonly number[],
  intervalMs = 10,
  referenceHz = 440,
): PitchTracePoint[] {
  return values.map((cents, index) => ({
    timeMs: index * intervalMs,
    frequencyHz: referenceHz * 2 ** (cents / 1200),
  }));
}

describe('analyzeOrnamentTrace', () => {
  it('measures an ascending meend as a monotone positive glide', () => {
    const points = traceFromCents(Array.from({ length: 41 }, (_, index) => index * 2.5));
    const result = analyzeOrnamentTrace(points);

    expect(result.direction).toBe('ascending');
    expect(result.intervalCents).toBeCloseTo(100, 6);
    expect(result.glideRateCentsPerSecond).toBeCloseTo(250, 5);
    expect(result.monotonicityPercent).toBeCloseTo(100, 5);
    expect(result.modulationRateHz).toBeNull();
  });

  it('measures a descending meend with a negative glide slope', () => {
    const points = traceFromCents(Array.from({ length: 41 }, (_, index) => 100 - index * 2.5));
    const result = analyzeOrnamentTrace(points);

    expect(result.direction).toBe('descending');
    expect(result.intervalCents).toBeCloseTo(-100, 6);
    expect(result.glideRateCentsPerSecond).toBeCloseTo(-250, 5);
    expect(result.monotonicityPercent).toBeCloseTo(100, 5);
  });

  it('reports backtracking instead of calling a jagged glide perfectly monotone', () => {
    const values = [0, 10, 20, 18, 30, 42, 40, 55, 70, 85, 100];
    const result = analyzeOrnamentTrace(traceFromCents(values, 20));

    expect(result.direction).toBe('ascending');
    expect(result.monotonicityPercent).toBeLessThan(100);
    expect(result.monotonicityPercent).toBeGreaterThan(0);
  });

  it('estimates a periodic modulation without assigning it a musical ornament name', () => {
    const values = Array.from({ length: 201 }, (_, index) => {
      const timeSeconds = index / 100;
      return 15 * Math.sin(2 * Math.PI * 5 * timeSeconds);
    });
    const result = analyzeOrnamentTrace(traceFromCents(values));

    expect(result.direction).toBe('stationary');
    expect(result.intervalCents).toBeCloseTo(0, 6);
    expect(result.modulationRateHz).toBeCloseTo(5, 1);
    expect(result.modulationDepthCents).toBeGreaterThan(25);
    expect(result.modulationDepthCents).toBeLessThan(31);
    expect(result.modulationPeriodicity).toBeGreaterThan(0.9);
  });

  it('does not invent a modulation for a stable held note', () => {
    const result = analyzeOrnamentTrace(traceFromCents(Array.from({ length: 101 }, () => 0)));

    expect(result.direction).toBe('stationary');
    expect(result.monotonicityPercent).toBeNull();
    expect(result.modulationRateHz).toBeNull();
    expect(result.modulationDepthCents).toBeNull();
  });

  it('resamples small timestamp jitter before estimating modulation', () => {
    const points = Array.from({ length: 201 }, (_, index) => {
      const timeMs = index * 10 + (index % 3) - 1;
      const timeSeconds = index / 100;
      const cents = 12 * Math.sin(2 * Math.PI * 4 * timeSeconds);
      return { timeMs, frequencyHz: 440 * 2 ** (cents / 1200) };
    });
    const result = analyzeOrnamentTrace(points);

    expect(result.modulationRateHz).toBeCloseTo(4, 1);
  });

  it('rejects traces with too few samples, invalid frequencies, or unordered timestamps', () => {
    expect(() => analyzeOrnamentTrace([{ timeMs: 0, frequencyHz: 440 }])).toThrow(RangeError);
    expect(() => analyzeOrnamentTrace([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 10, frequencyHz: 0 },
      { timeMs: 20, frequencyHz: 440 },
      { timeMs: 30, frequencyHz: 440 },
    ])).toThrow(RangeError);
    expect(() => analyzeOrnamentTrace([
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 10, frequencyHz: 441 },
      { timeMs: 10, frequencyHz: 442 },
      { timeMs: 30, frequencyHz: 443 },
    ])).toThrow(RangeError);
  });

  it('rejects invalid modulation settings', () => {
    const points = traceFromCents([0, 10, 20, 30]);
    expect(() => analyzeOrnamentTrace(points, { minModulationHz: 10, maxModulationHz: 2 }))
      .toThrow(RangeError);
    expect(() => analyzeOrnamentTrace(points, { minPeriodicity: 2 })).toThrow(RangeError);
  });

  it('segments a variable-speed meend and counts an intermediate held swara as a pause', () => {
    const values: number[] = [];
    for (let index = 0; index <= 20; index += 1) values.push(index * 2);
    for (let index = 1; index <= 20; index += 1) values.push(40);
    for (let index = 1; index <= 20; index += 1) values.push(40 + index * 4);

    const result = analyzeOrnamentTrace(traceFromCents(values, 20));

    expect(result.direction).toBe('ascending');
    expect(result.phases.filter((phase) => phase.kind === 'glide').length).toBeGreaterThanOrEqual(2);
    expect(result.phases.some((phase) => phase.kind === 'hold')).toBe(true);
    expect(result.pauseCount).toBe(1);
    expect(result.totalPauseDurationMs).toBeGreaterThanOrEqual(100);
    expect(result.peakLocalGlideRateCentsPerSecond).toBeGreaterThan(100);
  });

  it('counts a change from ascending to descending glide without naming the musical ornament', () => {
    const values = [
      ...Array.from({ length: 21 }, (_, index) => index * 2),
      ...Array.from({ length: 21 }, (_, index) => 40 - index * 2),
    ];
    const result = analyzeOrnamentTrace(traceFromCents(values, 20));

    expect(result.direction).toBe('stationary');
    expect(result.directionChanges).toBe(1);
    expect(result.phases.filter((phase) => phase.kind === 'glide').length).toBeGreaterThanOrEqual(2);
  });

  it('does not count the initial or final held note as an intermediate meend pause', () => {
    const values = [
      ...Array.from({ length: 16 }, () => 0),
      ...Array.from({ length: 21 }, (_, index) => index * 2),
      ...Array.from({ length: 16 }, () => 40),
    ];
    const result = analyzeOrnamentTrace(traceFromCents(values, 20));

    expect(result.phases[0]!.kind).toBe('hold');
    expect(result.phases.at(-1)!.kind).toBe('hold');
    expect(result.pauseCount).toBe(0);
    expect(result.totalPauseDurationMs).toBe(0);
  });

  it('rejects invalid glide segmentation settings', () => {
    const points = traceFromCents([0, 10, 20, 30]);
    expect(() => analyzeOrnamentTrace(points, { glideThresholdCentsPerSecond: 0 })).toThrow(RangeError);
    expect(() => analyzeOrnamentTrace(points, { minPauseDurationMs: -1 })).toThrow(RangeError);
    expect(() => analyzeOrnamentTrace(points, { velocityWindowMs: 0 })).toThrow(RangeError);
    expect(() => analyzeOrnamentTrace(points, { maxInterpolationGapMs: 0 })).toThrow(RangeError);
  });

  it('keeps a long missing-data interval as a gap instead of inventing a meend', () => {
    const points: PitchTracePoint[] = [
      ...[0, 30, 60, 90].map((timeMs) => ({ timeMs, frequencyHz: 440 })),
      ...[600, 630, 660, 690].map((timeMs) => ({ timeMs, frequencyHz: 880 })),
    ];
    const result = analyzeOrnamentTrace(points);

    expect(result.gapCount).toBe(1);
    expect(result.totalGapDurationMs).toBe(510);
    expect(result.phases.filter((phase) => phase.kind === 'gap')).toHaveLength(1);
    expect(result.phases.some((phase) => phase.kind === 'glide')).toBe(false);
    expect(result.pauseCount).toBe(0);
    expect(result.modulationRateHz).toBeNull();
    expect(result.modulationDepthCents).toBeNull();

    const gap = result.phases.find((phase) => phase.kind === 'gap')!;
    expect(gap.startTimeMs).toBe(90);
    expect(gap.endTimeMs).toBe(600);
    expect(gap.intervalCents).toBeNull();
    expect(gap.direction).toBeNull();
    expect(gap.meanRateCentsPerSecond).toBeNull();
    expect(gap.startFrequencyHz).toBeCloseTo(440, 6);
    expect(gap.endFrequencyHz).toBeCloseTo(880, 6);
  });

  it('does not count a direction change across a missing-data gap', () => {
    const points: PitchTracePoint[] = [
      ...Array.from({ length: 5 }, (_, index) => ({
        timeMs: index * 30,
        frequencyHz: 440 * 2 ** ((index * 20) / 1200),
      })),
      ...Array.from({ length: 5 }, (_, index) => ({
        timeMs: 600 + index * 30,
        frequencyHz: 440 * 2 ** (((4 - index) * 20) / 1200),
      })),
    ];
    const result = analyzeOrnamentTrace(points);

    expect(result.direction).toBe('stationary');
    expect(result.gapCount).toBe(1);
    expect(result.phases.filter((phase) => phase.kind === 'gap')).toHaveLength(1);
    expect(result.directionChanges).toBe(0);
  });

  it('keeps small timestamp gaps within one segment when below the interpolation threshold', () => {
    const points = [
      { timeMs: 0, frequencyHz: 440 },
      { timeMs: 30, frequencyHz: 441 },
      { timeMs: 65, frequencyHz: 442 },
      { timeMs: 95, frequencyHz: 443 },
      { timeMs: 125, frequencyHz: 444 },
    ];
    const result = analyzeOrnamentTrace(points, { maxInterpolationGapMs: 100 });

    expect(result.gapCount).toBe(0);
    expect(result.totalGapDurationMs).toBe(0);
    expect(result.phases.some((phase) => phase.kind === 'gap')).toBe(false);
  });

  it('reports duration, sample count and observed frequency range', () => {
    const result = analyzeOrnamentTrace(traceFromCents([0, 20, 40, 60, 80], 25));

    expect(result.durationMs).toBe(100);
    expect(result.sampleCount).toBe(5);
    expect(result.minimumFrequencyHz).toBeCloseTo(440, 6);
    expect(result.maximumFrequencyHz).toBeCloseTo(440 * 2 ** (80 / 1200), 6);
  });
});
