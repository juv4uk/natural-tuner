import { describe, expect, it } from 'vitest';
import { averageSpacingM, planHoles } from '../src/core/hole-plan';

const base = {
  physicalLengthM: 0.55,
  boreRadiusM: 0.0125,
  holeRadiusM: 0.003,
  wallThicknessM: 0.003,
  degreesPerOctave: 12,
};

describe('Hole plan', () => {
  it('says the current ladder is fine when the target is below cutoff', () => {
    const plan = planHoles({ ...base, topTargetHz: 600 });
    expect(plan.verdict).toBe('ok');
    expect(plan.controlsTarget).toBe(true);
    expect(plan.sentence).toContain('керують висотою');
  });

  it('puts the cutoff at 977 Hz for six-millimetre holes on a twelve-hole ladder', () => {
    // The project's own model includes the hole-to-bore ratio, and it is more
    // favourable than the simple 0.11c/s rule the acoustics report used (858 Hz
    // for the same instrument). Both are approximations; this one is the one the
    // application ships, so the tests hold it to its own numbers.
    const plan = planHoles({ ...base, topTargetHz: 874 });
    expect(plan.currentCutoffHz).toBeCloseTo(977, 0);
    // Under this model the fifth harmonic of the 483 mm body is just controllable.
    expect(plan.controlsTarget).toBe(true);
  });

  it('computes how many holes per octave the target would need', () => {
    const plan = planHoles({ ...base, topTargetHz: 1200 });
    expect(plan.verdict).toBe('more-holes');
    expect(plan.requiredDegreesPerOctave).toBeGreaterThan(12);
    expect(plan.requiredSpacingMm).toBeLessThan(plan.currentSpacingMm);
    expect(plan.sentence).toContain('отворів на октаву');
  });

  it('refuses an answer that needs more holes than fingers', () => {
    // Asking for control at 4 kHz on a 55 cm tube is not a drilling problem.
    const plan = planHoles({ ...base, topTargetHz: 4000 });
    expect(plan.verdict).toBe('impossible');
    expect(plan.sentence).toContain('клапани');
  });

  it('says plainly whether a bigger hole would be enough', () => {
    const plan = planHoles({ ...base, topTargetHz: 1200 });
    expect(plan.sentence).toMatch(/Розширення отворів|Навіть отвори в повний канал/);
  });

  it('gives the same spacing for the same length and scale', () => {
    expect(averageSpacingM(0.55, 12)).toBeCloseTo(averageSpacingM(0.55, 12), 12);
    // Twice the degrees, half the spacing.
    expect(averageSpacingM(0.55, 24)).toBeCloseTo(averageSpacingM(0.55, 12) / 2, 12);
  });

  it('rejects nonsense inputs instead of returning a plausible number', () => {
    expect(() => planHoles({ ...base, topTargetHz: 0 })).toThrow(RangeError);
    expect(() => averageSpacingM(0.55, 0)).toThrow(RangeError);
    expect(() => averageSpacingM(-1, 12)).toThrow(RangeError);
  });
});
