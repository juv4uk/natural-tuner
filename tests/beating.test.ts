import { describe, expect, it } from 'vitest';
import {
  beatingBetween,
  criticalBandwidthHz,
  intervalBeatingDisplay,
  wolfMap,
} from '../src/core/beating';

/** A-based 5-limit chromatic table, as in src/data/profiles.ts. */
const RATIOS: [string, number, number][] = [
  ['A', 1, 1],
  ['A♯', 25, 24],
  ['B', 9, 8],
  ['C', 6, 5],
  ['C♯', 5, 4],
  ['D', 4, 3],
  ['D♯', 45, 32],
  ['E', 3, 2],
  ['F', 8, 5],
  ['F♯', 5, 3],
  ['G', 9, 5],
  ['G♯', 15, 8],
];

const profile = RATIOS.map(([label, n, d]) => ({ label, frequencyHz: (432 * n) / d }));

describe('beating between partials', () => {
  it('a pure fifth does not beat, even though the fundamentals are far apart', () => {
    const report = beatingBetween(432, 648);
    // 3 x 432 = 2 x 648, so the partials that could interfere coincide exactly.
    expect(report.audible).toBeNull();
    expect(report.slowestBeatHz).toBeNull();
    // The number the interval panel currently shows as "beating" is the gap between
    // the fundamentals, and it is not a beat rate at all.
    expect(Math.abs(648 - 432)).toBe(216);
  });

  it('a fifth stretched by 15 cents beats slowly on its third harmonic', () => {
    const stretched = 432 * Math.pow(2, 715 / 1200);
    const report = beatingBetween(432, stretched);
    expect(report.audible).not.toBeNull();
    expect(report.audible!.lowerHarmonic).toBe(3);
    expect(report.audible!.upperHarmonic).toBe(2);
    expect(report.slowestBeatHz!).toBeGreaterThan(1);
    expect(report.slowestBeatHz!).toBeLessThan(20);
  });

  it('a pure major third does not beat', () => {
    expect(beatingBetween(432, 540).audible).toBeNull();
  });

  it('a detuned unison beats at the difference of the two frequencies', () => {
    const report = beatingBetween(440, 442, { maxHarmonic: 4 });
    expect(report.audible).not.toBeNull();
    expect(report.audible!.beatHz).toBeCloseTo(2, 6);
    expect(report.slowestBeatHz).toBeCloseTo(2, 6);
  });

  it('reports partial pairs in order of how low they are', () => {
    const report = beatingBetween(432, 648.5);
    const sums = report.partials.map((p) => p.lowerHarmonic + p.upperHarmonic);
    expect(sums).toEqual([...sums].sort((a, b) => a - b));
  });

  it('a tritone beats fast on its 7:5 partials, not slowly', () => {
    // 7 x 432 = 3024 and 5 x 610.9 = 3054 - seventeen cents apart, so the pair is
    // rough rather than beating. A slow beat is the signature of a near-miss, and
    // a tritone is not a near-miss of anything simple.
    const report = beatingBetween(432, 432 * Math.SQRT2);
    expect(report.audible).not.toBeNull();
    expect(report.audible!.lowerHarmonic).toBe(7);
    expect(report.audible!.upperHarmonic).toBe(5);
    expect(report.slowestBeatHz!).toBeGreaterThan(20);
  });

  it('critical bandwidth grows with frequency but not proportionally', () => {
    expect(criticalBandwidthHz(100)).toBeCloseTo(15, 6);
    expect(criticalBandwidthHz(1000)).toBeCloseTo(100, 6);
  });

  it('rejects nonsense input instead of returning zero', () => {
    expect(() => beatingBetween(0, 440)).toThrow(RangeError);
    expect(() => beatingBetween(440, Number.NaN)).toThrow(RangeError);
  });
});

describe('wolf map', () => {
  const map = wolfMap(profile);

  it('finds that every pair of a 5-limit table is itself a 5-limit ratio', () => {
    // The table is built from 2^a 3^b 5^c, so stacking any two of its notes stays
    // inside the same set: there are no "wolf" intervals by deviation at all.
    // What separates the pairs is how complex the resulting ratio is.
    const pure = map.intervals.filter((i) => Math.abs(i.deviationCents) < 0.01);
    expect(pure.length).toBe(map.intervals.length);
    const complexities = map.intervals.map((i) => i.nearestComplexity);
    expect(Math.min(...complexities)).toBeGreaterThanOrEqual(0);
    // The harshest pairs are the ones whose ratio needs the most prime factors.
    expect(Math.max(...complexities)).toBeGreaterThanOrEqual(6);
  });

  it('names the ratio a stacked interval actually produces', () => {
    // B (9/8) up to F# (5/3) is 40/27 = 680.4 cents. The nearest simple ratio is
    // 3/2 at 702 cents, so this pair is 21.5 cents out - a wolf, by the numbers.
    const pair = map.intervals.find(
      (i) => i.firstLabel === 'B' && i.secondLabel === 'F♯',
    );
    expect(pair).toBeDefined();
    expect(pair!.cents).toBeCloseTo(680.45, 1);
    // 40/27 is exactly what it is - a 5-limit ratio, not a deviation from 3/2.
    expect(pair!.nearestRatio).toBe('40/27');
    expect(pair!.deviationCents).toBeCloseTo(0, 1);
  });

  it('sorts the worst interval first', () => {
    const deviations = map.intervals.map((i) => Math.abs(i.deviationCents));
    expect(deviations).toEqual([...deviations].sort((a, b) => b - a));
  });

  it('reports a beat rate for pairs that do not coincide', () => {
    const beating = map.intervals.filter((i) => i.beatHz !== null && i.beatHz > 0);
    expect(beating.length).toBeGreaterThan(0);
  });
});

describe('the ratio set must know the intervals that matter', () => {
  it('names the syntonic comma 81/80, not a stranger', () => {
    // D 10/9 up to D 9/8 is 81/80 - the comma that defines 5-limit tuning. A
    // hand-written list missed it, and the map then reported a 41-cent "wolf"
    // where the real interval is a 21.5-cent comma.
    const cProfile = [
      { label: 'D нижня', frequencyHz: 432 * (10 / 9) },
      { label: 'D верхня', frequencyHz: 432 * (9 / 8) },
    ];
    const map = wolfMap(cProfile);
    const pair = map.intervals[0];
    expect(pair.nearestRatio).toBe('81/80');
    expect(pair.deviationCents).toBeCloseTo(0, 1);
    expect(pair.cents).toBeCloseTo(21.51, 1);
  });
});

describe('what the interval panel should show', () => {
  it('replaces 216 Hz of "beating" with the truth: none at all', () => {
    const display = intervalBeatingDisplay(432, 648);
    expect(display.fundamentalGapHz).toBeCloseTo(216, 6);
    expect(display.beatHz).toBeNull();
    expect(display.text).toContain('немає');
  });

  it('reports a real rate for a stretched fifth', () => {
    const stretched = 432 * Math.pow(2, 715 / 1200);
    const display = intervalBeatingDisplay(432, stretched);
    expect(display.beatHz).toBeGreaterThan(1);
    expect(display.text).toMatch(/Гц/);
  });

  it('keeps the old answer for a detuned unison, where it was right', () => {
    const display = intervalBeatingDisplay(440, 442);
    expect(display.beatHz).toBeCloseTo(2, 6);
    expect(display.fundamentalGapHz).toBeCloseTo(2, 6);
  });
});

describe('the reference pitch changes no interval', () => {
  it('gives identical interval sizes at A=432 and A=440', () => {
    // The whole 432-versus-440 argument is about absolute pitch, not about tuning:
    // the ratios are the same, so every interval in cents is the same.
    for (const [n, d] of RATIOS.map(([, n, d]) => [n, d])) {
      const at432 = 1200 * Math.log2((432 * n / d) / 432);
      const at440 = 1200 * Math.log2((440 * n / d) / 440);
      expect(at432).toBeCloseTo(at440, 9);
    }
  });

  it('changes only the absolute frequency, by the ratio of the references', () => {
    const shift = 1200 * Math.log2(440 / 432);
    expect(shift).toBeCloseTo(31.77, 1);
    // A semitone is 100 cents: the two references are a third of a semitone apart.
    expect(shift / 100).toBeCloseTo(0.3177, 3);
  });
});
