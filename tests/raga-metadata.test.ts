import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { ragaProfiles } from '../src/data/ragas';

const built = ragaProfiles.map((definition) => buildProfile(definition, 432));

describe('raga metadata', () => {
  it('is present on every raga profile', () => {
    for (const profile of built) {
      expect(profile.raga, profile.id).toBeDefined();
    }
  });

  it('is absent from Western profiles', () => {
    // A C-major scale is not a raga; attaching Hindustani metadata to it would
    // invite exactly the confusion this feature exists to prevent.
    const cMajor = buildProfile(
      {
        id: 'probe',
        name: 'probe',
        description: '',
        tonicLabel: 'C4',
        anchor: { numerator: 5, denominator: 3 },
        source: 'probe',
        notes: [{ id: 'c4', degree: 'I', label: 'C4', octave: 4, ratio: { numerator: 1, denominator: 1 } }],
      },
      432,
    );
    expect(cMajor.raga).toBeUndefined();
  });

  it('names only degrees the profile actually contains', () => {
    // Aroha that mentions a degree the ratio table does not have would be a
    // sequence a player cannot play.
    for (const profile of built) {
      const degrees = new Set(profile.notes.map((note) => note.degree));
      for (const degree of [...profile.raga!.aroha, ...profile.raga!.avaroha]) {
        expect(degrees.has(degree), `${profile.id}: aroha/avaroha names ${degree}`).toBe(true);
      }
    }
  });

  it('points vaadi and samvadi at degrees that exist', () => {
    for (const profile of built) {
      const degrees = new Set(profile.notes.map((note) => note.degree));
      expect(degrees.has(profile.raga!.vaadi), `${profile.id}: vaadi`).toBe(true);
      expect(degrees.has(profile.raga!.samvadi), `${profile.id}: samvadi`).toBe(true);
    }
  });

  it('starts aroha at Sa and avaroha at the upper Sa', () => {
    for (const profile of built) {
      expect(profile.raga!.aroha[0], profile.id).toBe('S');
      expect(profile.raga!.avaroha[0], profile.id).toBe("S'");
    }
  });

  it('ends both directions on the tonic, so the circle closes', () => {
    for (const profile of built) {
      expect(profile.raga!.aroha.at(-1), profile.id).toBe("S'");
      expect(profile.raga!.avaroha.at(-1), profile.id).toBe('S');
    }
  });

  it('carries a confidence note, because every field is school-dependent', () => {
    for (const profile of built) {
      expect(profile.raga!.confidence.length, profile.id).toBeGreaterThan(80);
    }
  });

  it('states that Todi vaadi and samvadi are the least settled field', () => {
    // Sources genuinely disagree here; presenting the majority reading without
    // saying so would turn an editorial choice into a tradition.
    const todi = built.find((profile) => profile.id === 'raga-miyan-ki-todi-5lim')!;
    expect(todi.raga!.confidence).toMatch(/найменш усталене/);
  });

  it('states that Yaman aroha is a choice, not the single tradition', () => {
    const yaman = built.find((profile) => profile.id === 'raga-yaman-5lim')!;
    expect(yaman.raga!.confidence).toMatch(/спірна|вибір/);
    expect(yaman.raga!.confidence).toMatch(/Бгаткгандe/);
  });

  it('records a pakad and a time for every raga, as the sources give them', () => {
    for (const profile of built) {
      expect(profile.raga!.pakad, profile.id).toBeTruthy();
      expect(profile.raga!.time, profile.id).toBeTruthy();
    }
  });

  it('marks Yaman as asymmetric: Pa is skipped on the way up', () => {
    const yaman = built.find((profile) => profile.id === 'raga-yaman-5lim')!;
    expect(yaman.raga!.aroha).not.toContain('P');
    expect(yaman.raga!.avaroha).toContain('P');
  });

  it('marks Bhairav as symmetric', () => {
    const bhairav = built.find((profile) => profile.id === 'raga-bhairav-5lim')!;
    expect([...bhairav.raga!.aroha].reverse()).toEqual(bhairav.raga!.avaroha);
  });

  it('keeps the vaadi and samvadi the ratio sources already named', () => {
    // The `source` strings were written before this metadata existed; if the two
    // ever disagree, one of them is wrong and a reader cannot tell which.
    for (const profile of built) {
      expect(profile.source.toLowerCase(), profile.id).toContain('ваді');
    }
  });
});
