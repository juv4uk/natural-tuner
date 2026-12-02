import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { baseOffsetCents, retuneProfileToBase } from '../src/core/sa-capture';
import { indianProfileDefinitions } from '../src/data/indian';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';

const yaman = () => buildProfile(ragaProfiles.find((item) => item.id === 'raga-yaman-5lim')!, 432);

describe('absolute Sa options', () => {
  it('uses the measured Sa for a raga independently of the A4 reference', () => {
    const definition = ragaProfiles.find((item) => item.id === 'raga-yaman-5lim')!;
    const at432 = buildProfile(definition, 432, { saFrequencyHz: 261.7, saSource: 'measured' });
    const at440 = buildProfile(definition, 440, { saFrequencyHz: 261.7, saSource: 'measured' });

    expect(at432.tonicFrequencyHz).toBeCloseTo(261.7, 9);
    expect(at440.tonicFrequencyHz).toBeCloseTo(261.7, 9);
    expect(at432.saSource).toBe('measured');
    expect(at440.notes.map((note) => note.frequencyHz)).toEqual(
      at432.notes.map((note) => note.frequencyHz),
    );
  });

  it('also applies Sa to the independent 12-degree and 22-shruti Indian grids', () => {
    for (const definition of indianProfileDefinitions) {
      const built = buildProfile(definition, 432, {
        saFrequencyHz: 264.3,
        saSource: 'measured',
      });
      expect(built.tonicFrequencyHz, definition.id).toBeCloseTo(264.3, 9);
      expect(built.saSource, definition.id).toBe('measured');
      expect(built.notes[0]!.ratio, definition.id).toEqual({ numerator: 1, denominator: 1 });
    }
  });

  it('does not transpose Western profiles when a Sa option is present', () => {
    const cMajor = profileDefinitions.find((item) => item.id === 'c-major-5-limit')!;
    const built = buildProfile(cMajor, 432, {
      saFrequencyHz: 261.7,
      saSource: 'measured',
    });
    const c4 = built.notes.find((note) => note.id === 'c4')!;

    expect(c4.frequencyHz).toBeCloseTo(259.2, 9);
    expect(built.tonicFrequencyHz).toBeCloseTo(259.2, 9);
    expect(built.saSource).toBe('a4-anchor');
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
