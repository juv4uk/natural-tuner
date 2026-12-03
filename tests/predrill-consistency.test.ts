import { describe, expect, it } from 'vitest';
import { effectiveLengthFromFundamental, fundamentalFromEffectiveLength, openEndCorrection } from '../src/core/bore';

/**
 * The passport carries a straight section of 44 cm and an 11 cm mouthpiece
 * assembly, and the laboratory measured a fundamental of 177.5 Hz. Those three
 * numbers cannot all be true for a stopped pipe: 55 cm would sound 153.8 Hz, and
 * 177.5 Hz needs an acoustic path of 48.3 cm. Drilling on numbers that disagree
 * with each other wastes the tube, so the disagreement is pinned here.
 */
describe('pre-drill consistency', () => {
  const boreRadiusM = 0.0126;
  const endCorrection = openEndCorrection(boreRadiusM);

  it('shows that 55 cm of geometry cannot sound 177.5 Hz', () => {
    const asFiftyFive = fundamentalFromEffectiveLength(0.55 + endCorrection);
    expect(asFiftyFive).toBeCloseTo(153.8, 1);
    expect(Math.abs(asFiftyFive - 177.5)).toBeGreaterThan(20);
  });

  it('shows that the measured fundamental implies a shorter acoustic path', () => {
    const needed = effectiveLengthFromFundamental(177.5);
    expect(needed * 1000).toBeCloseTo(483.4, 0);
    // 55 cm of parts, 48.3 cm of acoustics: 74 mm of the mouthpiece assembly does
    // not behave like cylindrical bore.
    expect((0.55 - (needed - endCorrection)) * 1000).toBeCloseTo(74.3, 0);
  });

  it('leaves a physical length that the app will accept', () => {
    const needed = effectiveLengthFromFundamental(177.5);
    const physical = 0.47;
    // The app's own guard requires physical + end correction <= effective + 5 mm.
    expect(physical + endCorrection).toBeLessThanOrEqual(needed + 0.005);
  });
});
