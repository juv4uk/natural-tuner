import { describe, expect, it } from 'vitest';
import { dialSpacingError, stepMap } from '../src/core/step-map';

/** A-based 5-limit chromatic table, as in src/data/profiles.ts. */
const A_BASED = (
  [
    ['A', 1, 1],
    ['A♯', 25, 24],
    ['B', 9, 8],
    ['C', 6, 5],
    ['C♯', 5, 4],
    ['D', 4, 3],
    ['D♯', 45, 32],
    ['E', 3, 2],
    ['F', 8, 5],
    ['F♯', 5, 3],
    ['G', 9, 5],
    ['G♯', 15, 8],
  ] as [string, number, number][]
).map(([label, n, d]) => ({ label, frequencyHz: (432 * n) / d }));

describe('step map', () => {
  const map = stepMap(A_BASED);

  it('reproduces the step sizes a player actually hears', () => {
    // The numbers the owner quoted for the A-based table: 70.7, 133.2, 111.7 cents.
    expect(map.steps[0].cents).toBeCloseTo(70.67, 1); // A -> A♯, 25/24
    expect(map.steps[1].cents).toBeCloseTo(133.24, 1); // A♯ -> B, 27/25
    expect(map.steps[2].cents).toBeCloseTo(111.73, 1); // B -> C, 16/15
    expect(map.steps[3].cents).toBeCloseTo(70.67, 1); // C -> C♯, 25/24
  });

  it('says the octave is uneven, and by how much', () => {
    expect(map.isEven).toBe(false);
    expect(map.narrowestCents).toBeCloseTo(70.67, 1);
    expect(map.widestCents).toBeCloseTo(133.24, 1);
    expect(map.spreadCents).toBeCloseTo(62.57, 1);
  });

  it('labels steps as narrow, wide or even against the semitone', () => {
    expect(map.steps[0].kind).toBe('narrow');
    expect(map.steps[1].kind).toBe('wide');
    // D -> D♯ is 45/32 over 4/3: 92.18 cents, inside the five-cent tolerance? No -
    // it is narrow, and the map must say so rather than round to even.
    const dSharp = map.steps.find((s) => s.fromLabel === 'D' && s.toLabel === 'D♯');
    expect(dSharp!.cents).toBeCloseTo(92.18, 1);
    expect(dSharp!.kind).toBe('narrow');
  });

  it('calls 12-TET even', () => {
    const tet = Array.from({ length: 13 }, (_, i) => ({
      label: `${i}`,
      frequencyHz: 432 * Math.pow(2, i / 12),
    }));
    const tetMap = stepMap(tet);
    expect(tetMap.isEven).toBe(true);
    expect(tetMap.spreadCents).toBeLessThan(1e-6);
  });

  it('survives one note or none without inventing steps', () => {
    expect(stepMap([]).steps).toHaveLength(0);
    expect(stepMap([{ label: 'A', frequencyHz: 432 }]).steps).toHaveLength(0);
    expect(stepMap([]).isEven).toBe(true);
  });

  it('ignores notes with nonsense frequencies', () => {
    const map = stepMap([
      { label: 'A', frequencyHz: 432 },
      { label: 'bad', frequencyHz: Number.NaN },
      { label: 'E', frequencyHz: 648 },
    ]);
    expect(map.steps).toHaveLength(1);
    expect(map.steps[0].cents).toBeCloseTo(701.96, 1);
  });
});

describe('dial spacing error', () => {
  it('shows how far the even dial drifts from the real pitches', () => {
    const errors = dialSpacingError(A_BASED);
    expect(errors).toHaveLength(A_BASED.length - 1);
    // Twelve notes make eleven steps, so the table spans a major seventh, not an
    // octave: 1088.27 cents against the dial's 1100. The drift is real but small -
    // which is why the even dial still reads correctly for this profile.
    const last = errors[errors.length - 1];
    expect(last.errorCents).toBeCloseTo(-11.73, 1);
    // The worst drift is not at the end: the accumulated error peaks partway round
    // and comes back, because the narrow steps and the wide steps cancel. A quarter
    // of a semitone is audible, so the even dial is wrong enough to matter.
    const worst = errors.reduce((a, b) => (Math.abs(b.errorCents) > Math.abs(a.errorCents) ? b : a));
    expect(Math.abs(worst.errorCents)).toBeCloseTo(29.33, 1);
    expect(worst.label).toBeTruthy();
  });

  it('is zero for an equal-tempered table', () => {
    const tet = Array.from({ length: 12 }, (_, i) => ({
      label: `${i}`,
      frequencyHz: 432 * Math.pow(2, i / 12),
    }));
    for (const error of dialSpacingError(tet)) {
      expect(Math.abs(error.errorCents)).toBeLessThan(1e-6);
    }
  });
});
