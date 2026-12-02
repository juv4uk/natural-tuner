import { describe, expect, it } from 'vitest';
import {
  TWELVE_DEGREE_5_LIMIT,
  holeEndCorrection,
  openEndCorrection,
  effectiveLengthFromFundamental,
  fundamentalFromEffectiveLength,
  estimateHoleAcousticDistances,
  speedOfSound,
} from '../src/core/bore';

describe('Theoretical bore acoustic distances', () => {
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
    expect(() => estimateHoleAcousticDistances(0, TWELVE_DEGREE_5_LIMIT)).toThrow(RangeError);
  });

  it('places the octave at half the effective length from the reed reference', () => {
    // The quarter-wave model places the octave at half the effective length from the
    // reed/closed reference. This ratio check does not define a physical bell-end mark.
    const positions = estimateHoleAcousticDistances(0.4837, [
      { label: '2/1', numerator: 2, denominator: 1 },
    ]);
    expect(positions[0]!.acousticDistanceFromReedReferenceM).toBeCloseTo(0.4837 / 2, 6);
  });

  it('gives higher ratios a shorter reed-to-hole acoustic distance', () => {
    const positions = estimateHoleAcousticDistances(0.4837, TWELVE_DEGREE_5_LIMIT);
    const lowest = positions.find((item) => item.label === '16/15')!;
    const highest = positions.find((item) => item.label === '15/8')!;
    // A higher pitch needs a shorter acoustic segment from the reed reference to the hole.
    expect(highest.acousticDistanceFromReedReferenceM).toBeLessThan(lowest.acousticDistanceFromReedReferenceM);
  });

  it('places the fifth at two thirds of the effective length from the reed reference', () => {
    // The trap: L_eff·(1−1/r) agrees with the correct formula at the octave and
    // is wrong everywhere else. A fifth is 3/2, so the hole is at L/1.5 = 2L/3.
    const positions = estimateHoleAcousticDistances(0.4837, [
      { label: '3/2', numerator: 3, denominator: 2 },
      { label: '5/4', numerator: 5, denominator: 4 },
    ]);
    expect(positions.find((item) => item.label === '3/2')!.acousticDistanceFromReedReferenceM)
      .toBeCloseTo((0.4837 * 2) / 3, 6);
    expect(positions.find((item) => item.label === '5/4')!.acousticDistanceFromReedReferenceM)
      .toBeCloseTo((0.4837 * 4) / 5, 6);
  });

  it('keeps model coordinates within the effective acoustic length', () => {
    for (const position of estimateHoleAcousticDistances(0.4837, TWELVE_DEGREE_5_LIMIT)) {
      expect(position.acousticDistanceFromReedReferenceM).toBeGreaterThan(0);
      expect(position.acousticDistanceFromReedReferenceM).toBeLessThanOrEqual(0.4837);
    }
  });

  it('returns eleven theoretical positions for twelve degrees because 1/1 is the open end', () => {
    // The fundamental represents the closed-hole state. The 1/1 entry is the full
    // reference length, not a tone-hole coordinate.
    const positions = estimateHoleAcousticDistances(0.4837, TWELVE_DEGREE_5_LIMIT);
    expect(positions).toHaveLength(11);
    expect(positions.some((item) => item.label === '1/1')).toBe(false);
    const distinct = new Set(positions.map((item) => item.acousticDistanceFromReedReferenceMm.toFixed(2)));
    expect(distinct.size).toBe(11);
  });

  it('keeps the theoretical acoustic intervals non-uniform for rational ratios', () => {
    // Equal spacing would be the flute assumption this module exists to reject.
    const positions = estimateHoleAcousticDistances(0.4837, TWELVE_DEGREE_5_LIMIT);
    const gaps = positions.slice(1).map((item, index) => item.acousticDistanceFromReedReferenceMm - positions[index]!.acousticDistanceFromReedReferenceMm);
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
    const first = estimateHoleAcousticDistances(0.4837, TWELVE_DEGREE_5_LIMIT);
    const second = estimateHoleAcousticDistances(0.4837, TWELVE_DEGREE_5_LIMIT);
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
    const plain = estimateHoleAcousticDistances(0.4834, TWELVE_DEGREE_5_LIMIT);
    const corrected = estimateHoleAcousticDistances(0.4834, TWELVE_DEGREE_5_LIMIT, undefined, geometry);
    for (const item of corrected) {
      const before = plain.find((entry) => entry.label === item.label)!;
      expect(before.acousticDistanceFromReedReferenceMm - item.acousticDistanceFromReedReferenceMm).toBeGreaterThan(30);
    }
  });

  it('keeps corrected holes in order and inside the tube', () => {
    const geometry = { boreRadiusM: 0.0126, holeDiameterM: 0.01, wallThicknessM: 0.0034 };
    const positions = estimateHoleAcousticDistances(0.4834, TWELVE_DEGREE_5_LIMIT, undefined, geometry);
    for (let index = 1; index < positions.length; index += 1) {
      expect(positions[index]!.acousticDistanceFromReedReferenceM).toBeGreaterThan(positions[index - 1]!.acousticDistanceFromReedReferenceM);
    }
    for (const item of positions) {
      expect(item.acousticDistanceFromReedReferenceM).toBeGreaterThan(0);
      expect(item.acousticDistanceFromReedReferenceM).toBeLessThan(0.4834);
    }
  });

  it('gives a smaller hole a larger correction, so it must sit further in', () => {
    const base = {
      boreRadiusM: 0.0126,
      wallThicknessM: 0.0034,
      effectiveLengthM: 0.4834,
      positionFromReedReferenceM: 0.3,
    };
    const small = holeEndCorrection({ ...base, holeRadiusM: 0.003 });
    const large = holeEndCorrection({ ...base, holeRadiusM: 0.006 });
    expect(small).toBeGreaterThan(large);
  });
});
