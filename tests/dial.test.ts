import { describe, expect, it } from 'vitest';
import { buildDialPositions, findC4ReferenceFrequency, findDialOriginFrequency, frequencyToDialAngle } from '../src/core/dial';
import { buildProfiles } from '../src/data/profiles';

const profiles = buildProfiles(432);
const profile = (id: string) => {
  const result = profiles.find((item) => item.id === id);
  if (!result) throw new Error(`Unknown profile: ${id}`);
  return result;
};

describe('full-octave circular dial geometry', () => {
  it('anchors C4 at the top and closes C5 at the same position', () => {
    expect(frequencyToDialAngle(259.2, 259.2)).toBeCloseTo(0, 10);
    expect(frequencyToDialAngle(518.4, 259.2)).toBeCloseTo(0, 10);
    expect(frequencyToDialAngle(1036.8, 259.2)).toBeCloseTo(0, 10);
  });

  it('maps the current five-limit C-major notes by their actual ratios', () => {
    const cMajor = profile('c-major-5-limit');
    const c4 = findC4ReferenceFrequency(cMajor);
    expect(c4).toBeCloseTo(259.2, 9);
    expect(frequencyToDialAngle(288, c4!)).toBeCloseTo(54.721, 2);
    expect(frequencyToDialAngle(291.6, c4!)).toBeCloseTo(61.173, 2);
    expect(frequencyToDialAngle(324, c4!)).toBeCloseTo(115.894, 2);
    expect(frequencyToDialAngle(432, c4!)).toBeCloseTo(265.308, 2);
    expect(frequencyToDialAngle(486, c4!)).toBeCloseTo(326.481, 2);
  });

  it('keeps the two D4 intonation choices as separate markers', () => {
    const positions = buildDialPositions(profile('c-major-5-limit'));
    const dPositions = positions.filter((position) => position.notes.some((note) => note.id.startsWith('d4-')));
    expect(dPositions).toHaveLength(2);
    expect(dPositions.map((position) => position.label)).toEqual(['D', 'D′']);
    expect(dPositions[0]!.angleDeg).toBeCloseTo(54.721, 2);
    expect(dPositions[1]!.angleDeg).toBeCloseTo(61.173, 2);
  });

  it('shows twelve primary chromatic semitones when alternative readings are hidden', () => {
    const chromatic = profile('c-major-5-limit-chromatic');
    const displayProfile = {
      ...chromatic,
      notes: chromatic.notes.filter((note) => !note.isAlternative),
    };
    const positions = buildDialPositions(displayProfile);

    expect(positions).toHaveLength(12);
    expect(positions.map((position) => position.label)).toEqual([
      'C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B',
    ]);
    const renderedNotes = positions.flatMap((position) => position.notes);
    expect(renderedNotes.map((note) => note.id)).toContain('c5');
    expect(renderedNotes).toHaveLength(13);
  });

  it('uses the A-based CSV profile and merges octave-equivalent A3/A4', () => {
    const positions = buildDialPositions(profile('a-chromatic-5-limit'));
    expect(positions).toHaveLength(12);
    const aPosition = positions.find((position) => position.label === 'A');
    expect(aPosition?.notes.map((note) => note.id)).toEqual(['a3', 'a4']);
    expect(aPosition?.angleDeg).toBeCloseTo(265.308, 2);
  });

  it('keeps the circle unchanged when the reference pitch scales the profile', () => {
    const cMajor440 = buildProfiles(440).find((item) => item.id === 'c-major-5-limit')!;
    const c4 = findC4ReferenceFrequency(cMajor440)!;
    expect(c4).toBeCloseTo(264, 9);
    expect(frequencyToDialAngle(440, c4)).toBeCloseTo(265.308, 2);
  });

  it('renders every built-in profile without losing any note identity', () => {
    for (const item of profiles) {
      const positions = buildDialPositions(item);
      const renderedIds = positions.flatMap((position) => position.notes.map((note) => note.id)).sort();
      const profileIds = item.notes.map((note) => note.id).sort();

      expect(positions.length, item.id).toBeGreaterThan(0);
      expect(renderedIds, item.id).toEqual(profileIds);
      expect(positions.map((position) => position.angleDeg), item.id).toEqual(
        [...positions.map((position) => position.angleDeg)].sort((a, b) => a - b),
      );
    }
  });

  it('rejects invalid frequencies', () => {
    expect(() => frequencyToDialAngle(0, 259.2)).toThrow(RangeError);
    expect(() => frequencyToDialAngle(440, Number.NaN)).toThrow(RangeError);
  });

  it('reports a profile without C4, and still finds its own origin', () => {
    const cMajor = profile('c-major-5-limit');
    const withoutC4 = { ...cMajor, notes: cMajor.notes.filter((note) => note.id !== 'c4' && note.label !== 'C4') };

    // No C4 is invented: the C-specific lookup stays null.
    expect(findC4ReferenceFrequency(withoutC4)).toBeNull();

    // The dial still has an origin - the profile's own base note - so a profile whose
    // base note is a movable Sa renders markers instead of looking broken.
    expect(findDialOriginFrequency(withoutC4)).toBeCloseTo(cMajor.tonicFrequencyHz, 9);
    expect(buildDialPositions(withoutC4).length).toBeGreaterThan(0);
  });

  it('keeps the C4 geometry for every C-based profile', () => {
    // The fallback must not move a single angle for profiles that do have C4.
    for (const item of profiles.filter((entry) => entry.notes.some((note) => note.id === 'c4'))) {
      expect(findDialOriginFrequency(item), item.id).toBeCloseTo(
        findC4ReferenceFrequency(item)!,
        9,
      );
    }
  });
});
