import { describe, expect, it } from 'vitest';
import { compareNotes } from '../src/core/interval';
import { buildProfiles } from '../src/data/profiles';

const profiles = buildProfiles(432);
const note = (profileId: string, id: string) => {
  const profile = profiles.find((item) => item.id === profileId);
  const result = profile?.notes.find((item) => item.id === id);
  if (!result) throw new Error(`Missing ${profileId}:${id}`);
  return result;
};

describe('exact interval comparison', () => {
  it('compares C4 to G4 as the exact 3/2 fifth', () => {
    const result = compareNotes(note('c-major-5-limit', 'c4'), note('c-major-5-limit', 'g4'));
    expect(result.ratioText).toBe('3/2');
    expect(result.direction).toBe('ascending');
    expect(result.cents).toBeCloseTo(701.955, 2);
    expect(result.twelveTetSemitones).toBe(7);
    expect(result.twelveTetDeviationCents).toBeCloseTo(1.955, 2);
    expect(result.beatHz).toBeCloseTo(129.6, 6);
  });

  it('keeps the syntonic comma between alternative D4 choices exactly', () => {
    const result = compareNotes(note('c-major-5-limit', 'd4-low'), note('c-major-5-limit', 'd4-high'));
    expect(result.ratioText).toBe('81/80');
    expect(result.cents).toBeCloseTo(21.506, 2);
    expect(result.beatHz).toBeCloseTo(3.6, 6);
  });

  it('supports descending intervals without losing ratio direction', () => {
    const result = compareNotes(note('c-major-5-limit', 'g4'), note('c-major-5-limit', 'c4'));
    expect(result.ratioText).toBe('2/3');
    expect(result.direction).toBe('descending');
    expect(result.cents).toBeCloseTo(-701.955, 2);
    expect(result.frequencyDifferenceHz).toBeCloseTo(-129.6, 6);
    expect(result.beatHz).toBeCloseTo(129.6, 6);
  });

  it('supports octave and unison comparisons', () => {
    const c4 = note('c-major-5-limit', 'c4');
    const c5 = note('c-major-5-limit', 'c5');
    expect(compareNotes(c4, c5).ratioText).toBe('2/1');
    expect(compareNotes(c4, c5).cents).toBeCloseTo(1200, 9);
    expect(compareNotes(c4, c4).direction).toBe('unison');
    expect(compareNotes(c4, c4).ratioText).toBe('1/1');
  });

  it('uses exact BigInt reduction when ratio cross-products exceed Number safe integers', () => {
    const base = note('c-major-5-limit', 'c4');
    const largeFirst = {
      ...base,
      ratio: { numerator: Number.MAX_SAFE_INTEGER, denominator: Number.MAX_SAFE_INTEGER - 1 },
    };
    const largeSecond = {
      ...base,
      ratio: { numerator: Number.MAX_SAFE_INTEGER - 1, denominator: Number.MAX_SAFE_INTEGER },
    };
    const result = compareNotes(largeFirst, largeSecond);
    expect(result.ratioText).toBe(
      `${BigInt(Number.MAX_SAFE_INTEGER - 1) ** 2n}/${BigInt(Number.MAX_SAFE_INTEGER) ** 2n}`,
    );
  });

  it('rejects invalid frequencies and non-safe rational terms', () => {
    const base = note('c-major-5-limit', 'c4');
    expect(() => compareNotes({ ...base, frequencyHz: 0 }, base)).toThrow(RangeError);
    expect(() => compareNotes({ ...base, ratio: { numerator: Number.MAX_SAFE_INTEGER + 1, denominator: 1 } }, base)).toThrow(RangeError);
  });
});
