import { describe, expect, it } from 'vitest';
import { centsBetween } from '../src/core/cents';
import { ratioToCents, ratioToFrequency, deviationFromTwelveTet, simplifyRatio } from '../src/core/ratios';
import { beatRateHz, buildProfile, nearestDegree } from '../src/core/scale';
import { buildProfiles, profileDefinitions } from '../src/data/profiles';

function noteFrequency(profileId: string, noteId: string, referenceA4Hz = 432): number {
  const profile = buildProfiles(referenceA4Hz).find((item) => item.id === profileId);
  if (!profile) throw new Error(`Unknown profile: ${profileId}`);
  const note = profile.notes.find((item) => item.id === noteId);
  if (!note) throw new Error(`Unknown note: ${noteId}`);
  return note.frequencyHz;
}

describe('ratio math', () => {
  it('converts ratios to cents', () => {
    expect(ratioToCents({ numerator: 2, denominator: 1 })).toBeCloseTo(1200, 6);
    expect(ratioToCents({ numerator: 3, denominator: 2 })).toBeCloseTo(701.955, 3);
    expect(ratioToCents({ numerator: 5, denominator: 4 })).toBeCloseTo(386.314, 3);
  });

  it('measures deviation from twelve-tone equal temperament', () => {
    expect(deviationFromTwelveTet({ numerator: 3, denominator: 2 })).toBeCloseTo(1.955, 3);
    expect(deviationFromTwelveTet({ numerator: 5, denominator: 4 })).toBeCloseTo(-13.686, 3);
    expect(deviationFromTwelveTet({ numerator: 2, denominator: 1 })).toBeCloseTo(0, 6);
  });

  it('reduces ratios without changing their value', () => {
    expect(simplifyRatio({ numerator: 10, denominator: 20 })).toEqual({ numerator: 1, denominator: 2 });
    expect(simplifyRatio({ numerator: 81, denominator: 64 })).toEqual({ numerator: 81, denominator: 64 });
  });

  it('rejects invalid ratios', () => {
    expect(() => ratioToCents({ numerator: 0, denominator: 1 })).toThrow(RangeError);
    expect(() => ratioToFrequency(100, { numerator: 1.5, denominator: 1 })).toThrow(RangeError);
  });
});

describe('profile construction', () => {
  it('anchors the five-limit C-major profile to A4', () => {
    expect(noteFrequency('c-major-5-limit', 'c4', 432)).toBeCloseTo(259.2, 8);
    expect(noteFrequency('c-major-5-limit', 'a4', 432)).toBeCloseTo(432, 8);
    expect(noteFrequency('c-major-5-limit', 'c4', 440)).toBeCloseTo(264, 8);
    expect(noteFrequency('c-major-5-limit', 'a4', 440)).toBeCloseTo(440, 8);
  });

  it('keeps interval ratios independent of the reference pitch', () => {
    for (const reference of [415, 432, 440, 442]) {
      const c4 = noteFrequency('c-major-5-limit', 'c4', reference);
      const g4 = noteFrequency('c-major-5-limit', 'g4', reference);
      expect(g4 / c4).toBeCloseTo(3 / 2, 10);
    }
  });

  it('builds the pythagorean profile from fifths only', () => {
    expect(noteFrequency('c-major-pythagorean', 'c4')).toBeCloseTo(256, 8);
    expect(noteFrequency('c-major-pythagorean', 'e4')).toBeCloseTo(324, 8);
    expect(noteFrequency('c-major-pythagorean', 'a4')).toBeCloseTo(432, 8);
  });

  it('builds the five-limit minor profile on A3', () => {
    expect(noteFrequency('a-minor-5-limit', 'a3')).toBeCloseTo(216, 8);
    expect(noteFrequency('a-minor-5-limit', 'c4')).toBeCloseTo(259.2, 8);
    expect(noteFrequency('a-minor-5-limit', 'a4')).toBeCloseTo(432, 8);
  });

  it('adds the harmonic seventh in the seven-limit profile', () => {
    expect(noteFrequency('c-major-7-limit', 'bb4')).toBeCloseTo(453.6, 8);
    expect(noteFrequency('c-major-7-limit', 'b4')).toBeCloseTo(486, 8);
  });

  it('exposes every profile definition as a built profile', () => {
    const profiles = buildProfiles(432);
    expect(profiles).toHaveLength(profileDefinitions.length);
    expect(profiles.map((item) => item.id)).toEqual(profileDefinitions.map((item) => item.id));
    expect(() => buildProfile(profileDefinitions[0]!, 0)).toThrow(RangeError);
  });
});

describe('degree matching', () => {
  const profile = buildProfile(profileDefinitions[0]!, 432);

  it('matches an exact degree with zero cents', () => {
    const match = nearestDegree(profile.notes, 324);
    expect(match?.note.id).toBe('e4');
    expect(match?.cents).toBeCloseTo(0, 8);
    expect(match?.octaveShift).toBe(0);
  });

  it('reports cents in both directions', () => {
    expect(nearestDegree(profile.notes, 324 * Math.pow(2, 10 / 1200))?.cents).toBeCloseTo(10, 6);
    expect(nearestDegree(profile.notes, 324 * Math.pow(2, -10 / 1200))?.cents).toBeCloseTo(-10, 6);
  });

  it('matches across octaves instead of failing', () => {
    const match = nearestDegree(profile.notes, 576);
    expect(match?.note.id).toBe('d4-low');
    expect(match?.octaveShift).toBe(1);
    expect(match?.targetFrequencyHz).toBeCloseTo(576, 8);
  });

  it('prefers the primary position when two positions are equally close', () => {
    const midpoint = 288 * Math.pow(2, 0.5 * Math.log2(291.6 / 288));
    expect(nearestDegree(profile.notes, midpoint)?.note.id).toBe('d4-low');
  });

  it('returns null for invalid input', () => {
    expect(nearestDegree(profile.notes, 0)).toBeNull();
    expect(nearestDegree([], 440)).toBeNull();
  });

  it('computes beat rates between sustained tones', () => {
    expect(beatRateHz(432, 434.5)).toBeCloseTo(2.5, 8);
  });
});

describe('chromatic profile', () => {
  const definition = profileDefinitions.find((item) => item.id === 'c-major-5-limit-chromatic');
  if (!definition) throw new Error('Missing chromatic profile definition');
  const profile = buildProfile(definition, 432);

  it('covers every one of the twelve semitone positions exactly once', () => {
    const positions = profile.notes
      .filter((item) => !item.isAlternative && item.centsFromTonic < 1200)
      .map((item) => Math.round(item.centsFromTonic / 100));
    expect(positions).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('places the black keys at their five-limit frequencies', () => {
    const frequency = (id: string) => profile.notes.find((item) => item.id === id)!.frequencyHz;
    expect(frequency('cs4')).toBeCloseTo(276.48, 8);
    expect(frequency('eb4')).toBeCloseTo(311.04, 8);
    expect(frequency('fs4')).toBeCloseTo(364.5, 8);
    expect(frequency('ab4')).toBeCloseTo(414.72, 8);
    expect(frequency('bb4')).toBeCloseTo(466.56, 8);
  });

  it('matches a played semitone to the right position', () => {
    expect(nearestDegree(profile.notes, 276.48)?.note.id).toBe('cs4');
    expect(nearestDegree(profile.notes, 311.04)?.note.id).toBe('eb4');
    expect(nearestDegree(profile.notes, 414.72)?.note.id).toBe('ab4');
  });

  it('keeps the alternative semitone as its own position', () => {
    expect(nearestDegree(profile.notes, 270)?.note.id).toBe('cs4-alt');
    expect(nearestDegree(profile.notes, 270)?.cents).toBeCloseTo(0, 8);
  });

  it('stays within half a semitone of some position across the octave', () => {
    for (let cents = 0; cents < 1200; cents += 10) {
      const frequencyHz = 259.2 * Math.pow(2, cents / 1200);
      const match = nearestDegree(profile.notes, frequencyHz);
      expect(match).not.toBeNull();
      expect(Math.abs(match!.cents)).toBeLessThanOrEqual(56);
    }
  });
});

describe('cents helpers', () => {
  it('reports zero cents for an exact target', () => {
    expect(centsBetween(259.2, 259.2)).toBeCloseTo(0, 8);
  });

  it('reports a positive deviation for a sharp pitch', () => {
    expect(centsBetween(261.6256, 259.2)).toBeGreaterThan(0);
  });
});

describe('note names and their ratios agree', () => {
  it('does not give two different pitches the same name in one profile', () => {
    // The C-based chromatic profile offered 16/15 and 25/24 both labelled
    // "C♯4". They are 41 cents apart: one of them is a D♭, and a tuner that
    // shows both under one name is telling the player something false.
    // Alternatives are the exception: two intonations of one degree are meant to
    // share a name, and that is the feature. What must not happen is two
    // *different* pitches sharing a name with neither marked as an alternative.
    const chromatic = profileDefinitions.find((item) => item.id === 'c-major-5-limit-chromatic')!;
    const profile = buildProfile(chromatic, 432);
    const primary = profile.notes
      .filter((note) => !note.isAlternative)
      .map((note) => note.label.replace(/\s*·.*$/, '').trim());
    const duplicates = primary.filter((name, index) => primary.indexOf(name) !== index);
    expect(duplicates).toEqual([]);
  });

  it('places 16/15 a diatonic semitone above the tonic, which is a flat degree', () => {
    const chromatic = profileDefinitions.find((item) => item.id === 'c-major-5-limit-chromatic')!;
    const profile = buildProfile(chromatic, 432);
    const step = profile.notes.find((note) => note.id === 'cs4')!;
    // 111.73 cents: a minor second, not an augmented unison.
    expect(step.centsFromTonic).toBeCloseTo(111.73, 1);
    expect(step.label).toContain('♭');
  });
});

describe('every scale has its own degrees as primary', () => {
  it('does not mark the only instance of a degree as an alternative', () => {
    // A scale with no primary third is not a scale. The Pythagorean profile
    // flagged its only E (81/64) as an alternative, so the degree a player
    // reaches for was filed away as a variant of nothing.
    // Scoped to the Western scales, whose degrees are Roman numerals and where
    // every degree is meant to be playable. The shruti lattice is a different
    // model: there each position has its own degree name and a second position
    // for the same svara is legitimately marked as an alternative.
    const roman = /^[IV]+$/;
    for (const definition of profileDefinitions) {
      const profile = buildProfile(definition, 432);
      if (!profile.notes.every((note) => roman.test(note.degree))) continue;
      const primaries = new Set(profile.notes.filter((n) => !n.isAlternative).map((n) => n.degree));
      const all = new Set(profile.notes.map((n) => n.degree));
      for (const degree of all) {
        expect(primaries.has(degree), `${definition.id}: degree ${degree} has no primary note`).toBe(true);
      }
    }
  });

  it('names 64/45 as a flat, because it is a diminished fifth', () => {
    const chromatic = profileDefinitions.find((item) => item.id === 'c-major-5-limit-chromatic')!;
    const profile = buildProfile(chromatic, 432);
    const dim = profile.notes.find((note) => note.id === 'fs4-alt')!;
    expect(dim.centsFromTonic).toBeCloseTo(609.77, 1); // G♭, not F♯ (590.22)
    expect(dim.label).toContain('♭');
  });
});
