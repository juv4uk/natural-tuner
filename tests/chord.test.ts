import { describe, expect, it } from 'vitest';
import { analyzeChordHarmonicConvergence } from '../src/core/chord';
import { buildProfiles } from '../src/data/profiles';

const profiles = buildProfiles(432);
const notes = (profileId: string, ids: string[]) => {
  const profile = profiles.find((item) => item.id === profileId);
  if (!profile) throw new Error(`Missing profile: ${profileId}`);
  return ids.map((id) => {
    const note = profile.notes.find((item) => item.id === id);
    if (!note) throw new Error(`Missing note: ${profileId}:${id}`);
    return note;
  });
};

describe('exact chord harmonic convergence', () => {
  it('finds the lowest shared partial for C4-E4-G4 as 15:12:10', () => {
    const profile = profiles.find((item) => item.id === 'c-major-5-limit')!;
    const result = analyzeChordHarmonicConvergence(
      notes('c-major-5-limit', ['c4', 'e4', 'g4']),
      profile.tonicFrequencyHz,
    );
    expect(result.commonRatioText).toBe('15/1');
    expect(result.tones.map((tone) => tone.partialNumber)).toEqual(['15', '12', '10']);
    expect(result.commonFrequencyHz).toBeCloseTo(3888, 6);
    expect(result.tones.map((tone) => tone.harmonicFrequencyHz)).toEqual([
      expect.closeTo(3888, 6),
      expect.closeTo(3888, 6),
      expect.closeTo(3888, 6),
    ]);
  });

  it('finds the A-minor triad coincidence as 6:5:4', () => {
    const profile = profiles.find((item) => item.id === 'a-minor-5-limit')!;
    const result = analyzeChordHarmonicConvergence(
      notes('a-minor-5-limit', ['a3', 'c4', 'e4']),
      profile.tonicFrequencyHz,
    );
    expect(result.commonRatioText).toBe('6/1');
    expect(result.tones.map((tone) => tone.partialNumber)).toEqual(['6', '5', '4']);
    expect(result.commonFrequencyHz).toBeCloseTo(1296, 6);
  });

  it('supports two-note convergence and reduced fractional common ratios', () => {
    const profile = profiles.find((item) => item.id === 'c-major-5-limit')!;
    const result = analyzeChordHarmonicConvergence(
      notes('c-major-5-limit', ['c4', 'g4']),
      profile.tonicFrequencyHz,
    );
    expect(result.commonRatioText).toBe('3/1');
    expect(result.tones.map((tone) => tone.partialNumber)).toEqual(['3', '2']);
    expect(result.commonFrequencyHz).toBeCloseTo(777.6, 6);
  });

  it('uses BigInt for exact partial indices beyond Number safe integers', () => {
    const [base] = notes('c-major-5-limit', ['c4']);
    const first = {
      ...base!,
      ratio: { numerator: Number.MAX_SAFE_INTEGER - 1, denominator: 3 },
    };
    const second = {
      ...base!,
      ratio: { numerator: Number.MAX_SAFE_INTEGER - 3, denominator: 5 },
    };
    const result = analyzeChordHarmonicConvergence([first, second], 259.2);
    expect(result.tones).toHaveLength(2);
    for (const tone of result.tones) {
      expect(BigInt(tone.partialNumber) > 0n).toBe(true);
    }
  });

  it('rejects one-note chords, invalid ratios, and invalid tonic frequencies', () => {
    const [base] = notes('c-major-5-limit', ['c4']);
    expect(() => analyzeChordHarmonicConvergence([base!], 259.2)).toThrow(RangeError);
    expect(() => analyzeChordHarmonicConvergence([
      base!,
      { ...base!, ratio: { numerator: 0, denominator: 1 } },
    ], 259.2)).toThrow(RangeError);
    expect(() => analyzeChordHarmonicConvergence([base!, base!], Number.NaN)).toThrow(RangeError);
  });
});
