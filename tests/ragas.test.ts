import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { ragaProfiles } from '../src/data/ragas';
import { profileDefinitions } from '../src/data/profiles';

describe('Indian ragas as rational ratios', () => {
  it('exposes three ragas', () => {
    expect(ragaProfiles.map((item) => item.id)).toEqual([
      'raga-yaman-5lim',
      'raga-bhairav-5lim',
      'raga-miyan-ki-todi-5lim',
    ]);
  });

  it('registers them as built-in profiles', () => {
    for (const raga of ragaProfiles) {
      expect(profileDefinitions.some((item) => item.id === raga.id), raga.id).toBe(true);
    }
  });

  it('carries a source on every raga, because a reconstruction is not a standard', () => {
    for (const raga of ragaProfiles) {
      expect(raga.source.length, raga.id).toBeGreaterThan(40);
      expect(raga.source, raga.id).toMatch(/реконструкц|проєктний вибір/);
    }
  });

  it('starts every raga at Sa, which is 1/1 by definition', () => {
    for (const raga of ragaProfiles) {
      expect(raga.notes[0]!.ratio, raga.id).toEqual({ numerator: 1, denominator: 1 });
      expect(raga.tonicLabel, raga.id).toMatch(/^Sa/);
    }
  });

  it('keeps Sa at C4 when A4 is 432, so the anchor is A4/Sa', () => {
    // anchor 5/3 means A4 sits a pure major sixth above C4; 432 / (5/3) = 259.2 Hz.
    const yaman = buildProfile(ragaProfiles[0]!, 432);
    expect(yaman.tonicFrequencyHz).toBeCloseTo(259.2, 9);
  });

  it('rescales with the reference pitch and changes no ratio', () => {
    for (const raga of ragaProfiles) {
      const at432 = buildProfile(raga, 432);
      const at415 = buildProfile(raga, 415);
      at432.notes.forEach((note, index) => {
        expect(at415.notes[index]!.ratio, raga.id).toEqual(note.ratio);
        expect(at415.notes[index]!.frequencyHz / note.frequencyHz, raga.id).toBeCloseTo(415 / 432, 9);
      });
    }
  });

  it('places Yaman Ga at 5/4 and its alternative a comma away', () => {
    const yaman = ragaProfiles[0]!;
    const ga = yaman.notes.find((note) => note.id === 'g4')!;
    const gaAlt = yaman.notes.find((note) => note.id === 'g4-pyth')!;
    expect(ga.ratio).toEqual({ numerator: 5, denominator: 4 });
    expect(gaAlt.ratio).toEqual({ numerator: 81, denominator: 64 });
    expect(gaAlt.isAlternative).toBe(true);
  });

  it('states the comma as 81/80 between the two readings', () => {
    // 81/64 ÷ 5/4 = 81/80, which is about 21.5 cents. The two readings differ by
    // exactly that, and the profile shows both rather than choosing silently.
    const yaman = ragaProfiles[0]!;
    const ga = yaman.notes.find((note) => note.id === 'g4')!;
    const gaAlt = yaman.notes.find((note) => note.id === 'g4-pyth')!;
    const ratio =
      (gaAlt.ratio.numerator / gaAlt.ratio.denominator) /
      (ga.ratio.numerator / ga.ratio.denominator);
    expect(ratio).toBeCloseTo(81 / 80, 12);
    expect(1200 * Math.log2(ratio)).toBeCloseTo(21.51, 1);
  });

  it('does not include Darbari, whose Ga has no single pitch', () => {
    expect(ragaProfiles.some((item) => item.id.includes('darbari'))).toBe(false);
  });

  it('uses only reduced positive integer ratios', () => {
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    for (const raga of ragaProfiles) {
      for (const note of raga.notes) {
        const { numerator, denominator } = note.ratio;
        expect(Number.isSafeInteger(numerator) && numerator > 0, `${raga.id}/${note.id}`).toBe(true);
        expect(Number.isSafeInteger(denominator) && denominator > 0, `${raga.id}/${note.id}`).toBe(true);
        expect(gcd(numerator, denominator), `${raga.id}/${note.id}`).toBe(1);
      }
    }
  });

  it('gives every note a unique id inside its profile', () => {
    for (const raga of ragaProfiles) {
      const ids = raga.notes.map((note) => note.id);
      expect(new Set(ids).size, raga.id).toBe(ids.length);
    }
  });
});
