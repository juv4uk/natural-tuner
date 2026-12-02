import { describe, expect, it } from 'vitest';
import {
  TWELVE_DEGREE_5_LIMIT,
  holeEndCorrection,
  openEndCorrection,
  effectiveLengthFromFundamental,
  fundamentalFromEffectiveLength,
  holePositions,
  speedOfSound,
} from '../src/core/bore';

describe('Bore geometry', () => {
  it('gives a quarter-wave length for a closed cylinder', () => {
    const c = 343.4;
    expect(effectiveLengthFromFundamental(177.5, c)).toBeCloseTo(0.4837, 4);
    expect(fundamentalFromEffectiveLength(0.4837, c)).toBeCloseTo(177.5, 1);
  });

  it('round-trips through both directions', () => {
    for (const f of [110, 177.5, 261.63, 440]) {
      expect(fundamentalFromEffectiveLength(effectiveLengthFromFundamental(f))).toBeCloseTo(f, 9);
    }
  });

  it('refuses nonsense instead of returning NaN', () => {
    expect(() => effectiveLengthFromFundamental(0)).toThrow(RangeError);
    expect(() => effectiveLengthFromFundamental(Number.NaN)).toThrow(RangeError);
    expect(() => fundamentalFromEffectiveLength(-1)).toThrow(RangeError);
    expect(() => holePositions(0, TWELVE_DEGREE_5_LIMIT)).toThrow(RangeError);
  });

  it('moves the octave to half the effective length from the reed end', () => {
    // The octave of a closed cylinder needs L/2, so its hole sits at L/2 from the
    // reed end — the defining check that the formula is a quarter-wave one and not
    // a flute's half-wave one.
    const positions = holePositions(0.4837, [
      { label: '2/1', numerator: 2, denominator: 1 },
    ]);
    expect(positions[0]!.acousticDistanceFromReedM).toBeCloseTo(0.4837 / 2, 6);
  });

  it('puts the higher ratio closer to the reed end', () => {
    const positions = holePositions(0.4837, TWELVE_DEGREE_5_LIMIT);
    const lowest = positions.find((item) => item.label === '16/15')!;
    const highest = positions.find((item) => item.label === '15/8')!;
    // A higher pitch needs a shorter tube, so its hole sits nearer the reed end.
    expect(highest.acousticDistanceFromReedM).toBeLessThan(lowest.acousticDistanceFromReedM);
  });

  it('places the fifth at two thirds of the effective length, not one third', () => {
    // From the closed reed-end, a fifth (3/2) leaves a resonating segment of
    // L_eff/1.5 = 2L/3. The complementary distance from the ideal bell-end differs.
    const positions = holePositions(0.4837, [
      { label: '3/2', numerator: 3, denominator: 2 },
      { label: '5/4', numerator: 5, denominator: 4 },
    ]);
    expect(positions.find((item) => item.label === '3/2')!.acousticDistanceFromReedM)
      .toBeCloseTo((0.4837 * 2) / 3, 6);
    expect(positions.find((item) => item.label === '5/4')!.acousticDistanceFromReedM)
      .toBeCloseTo((0.4837 * 4) / 5, 6);
  });

  it('never places a hole beyond the tube', () => {
    for (const position of holePositions(0.4837, TWELVE_DEGREE_5_LIMIT)) {
      expect(position.acousticDistanceFromReedM).toBeGreaterThan(0);
      expect(position.acousticDistanceFromReedM).toBeLessThanOrEqual(0.4837);
    }
  });

  it('returns eleven acoustic hole coordinates for twelve degrees, because 1/1 is the full-bore fundamental', () => {
    // The fundamental is the full tube with every side hole closed. The 1/1
    // ratio is not a side hole; it is the baseline resonance of the whole bore.
    const positions = holePositions(0.4837, TWELVE_DEGREE_5_LIMIT);
    expect(positions).toHaveLength(11);
    expect(positions.some((item) => item.label === '1/1')).toBe(false);
    const distinct = new Set(positions.map((item) => item.acousticDistanceFromReedMm.toFixed(2)));
    expect(distinct.size).toBe(11);
  });

  it('makes the gap between holes uneven, as a rational scale must', () => {
    // Equal spacing would be the flute assumption this module exists to reject.
    const positions = holePositions(0.4837, TWELVE_DEGREE_5_LIMIT);
    const gaps = positions.slice(1).map((item, index) => item.acousticDistanceFromReedMm - positions[index]!.acousticDistanceFromReedMm);
    const spread = Math.max(...gaps) - Math.min(...gaps);
    expect(spread).toBeGreaterThan(5);
  });

  it('warms the instrument by raising the speed of sound', () => {
    expect(speedOfSound(20)).toBeCloseTo(343.2, 0);
    expect(speedOfSound(30)).toBeGreaterThan(speedOfSound(20));
    // A warmer tube is a shorter tube: the same holes play sharp.
    expect(effectiveLengthFromFundamental(177.5, speedOfSound(30)))
      .toBeGreaterThan(effectiveLengthFromFundamental(177.5, speedOfSound(20)));
  });

  it('reports the same answer for the same input, because a drill needs that', () => {
    const first = holePositions(0.4837, TWELVE_DEGREE_5_LIMIT);
    const second = holePositions(0.4837, TWELVE_DEGREE_5_LIMIT);
    expect(first).toEqual(second);
  });

  it('corrects the open end by 0.6133 radii', () => {
    expect(openEndCorrection(0.0126)).toBeCloseTo(0.00773, 5);
    expect(openEndCorrection(0.0126, true)).toBeGreaterThan(openEndCorrection(0.0126));
  });

  it('moves holes by tens of millimetres when the hole itself is accounted for', () => {
    // This is the difference the research warned about: ignoring the hole's own
    // end correction puts a hole nearly two semitones away from where it belongs.
    const geometry = { boreRadiusM: 0.0126, holeDiameterM: 0.01, wallThicknessM: 0.0034 };
    const plain = holePositions(0.4834, TWELVE_DEGREE_5_LIMIT);
    const corrected = holePositions(0.4834, TWELVE_DEGREE_5_LIMIT, undefined, geometry);
    for (const item of corrected) {
      const before = plain.find((entry) => entry.label === item.label)!;
      expect(before.acousticDistanceFromReedMm - item.acousticDistanceFromReedMm).toBeGreaterThan(30);
    }
  });

  it('keeps corrected acoustic distances ordered and inside the effective length', () => {
    const geometry = { boreRadiusM: 0.0126, holeDiameterM: 0.01, wallThicknessM: 0.0034 };
    const positions = holePositions(0.4834, TWELVE_DEGREE_5_LIMIT, undefined, geometry);
    for (let index = 1; index < positions.length; index += 1) {
      expect(positions[index]!.acousticDistanceFromReedM).toBeGreaterThan(positions[index - 1]!.acousticDistanceFromReedM);
    }
    for (const item of positions) {
      expect(item.acousticDistanceFromReedM).toBeGreaterThan(0);
      expect(item.acousticDistanceFromReedM).toBeLessThan(0.4834);
    }
  });

  it('gives a smaller hole a larger correction, so it must sit further in', () => {
    const base = {
      boreRadiusM: 0.0126,
      wallThicknessM: 0.0034,
      effectiveLengthM: 0.4834,
      positionFromReedEndM: 0.3,
    };
    const small = holeEndCorrection({ ...base, holeRadiusM: 0.003 });
    const large = holeEndCorrection({ ...base, holeRadiusM: 0.006 });
    expect(small).toBeGreaterThan(large);
  });
});
