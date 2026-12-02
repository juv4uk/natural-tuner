import { describe, expect, it } from 'vitest';
import { describeReferencePitch } from '../src/core/reference-pitch';

describe('Reference pitch explanation', () => {
  it('reports the distance from ISO 440 in cents', () => {
    expect(describeReferencePitch(440).centsFromIso).toBeCloseTo(0, 9);
    // 432/440 is the interval the whole 432 Hz debate is about.
    expect(describeReferencePitch(432).centsFromIso).toBeCloseTo(-31.77, 1);
    expect(describeReferencePitch(415).centsFromIso).toBeCloseTo(-101.27, 1);
  });

  it('gives C4 in equal temperament for that reference', () => {
    expect(describeReferencePitch(440).c4EqualTemperamentHz).toBeCloseTo(261.63, 1);
    // At A4 = 432 the equal-tempered C4 is 256.87, not 256.
    expect(describeReferencePitch(432).c4EqualTemperamentHz).toBeCloseTo(256.87, 1);
  });

  it('marks only 432 as the Pythagorean relation with C4 = 256', () => {
    // 256 × 27/16 = 432 exactly: the one true statement in the 432 Hz argument.
    expect(describeReferencePitch(432).isPythagoreanFromC256).toBe(true);
    expect(describeReferencePitch(440).isPythagoreanFromC256).toBe(false);
    expect(describeReferencePitch(415).isPythagoreanFromC256).toBe(false);
    expect(describeReferencePitch(864).isPythagoreanFromC256).toBe(false);
  });

  it('states what the 5-limit system would give for A4 with C4 = 256', () => {
    // 256 × 5/3 = 426.67, which is neither 432 nor 440.
    expect(describeReferencePitch(432).fiveLimitA4Hz).toBeCloseTo(426.67, 1);
  });

  it('says in words that the intervals do not move', () => {
    expect(describeReferencePitch(415).sentence).toContain('Інтервали від цього не змінюються');
    expect(describeReferencePitch(432).sentence).toContain('3-граничного строю');
  });

  it('refuses a nonsense reference instead of returning NaN', () => {
    expect(() => describeReferencePitch(0)).toThrow(RangeError);
    expect(() => describeReferencePitch(Number.NaN)).toThrow(RangeError);
  });
});
