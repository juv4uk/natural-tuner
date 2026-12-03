import { describe, expect, it } from 'vitest';
import { effectiveLengthForFrequency, octaveHoleGeometry } from '../src/core/register-vent';

/**
 * The bansax gets an octave hole under the left thumb. These tests pin the numbers the
 * maker will drill to, so the placement can be re-derived from a measurement instead of
 * remembered from a conversation.
 */

// Measured instrument: 25.2 mm bore, 44 cm straight tube plus an 11 cm mouthpiece node.
const BORE = 25.2;

describe('octave hole placement', () => {
  it('sits at half the effective length, which is what makes it an octave', () => {
    const plan = octaveHoleGeometry({ boreDiameterMm: BORE, wallThicknessMm: 4, effectiveLengthMm: 438 });
    expect(plan.fromReedMm).toBe(219);
    expect(plan.fractionOfLength).toBe(0.5);
  });

  it('doubles the frequency of the open tube it sits on', () => {
    const plan = octaveHoleGeometry({ boreDiameterMm: BORE, wallThicknessMm: 4, effectiveLengthMm: 438 });
    const fundamental = 343_000 / (4 * 438);
    expect(plan.octaveFrequencyHz).toBeCloseTo(fundamental * 2, 6);
  });

  it('derives the length from the measured lowest note, not from a guess', () => {
    // G3 = 196 Hz on this tube; the length must follow the pitch, not the other way round.
    const length = effectiveLengthForFrequency(196);
    const plan = octaveHoleGeometry({ boreDiameterMm: BORE, wallThicknessMm: 4, effectiveLengthMm: length });
    expect(plan.fromReedMm).toBeGreaterThan(210);
    expect(plan.fromReedMm).toBeLessThan(225);
  });
});

describe('octave hole size', () => {
  it('needs at least half the bore, or it bends the note only part of the way', () => {
    const plan = octaveHoleGeometry({ boreDiameterMm: BORE, wallThicknessMm: 4, effectiveLengthMm: 438 });
    expect(plan.minimumDiameterMm).toBeCloseTo(12.6, 5);
    expect(plan.minimumFractionOfBore).toBe(0.5);
  });

  it('cannot vent more than the bore itself', () => {
    const plan = octaveHoleGeometry({ boreDiameterMm: BORE, wallThicknessMm: 4, effectiveLengthMm: 438 });
    expect(plan.fullVentDiameterMm).toBe(BORE);
  });

  it('accepts a hole at or above the venting threshold', () => {
    const plan = octaveHoleGeometry({
      boreDiameterMm: BORE,
      wallThicknessMm: 4,
      effectiveLengthMm: 438,
      frontHoleDiameterMm: 13,
    });
    expect(plan.frontHolesAreComparable).toBe(true);
  });

  it('calls the existing 12 mm front hole marginal, not adequate', () => {
    // 12 mm is 5 % below the 12.6 mm threshold. Close enough to try, but the octave will
    // sit slightly flat, and that has to be said rather than rounded away.
    const plan = octaveHoleGeometry({
      boreDiameterMm: BORE,
      wallThicknessMm: 4,
      effectiveLengthMm: 438,
      frontHoleDiameterMm: 12,
    });
    expect(plan.frontHolesAreComparable).toBe(false);
    expect(plan.minimumDiameterMm - 12).toBeLessThan(1);
  });

  it('rejects a front-hole size below the venting threshold', () => {
    const plan = octaveHoleGeometry({
      boreDiameterMm: BORE,
      wallThicknessMm: 4,
      effectiveLengthMm: 438,
      frontHoleDiameterMm: 6,
    });
    expect(plan.frontHolesAreComparable).toBe(false);
  });
});

describe('input checks', () => {
  it('refuses a length of zero instead of returning nonsense', () => {
    expect(() =>
      octaveHoleGeometry({ boreDiameterMm: BORE, wallThicknessMm: 4, effectiveLengthMm: 0 }),
    ).toThrow(RangeError);
  });
});
