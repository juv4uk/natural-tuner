import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { baseOffsetCents, isMovableSaProfile, retuneProfileToBase } from '../src/core/sa-capture';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';

const yaman = () => buildProfile(ragaProfiles.find((item) => item.id === 'raga-yaman-5lim')!, 432);

describe('movable Sa profile scope', () => {
  it('allows Indian raga and shruti profiles to follow the measured Sa', () => {
    expect(isMovableSaProfile({ id: 'raga-yaman-5lim' })).toBe(true);
    expect(isMovableSaProfile({ id: 'indian-raga-12' })).toBe(true);
    expect(isMovableSaProfile({ id: 'indian-22-shruti' })).toBe(true);
  });

  it('does not transpose named Western pitch profiles', () => {
    expect(isMovableSaProfile({ id: 'c-major-5-limit' })).toBe(false);
    expect(isMovableSaProfile({ id: 'a-minor-5-limit' })).toBe(false);
    expect(isMovableSaProfile({ id: 'c-major-5-limit-chromatic' })).toBe(false);
  });
});

describe('tuning a profile to a measured Sa', () => {
  it('moves the base note to the measured frequency', () => {
    const tuned = retuneProfileToBase(yaman(), 261.7);
    expect(tuned.tonicFrequencyHz).toBeCloseTo(261.7, 9);
  });

  it('keeps every ratio exactly as written', () => {
    const original = yaman();
    const tuned = retuneProfileToBase(original, 261.7);
    tuned.notes.forEach((note, index) => {
      expect(note.ratio).toEqual(original.notes[index]!.ratio);
    });
  });

  it('scales every frequency by the same factor', () => {
    const original = yaman();
    const tuned = retuneProfileToBase(original, 261.7);
    const factor = 261.7 / original.tonicFrequencyHz;
    tuned.notes.forEach((note, index) => {
      expect(note.frequencyHz).toBeCloseTo(original.notes[index]!.frequencyHz * factor, 9);
    });
  });

  it('does not tidy the anchor into a round number', () => {
    // 261.7 Hz is not a rational multiple of 432 in any useful sense; the point is that
    // nothing is rounded to make it look neat.
    const tuned = retuneProfileToBase(yaman(), 261.7);
    expect(tuned.anchor).toEqual(yaman().anchor);
    expect(tuned.tonicFrequencyHz).toBe(261.7);
  });

  it('reports how far the measured Sa sits from the profile base', () => {
    const profile = yaman();
    expect(baseOffsetCents(profile, profile.tonicFrequencyHz)).toBeCloseTo(0, 9);
    // An octave up is 1200 cents, whatever the absolute frequency.
    expect(baseOffsetCents(profile, profile.tonicFrequencyHz * 2)).toBeCloseTo(1200, 9);
  });

  it('reports a small offset as a small number of cents', () => {
    const profile = yaman();
    const cents = baseOffsetCents(profile, profile.tonicFrequencyHz * 2 ** (7 / 1200));
    expect(cents).toBeCloseTo(7, 6);
  });

  it('refuses a meaningless measured frequency', () => {
    expect(() => retuneProfileToBase(yaman(), 0)).toThrow(RangeError);
    expect(() => retuneProfileToBase(yaman(), Number.NaN)).toThrow(RangeError);
    expect(() => baseOffsetCents(yaman(), -5)).toThrow(RangeError);
  });

  it('is reversible: tuning back to the original base restores the frequencies', () => {
    const original = yaman();
    const away = retuneProfileToBase(original, 261.7);
    const back = retuneProfileToBase(away, original.tonicFrequencyHz);
    back.notes.forEach((note, index) => {
      expect(note.frequencyHz).toBeCloseTo(original.notes[index]!.frequencyHz, 6);
    });
  });

  it('works for every built-in profile', () => {
    for (const definition of profileDefinitions) {
      const profile = buildProfile(definition, 432);
      const tuned = retuneProfileToBase(profile, 200);
      expect(tuned.tonicFrequencyHz, definition.id).toBe(200);
      expect(tuned.notes.every((note) => note.frequencyHz > 0), definition.id).toBe(true);
    }
  });
});
