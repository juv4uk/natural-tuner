import { describe, expect, it } from 'vitest';
import { selectableNotes } from '../src/core/tuner-selection';
import { buildProfiles } from '../src/data/profiles';

const profiles = buildProfiles(432);

const chromatic = profiles.find((profile) => profile.id === 'c-major-5-limit-chromatic')!;
const twelveSwara = profiles.find((profile) => profile.id === 'indian-raga-12')!;
const twentyTwoShruti = profiles.find((profile) => profile.id === 'indian-22-shruti')!;

describe('profile-aware note selection', () => {
  it('offers one primary position for each semitone in the chromatic profile', () => {
    const notes = selectableNotes(chromatic);
    const withinOctave = notes.filter((note) => note.centsFromTonic < 1200);

    expect(notes.some((note) => note.isAlternative)).toBe(false);
    expect(
      withinOctave.map((note) => Math.round(note.centsFromTonic / 100)),
    ).toEqual(Array.from({ length: 12 }, (_, index) => index));
  });

  it('keeps the twelve-swara raga profile as authored', () => {
    expect(selectableNotes(twelveSwara)).toEqual(
      twelveSwara.notes.filter((note) => !note.isAlternative),
    );
  });

  it('keeps every documented position in the 22-shruti research profile', () => {
    // These rows are marked isAlternative in the data because they are
    // neighbouring shruti readings, not because the player should lose them.
    expect(twentyTwoShruti.notes).toHaveLength(24);
    expect(twentyTwoShruti.notes.filter((note) => note.isAlternative)).toHaveLength(11);
    expect(selectableNotes(twentyTwoShruti)).toEqual(twentyTwoShruti.notes);
    expect(selectableNotes(twentyTwoShruti)).toHaveLength(24);
  });

  it('preserves both published readings of the disputed tivra Ma position', () => {
    const notes = selectableNotes(twentyTwoShruti);
    const disputed = notes.filter((note) =>
      note.id === 'tivra-ma-upper-729' || note.id === 'tivra-ma-upper-64',
    );

    expect(disputed.map((note) => `${note.ratio.numerator}/${note.ratio.denominator}`))
      .toEqual(['729/512', '64/45']);
  });
});
