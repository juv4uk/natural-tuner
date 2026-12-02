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

  it('splits a long gap instead of inventing a glide between two held notes', () => {
    const first = traceFromCents(Array.from({ length: 16 }, () => 0), 20);
    const second = traceFromCents(Array.from({ length: 16 }, () => 80), 20)
      .map((point) => ({ ...point, timeMs: point.timeMs + 2_000 }));
    const result = analyzeOrnamentTrace([...first, ...second]);

    expect(result.gapCount).toBe(1);
    expect(result.segmentCount).toBe(2);
    expect(result.gaps[0]!.durationMs).toBeGreaterThan(1_000);
    expect(result.phases.every((phase) => phase.kind === 'hold')).toBe(true);
    expect(result.phases.some((phase) => phase.startTimeMs < 2_000 && phase.endTimeMs > 2_000))
      .toBe(false);
    expect(result.peakLocalGlideRateCentsPerSecond).toBe(0);
    expect(result.pauseCount).toBe(0);
  });

  it('does not count a direction change or intermediate pause across a gap', () => {
    const first = traceFromCents(Array.from({ length: 21 }, (_, index) => index * 2), 20);
    const second = traceFromCents(Array.from({ length: 21 }, (_, index) => 80 - index * 2), 20)
      .map((point) => ({ ...point, timeMs: point.timeMs + 2_000 }));
    const result = analyzeOrnamentTrace([...first, ...second]);

    expect(result.segmentCount).toBe(2);
    expect(result.directionChanges).toBe(0);
    expect(result.pauseCount).toBe(0);
    expect(result.phases.filter((phase) => phase.kind === 'glide')).toHaveLength(2);
    expect(new Set(result.phases.map((phase) => phase.segmentIndex))).toEqual(new Set([0, 1]));
  });

  it('estimates modulation independently on either side of a long gap', () => {
    const first = traceFromCents(Array.from({ length: 201 }, (_, index) =>
      12 * Math.sin(2 * Math.PI * 5 * index / 100),
    ));
    const second = traceFromCents(Array.from({ length: 201 }, (_, index) =>
      12 * Math.sin(2 * Math.PI * 3 * index / 100),
    )).map((point) => ({ ...point, timeMs: point.timeMs + 4_000 }));
    const result = analyzeOrnamentTrace([...first, ...second]);
    const rates = result.modulationCandidates.map((candidate) => candidate.rateHz).sort((a, b) => a - b);

    expect(result.segmentCount).toBe(2);
    expect(result.modulationCandidates).toHaveLength(2);
    expect(rates[0]).toBeCloseTo(3, 0);
    expect(rates[1]).toBeCloseTo(5, 0);
    expect(result.modulationCandidates.map((candidate) => candidate.segmentIndex).sort())
      .toEqual([0, 1]);
  });

  it('keeps small timestamp jitter in one continuous segment', () => {
    const points = Array.from({ length: 101 }, (_, index) => ({
      timeMs: index * 20 + (index % 3) - 1,
      frequencyHz: 440 * 2 ** ((index * 0.5) / 1200),
    }));
    const result = analyzeOrnamentTrace(points);

    expect(result.gapCount).toBe(0);
    expect(result.segmentCount).toBe(1);
  });

  it('does not calculate phases for a fragment with fewer than four samples', () => {
    const short = traceFromCents([0, 2, 4], 20);
    const long = traceFromCents(Array.from({ length: 12 }, (_, index) => 40 + index), 20)
      .map((point) => ({ ...point, timeMs: point.timeMs + 1_000 }));
    const result = analyzeOrnamentTrace([...short, ...long]);

    expect(result.segmentCount).toBe(2);
    expect(result.phases.every((phase) => phase.segmentIndex === 1)).toBe(true);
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
    expect(() => analyzeOrnamentTrace(points, { maxGapFactor: 1 })).toThrow(RangeError);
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
  });

  it('reports duration, sample count and observed frequency range', () => {
    const result = analyzeOrnamentTrace(traceFromCents([0, 20, 40, 60, 80], 25));

    expect(result.durationMs).toBe(100);
    expect(result.sampleCount).toBe(5);
    expect(result.minimumFrequencyHz).toBeCloseTo(440, 6);
    expect(result.maximumFrequencyHz).toBeCloseTo(440 * 2 ** (80 / 1200), 6);
  });
});
