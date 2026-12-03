import { describe, expect, it } from 'vitest';
import { buildProfile, nearestDegree } from '../src/core/scale';
import { profileDefinitions } from '../src/data/profiles';

/**
 * The overtone principle, taken from overtone flutes and applied to a tube that
 * is closed at the reed: the series is odd-only, so the first overblow is a
 * twelfth and the "scale" is really a chord. The profile exists so a player can
 * see which harmonic they reached — which is the pre-drill diagnostic.
 */
const definition = profileDefinitions.find((item) => item.id === 'odd-harmonics')!;
const profile = buildProfile(definition, 177.5);

describe('odd harmonics of a stopped tube', () => {
  it('uses only odd multiples of the fundamental', () => {
    const multiples = profile.notes.map((note) => note.ratio.numerator / note.ratio.denominator);
    expect(multiples).toEqual([1, 3, 5, 7, 9, 11, 13]);
  });

  it('puts the first overblow a twelfth above the fundamental, not an octave', () => {
    // 1902 cents = 19.02 semitones. This is the whole difference between an
    // overtone flute (open pipe, octave) and our tube (closed, twelfth).
    const third = profile.notes.find((note) => note.id === 'h3')!;
    expect(third.centsFromTonic).toBeCloseTo(1902.0, 0);
    expect(third.frequencyHz).toBeCloseTo(532.5, 1);
  });

  it('computes the series from the measured fundamental', () => {
    expect(profile.notes.map((note) => Number(note.frequencyHz.toFixed(1))))
      .toEqual([177.5, 532.5, 887.5, 1242.5, 1597.5, 1952.5, 2307.5]);
  });

  it('marks the harmonics that cannot serve as scale degrees', () => {
    // 11 and 13 are 49 and 41 cents away from any tempered degree; 7 is a
    // stylistic choice. The context says so, so a player is not misled into
    // treating them as notes of a scale.
    for (const id of ['h11', 'h13']) {
      const note = profile.notes.find((item) => item.id === id)!;
      expect(note.context ?? '').toMatch(/не вживається/);
    }
    expect(profile.notes.find((note) => note.id === 'h7')!.context).toMatch(/не ступінь/);
  });

  it('matches a played harmonic to its own degree', () => {
    const match = nearestDegree(profile.notes, 532.5);
    expect(match?.note.id).toBe('h3');
    expect(match?.cents).toBeCloseTo(0, 6);
  });

  it('is diagnostic, so it is not the default profile', () => {
    expect(profileDefinitions[0]!.id).not.toBe('odd-harmonics');
  });
});
