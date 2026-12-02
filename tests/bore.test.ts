import { describe, expect, it } from 'vitest';
import {
  TWELVE_DEGREE_5_LIMIT,
  checkLengthConsistency,
  effectiveLengthFromFundamental,
  fundamentalFromEffectiveLength,
  firstOpenHolePositions,
  openEndCorrection,
  singleHoleLengthReduction,
  speedOfSound,
} from '../src/core/bore';

const speed = 343.21;
const geometry = {
  boreRadiusM: 0.0126,
  holeDiameterM: 0.01,
  wallThicknessM: 0.0034,
  // This is a plausible example where measured L_eff agrees with the simple
  // closed-cylinder model. It is not the unverified 55 cm user assembly length.
  physicalBoreLengthM: 0.474,
};

describe('Bore geometry', () => {
  it('round-trips a closed-cylinder quarter-wave frequency and length', () => {
    const effectiveLength = effectiveLengthFromFundamental(177.5, speed);
    expect(effectiveLength).toBeCloseTo(0.4834, 3);
    expect(fundamentalFromEffectiveLength(effectiveLength, speed)).toBeCloseTo(177.5, 9);
  });

  it('refuses invalid frequency, length, temperature and end-correction inputs', () => {
    expect(() => effectiveLengthFromFundamental(0, speed)).toThrow(RangeError);
    expect(() => effectiveLengthFromFundamental(Number.NaN, speed)).toThrow(RangeError);
    expect(() => fundamentalFromEffectiveLength(-1, speed)).toThrow(RangeError);
    expect(() => speedOfSound(-273.15)).toThrow(RangeError);
    expect(speedOfSound(0)).toBeGreaterThan(0);
    expect(speedOfSound(-10)).toBeGreaterThan(0);
    expect(() => openEndCorrection(0)).toThrow(RangeError);
  });

  it('uses an open-end correction near 0.6 bore radii', () => {
    expect(openEndCorrection(0.0126)).toBeCloseTo(0.00772758, 7);
    expect(openEndCorrection(0.0126, true)).toBeGreaterThan(openEndCorrection(0.0126));
  });

  it('computes the Benade/Hoekje single-hole reduction from the physical downstream distance D', () => {
    const downstreamLengthM = 0.2;
    const holeRadius = geometry.holeDiameterM / 2;
    const areaRatio = (holeRadius / geometry.boreRadiusM) ** 2;
    const effectiveHoleLength = geometry.wallThicknessM + 1.5 * holeRadius;
    const correction = effectiveHoleLength /
      (areaRatio + effectiveHoleLength / downstreamLengthM);
    const expected = downstreamLengthM - correction;

    expect(singleHoleLengthReduction({
      boreRadiusM: geometry.boreRadiusM,
      holeRadiusM: holeRadius,
      wallThicknessM: geometry.wallThicknessM,
      downstreamLengthM,
    })).toBeCloseTo(expected, 12);
  });

  it('solves the Benade position using physical L and measured baseline L_eff', () => {
    const result = firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: [{ label: '3/2', numerator: 3, denominator: 2 }],
    });
    expect(result[0]!.fromOpenEndMm).toBeCloseTo(203.4, 1);
    expect(result[0]!.targetEffectiveLengthM).toBeCloseTo(
      effectiveLengthFromFundamental(177.5, speed) / 1.5,
      12,
    );
  });

  it('shows the ideal uncorrected fifth at L/3 separately from the Benade result', () => {
    const result = firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: [{ label: '3/2', numerator: 3, denominator: 2 }],
    });
    expect(result[0]!.idealFromOpenEndMm).toBeCloseTo(geometry.physicalBoreLengthM * 1000 / 3, 10);
    expect(result[0]!.idealFromOpenEndMm).toBeCloseTo(158, 8);
    expect(result[0]!.fromOpenEndMm).toBeGreaterThan(result[0]!.idealFromOpenEndMm);
  });

  it('places the 5/4 interval nearer the open end than the fifth in the first-order model', () => {
    const result = firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: [
        { label: '5/4', numerator: 5, denominator: 4 },
        { label: '3/2', numerator: 3, denominator: 2 },
      ],
    });
    const majorThird = result.find((item) => item.label === '5/4')!;
    const fifth = result.find((item) => item.label === '3/2')!;
    expect(majorThird.fromOpenEndM).toBeLessThan(fifth.fromOpenEndM);
    expect(majorThird.fromOpenEndMm).toBeCloseTo(132.8, 1);
    expect(majorThird.idealFromOpenEndMm).toBeCloseTo(geometry.physicalBoreLengthM * 1000 / 5, 10);
    expect(majorThird.idealFromOpenEndMm).toBeCloseTo(94.8, 8);
  });

  it('moves a higher target frequency farther from the open end', () => {
    const positions = firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: TWELVE_DEGREE_5_LIMIT,
    });
    const lower = positions.find((item) => item.label === '16/15')!;
    const higher = positions.find((item) => item.label === '15/8')!;
    expect(higher.fromOpenEndM).toBeGreaterThan(lower.fromOpenEndM);
  });

  it('omits the 1/1 base note because it is the all-closed bore, not a side hole', () => {
    const positions = firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: TWELVE_DEGREE_5_LIMIT,
    });
    expect(positions).toHaveLength(11);
    expect(positions.some((item) => item.ratio.numerator === item.ratio.denominator)).toBe(false);
  });

  it('does not return positions outside the measured physical bore', () => {
    const positions = firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: TWELVE_DEGREE_5_LIMIT,
    });
    for (const item of positions) {
      expect(item.fromOpenEndM).toBeGreaterThan(0);
      expect(item.fromOpenEndM).toBeLessThan(geometry.physicalBoreLengthM);
    }
  });

  it('rejects inconsistent effective and physical lengths instead of offering a drilling table', () => {
    expect(() => firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry: { ...geometry, physicalBoreLengthM: 0.55 },
      ratios: [{ label: '3/2', numerator: 3, denominator: 2 }],
    })).toThrow(/несумісн|довшою за ефективну/);
  });

  it('rejects a target whose effective length is not shorter than the physical bore', () => {
    expect(() => firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: [{ label: '1.01', numerator: 101, denominator: 100 }],
    })).toThrow(/не коротша за фізичний канал/u);
  });

  it('rejects an impossible hole or malformed interval', () => {
    expect(() => firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry: { ...geometry, holeDiameterM: 0.04 },
      ratios: [{ label: '3/2', numerator: 3, denominator: 2 }],
    })).toThrow(RangeError);

    expect(() => firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: [{ label: 'bad', numerator: 1, denominator: 0 }],
    })).toThrow(RangeError);

    expect(() => firstOpenHolePositions({
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: [{ label: 'below Sa', numerator: 4, denominator: 5 }],
    })).toThrow(RangeError);
  });

  it('returns deterministic positions and verifies the reduction for each target', () => {
    const options = {
      fundamentalHz: 177.5,
      speedOfSoundMps: speed,
      geometry,
      ratios: TWELVE_DEGREE_5_LIMIT,
    };
    const first = firstOpenHolePositions(options);
    const second = firstOpenHolePositions(options);
    expect(first).toEqual(second);

    const effectiveLength = effectiveLengthFromFundamental(177.5, speed);
    for (const item of first) {
      const measuredReduction = singleHoleLengthReduction({
        boreRadiusM: geometry.boreRadiusM,
        holeRadiusM: geometry.holeDiameterM / 2,
        wallThicknessM: geometry.wallThicknessM,
        downstreamLengthM: item.fromOpenEndM,
      });
      expect(measuredReduction).toBeCloseTo(item.requiredLengthReductionM, 10);
      expect(item.requiredLengthReductionM)
        .toBeCloseTo(geometry.physicalBoreLengthM - effectiveLength / (item.ratio.numerator / item.ratio.denominator), 10);
      expect(geometry.physicalBoreLengthM - measuredReduction)
        .toBeCloseTo(item.targetEffectiveLengthM, 10);
    }
  });
});

describe('Length consistency', () => {
  it('accepts a correction the open end and mouthpiece could explain', () => {
    // 483 mm acoustic against 470 mm of tube: +13 mm, which is about right.
    const check = checkLengthConsistency(0.483, 0.47);
    expect(check.verdict).toBe('plausible');
    expect(check.deltaMm).toBeCloseTo(13, 1);
  });

  it('refuses to believe an acoustic length shorter than the tube', () => {
    // The prototype's own numbers: 483 mm acoustic against 550 mm physical.
    // Corrections only lengthen a closed cylinder, so this cannot be right.
    const check = checkLengthConsistency(0.4834, 0.55);
    expect(check.verdict).toBe('impossible');
    expect(check.deltaMm).toBeLessThan(0);
    expect(check.reason).toContain('коротша за фізичну');
  });

  it('flags a correction larger than a quarter of the tube', () => {
    const check = checkLengthConsistency(0.6, 0.3);
    expect(check.verdict).toBe('suspicious');
    expect(check.reason).toContain('понад чверть');
  });

  it('refuses nonsense lengths', () => {
    expect(() => checkLengthConsistency(0.48, 0)).toThrow(RangeError);
    expect(() => checkLengthConsistency(Number.NaN, 0.55)).toThrow(RangeError);
  });
});
