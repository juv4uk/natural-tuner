import { describe, expect, it } from 'vitest';
import { buildProfiles } from '../src/data/profiles';
import { buildDialPositions } from '../src/core/dial';

const profiles = buildProfiles(432);
const raga = profiles.find((item) => item.id === 'indian-raga-12')!;
const shruti = profiles.find((item) => item.id === 'indian-22-shruti')!;

function cents(profile: typeof raga, noteId: string): number {
  const note = profile.notes.find((item) => item.id === noteId)!;
  return 1200 * Math.log2(note.ratio.numerator / note.ratio.denominator);
}

describe('Indian tuning profiles', () => {
  it('keeps Sa at the ratio origin, so the whole set is movable', () => {
    expect(raga.notes.find((note) => note.id === 'sa')!.ratio).toEqual({ numerator: 1, denominator: 1 });
    expect(shruti.notes.find((note) => note.id === 'sa')!.ratio).toEqual({ numerator: 1, denominator: 1 });
  });

  it('is built from the three steps of the 22-shruti reconstruction', () => {
    // 25/24 (70.7¢) is the komal→shuddha Ga interval; 81/80 (21.5¢) separates
    // a degree and its nearby alternative. 256/243 (90.2¢) is Sa→lower komal Re.
    const semitoneDown = cents(raga, 'suddha-ga') - cents(raga, 'komal-ga');
    expect(semitoneDown).toBeCloseTo(70.7, 1); // 6/5 → 5/4 is 25/24
    const wholeTone = cents(raga, 'suddha-ma') - cents(raga, 'suddha-ga');
    expect(wholeTone).toBeCloseTo(111.7, 1); // 5/4 → 4/3 is 16/15

    const lowerKomalRe = cents(shruti, 'komal-re-lower');
    expect(lowerKomalRe).toBeCloseTo(90.2, 1); // Sa → 256/243 lower komal Re

    const komalRe = shruti.notes.filter((note) => note.degree.startsWith('komal Re'));
    expect(komalRe).toHaveLength(2);
    const comma = 1200 * Math.log2(
      (komalRe[0]!.ratio.numerator / komalRe[0]!.ratio.denominator) /
        (komalRe[1]!.ratio.numerator / komalRe[1]!.ratio.denominator),
    );
    expect(Math.abs(comma)).toBeCloseTo(21.5, 1); // 81/80, the syntonic comma
  });

  it('encodes the disputed thirteenth position twice instead of choosing silently', () => {
    const values = shruti.notes
      .filter((note) => note.ratio.numerator === 729 || note.ratio.numerator === 64)
      .map((note) => `${note.ratio.numerator}/${note.ratio.denominator}`);
    expect(values).toContain('729/512');
    expect(values).toContain('64/45');
  });

  it('names its source, so a reconstruction is never mistaken for a treatise', () => {
    expect(raga.source).toContain('Oke');
    expect(raga.source).toContain('1929');
    expect(raga.description.toLowerCase()).toContain('реконструкц');
  });

  it('gives both Indian profiles a working dial', () => {
    // The dial used to require a C4 note; these profiles keep C4 as Sa so the
    // circle still means the same thing across every profile.
    expect(buildDialPositions(raga).length).toBeGreaterThanOrEqual(12);
    expect(buildDialPositions(shruti).length).toBeGreaterThanOrEqual(20);
  });

  it('shows the 81/80 neighbours as separate markers, not merged', () => {
    const positions = buildDialPositions(shruti);
    const dFlat = positions.filter((position) =>
      position.notes.some((note) => note.label.startsWith('D♭')),
    );
    expect(dFlat).toHaveLength(2);
    expect(dFlat.map((position) => position.label).sort()).toEqual(['D♭', 'D♭′']);
  });
});
