import { describe, expect, it } from 'vitest';
import {
  THUMB_COVERABLE_DIAMETER_MM,
  VENT_DISAGREEMENT_TOLERANCE_MM,
  effectiveLengthForFrequency,
  octaveHoleFeasibility,
  octaveToneHoleFromReedMm,
  secondRegisterFrequency,
  toneHoleFrequency,
  tubeFundamentalFrequency,
  ventGeometry,
  ventPositions,
  ventReadiness,
} from '../src/core/register-vent';

const ours = { boreDiameterMm: 20, wallThicknessMm: 6, effectiveLengthMm: 550 };

describe('register vent geometry', () => {
  it('reproduces a real clarinet register vent', () => {
    // 15 mm bore, 13 mm effective wall, 500 mm to the first open hole; the real vent is
    // 3.0 mm. A formula that cannot reproduce a known instrument is not a design rule.
    const result = ventGeometry({ boreDiameterMm: 15, wallThicknessMm: 13, effectiveLengthMm: 500 });
    expect(result.diameterMm).toBeGreaterThan(2.9);
    expect(result.diameterMm).toBeLessThan(3.15);
  });

  it('gives a vent of about 2.6 mm for our tube', () => {
    const result = ventGeometry(ours);
    expect(result.diameterMm).toBeGreaterThan(2.4);
    expect(result.diameterMm).toBeLessThan(2.9);
    expect(result.fractionOfBore).toBeCloseTo(0.131, 2);
  });

  it('keeps the vent far below the ceiling, which is what makes it a vent', () => {
    const result = ventGeometry(ours);
    expect(result.ceilingDiameterMm).toBeGreaterThan(result.diameterMm * 3);
  });

  it('raises the ceiling with a thicker wall and lowers it with a longer tube', () => {
    const thin = ventGeometry({ ...ours, wallThicknessMm: 3 });
    const thick = ventGeometry({ ...ours, wallThicknessMm: 12 });
    expect(thick.ceilingDiameterMm).toBeGreaterThan(thin.ceilingDiameterMm);

    const short = ventGeometry({ ...ours, effectiveLengthMm: 400 });
    const long = ventGeometry({ ...ours, effectiveLengthMm: 800 });
    expect(long.ceilingDiameterMm).toBeLessThan(short.ceilingDiameterMm);
  });

  it('scales the vent with the bore, so a wider tube needs a wider vent', () => {
    const narrow = ventGeometry({ ...ours, boreDiameterMm: 16 });
    const wide = ventGeometry({ ...ours, boreDiameterMm: 24 });
    expect(wide.diameterMm).toBeGreaterThan(narrow.diameterMm);
    // Same fraction of the bore: the rule is geometric, not absolute.
    expect(wide.fractionOfBore).toBeCloseTo(narrow.fractionOfBore, 9);
  });

  it('refuses a geometry it cannot compute', () => {
    expect(() => ventGeometry({ ...ours, boreDiameterMm: 0 })).toThrow(RangeError);
    expect(() => ventGeometry({ ...ours, wallThicknessMm: -1 })).toThrow(RangeError);
    expect(() => ventGeometry({ ...ours, effectiveLengthMm: Number.NaN })).toThrow(RangeError);
  });
});

describe('register vent position', () => {
  it('offers the classic third plus a band for the whole register', () => {
    const positions = ventPositions(550);
    expect(positions).toHaveLength(3);
    expect(positions[0]!.fromReedMm).toBeCloseTo(550 / 3, 6);
    expect(positions[1]!.fractionOfLength).toBeCloseTo(0.2, 9);
    expect(positions[2]!.fractionOfLength).toBeCloseTo(0.25, 9);
  });

  it('places the band above the reed and below the classic third', () => {
    const [third, low, high] = ventPositions(550);
    expect(low!.fromReedMm).toBeLessThan(high!.fromReedMm);
    expect(high!.fromReedMm).toBeLessThan(third!.fromReedMm);
  });

  it('refuses a length that is not a length', () => {
    expect(() => ventPositions(0)).toThrow(RangeError);
  });
});

describe('pitch and register', () => {
  it('turns a wanted lowest note into a tube length', () => {
    // A quarter wavelength at 146.83 Hz is about 584 mm.
    expect(effectiveLengthForFrequency(146.83)).toBeCloseTo(584, 0);
  });

  it('says plainly that the second register is a twelfth', () => {
    expect(secondRegisterFrequency(146.83)).toBeCloseTo(440.49, 1);
  });

  it('refuses a frequency that is not a frequency', () => {
    expect(() => effectiveLengthForFrequency(0)).toThrow(RangeError);
    expect(() => secondRegisterFrequency(Number.NaN)).toThrow(RangeError);
  });
});

describe('tone hole versus register vent', () => {
  const L = 550;

  it('an open hole at a third sounds a twelfth', () => {
    const fundamental = tubeFundamentalFrequency(L);
    const atThird = toneHoleFrequency(L, L / 3);
    expect(atThird / fundamental).toBeCloseTo(3, 6);
  });

  it('an open hole at half the length sounds an octave', () => {
    const fundamental = tubeFundamentalFrequency(L);
    const atHalf = toneHoleFrequency(L, octaveToneHoleFromReedMm(L));
    expect(atHalf / fundamental).toBeCloseTo(2, 6);
  });

  it('places the octave hole at exactly half the sounding length', () => {
    expect(octaveToneHoleFromReedMm(550)).toBeCloseTo(275, 9);
  });

  it('refuses a hole at or past the open end, which would sound nothing', () => {
    expect(() => toneHoleFrequency(L, L)).toThrow(RangeError);
    expect(() => toneHoleFrequency(L, L + 1)).toThrow(RangeError);
  });

  it('refuses geometry it cannot compute', () => {
    expect(() => toneHoleFrequency(0, 100)).toThrow(RangeError);
    expect(() => toneHoleFrequency(L, 0)).toThrow(RangeError);
    expect(() => octaveToneHoleFromReedMm(0)).toThrow(RangeError);
  });
});


/**
 * Готовність до свердління: чи згодні дві основи для позиції вентиля.
 * Доповнення до наявних тестів `ventPositions`, а не заміна.
 */
describe('Vent readiness', () => {
  const instrument = { physicalLengthMm: 550, boreRadiusMm: 12.5 };

  it('refuses to name a position until the sounding note is measured', () => {
    const result = ventReadiness(instrument);
    expect(result.ready).toBe(false);
    expect(result.fromGeometryMm).toBeCloseTo(186, 0);
    expect(result.sentence).toContain('Спершу виміряйте');
  });

  it('flags the twenty-five millimetre gap as a reason not to drill', () => {
    // 177.5 Hz against the geometry of a 550 mm tube: a quarter tone apart.
    const result = ventReadiness({ ...instrument, measuredFundamentalHz: 177.5 });
    expect(result.ready).toBe(false);
    expect(result.fromMeasurementMm).toBeCloseTo(161, 0);
    expect(result.disagreementMm).toBeCloseTo(25, 0);
    expect(result.sentence).toContain('не свердлити');
  });

  it('is ready when the two bases agree', () => {
    const result = ventReadiness({ ...instrument, measuredFundamentalHz: 153.9 });
    expect(result.ready).toBe(true);
    expect(result.sentence).toContain('сходяться');
  });

  it('allows a gap below ten millimetres and blocks one just above the threshold', () => {
    const withinTolerance = ventReadiness({ ...instrument, measuredFundamentalHz: 150 });
    expect(withinTolerance.disagreementMm).toBeLessThan(VENT_DISAGREEMENT_TOLERANCE_MM);
    expect(withinTolerance.ready).toBe(true);

    // At 145.9 Hz the two estimates differ by just over 10 mm.
    const overTolerance = ventReadiness({ ...instrument, measuredFundamentalHz: 145.9 });
    expect(overTolerance.disagreementMm).toBeGreaterThan(VENT_DISAGREEMENT_TOLERANCE_MM);
    expect(overTolerance.ready).toBe(false);
    expect(overTolerance.sentence).toContain('не свердлити');
  });

  it('rejects nonsense instead of returning a plausible number', () => {
    expect(() => ventReadiness({ physicalLengthMm: 0, boreRadiusMm: 12.5 })).toThrow(RangeError);
    expect(() => ventReadiness({ ...instrument, measuredFundamentalHz: -1 })).toThrow(RangeError);
  });
});

/**
 * Чи можна керувати октавним отвором пальцем.
 *
 * Рішення власника — «октавний отвір під лівий великий палець». Але отвір, який
 * справді дає октаву, мусить бути порівнянний з каналом, а такий палець не
 * закриє. Це не причіпка: від цього залежить, свердлити дірку чи ставити клавішу.
 */
describe('Octave hole control', () => {
  it('says a 25 mm bore needs a hole too large for a thumb', () => {
    const result = octaveHoleFeasibility(25);
    expect(result.requiredDiameterMm).toBeCloseTo(12.5, 1);
    // 12.5 mm is right at the limit, so this case is the interesting one.
    expect(result.control).toBe('thumb');
  });

  it('crosses into key territory as the bore grows', () => {
    const result = octaveHoleFeasibility(32);
    expect(result.requiredDiameterMm).toBeCloseTo(16, 1);
    expect(result.control).toBe('key');
    expect(result.sentence).toContain('клавіші з подушкою');
  });

  it('keeps the twelfth vent as the thumb-operated option', () => {
    const result = octaveHoleFeasibility(32);
    expect(result.sentence).toContain('малий вентиль на дванадцяту');
  });

  it('rejects a bore so large the answer stops being a hole', () => {
    expect(octaveHoleFeasibility(100).control).toBe('impossible');
  });

  it('refuses nonsense', () => {
    expect(() => octaveHoleFeasibility(0)).toThrow(RangeError);
  });
});
