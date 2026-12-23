import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { profileDefinitions } from '../src/data/profiles';

/**
 * The interval table transcribed from the video's cover frame
 * (address in `docs/faar/frames/README.md`). Written out here so the CSV and the app
 * profile have something to be checked against that is not themselves.
 */
const FROM_THE_FRAME: ReadonlyArray<readonly [string, string]> = [
  ['A', '1/1'],
  ['A#', '25/24'],
  ['B', '9/8'],
  ['C', '6/5'],
  ['C#', '5/4'],
  ['D', '4/3'],
  ['D#', '45/32'],
  ['E', '3/2'],
  ['F', '8/5'],
  ['F#', '5/3'],
  ['G', '9/5'],
  ['G#', '15/8'],
  // The octave closes the table on screen; the CSV stops at G# because the
  // octave is the next position's 1/1, not a separate row.
];

function csvRows(): string[][] {
  const text = readFileSync(resolve(process.cwd(), 'docs/data/nat-tuning-table.csv'), 'utf8');
  return text
    .split('\n')
    // The file ends with a row of empty cells; a line with no note is padding,
    // not a position.
    .filter((line) => line.trim().length > 0 && line.split(',')[0]!.trim().length > 0)
    .map((line) => line.split(','));
}

describe('the FaaR tuning table', () => {
  it('matches the video frame note by note', () => {
    const rows = csvRows();
    expect(rows).toHaveLength(FROM_THE_FRAME.length);
    rows.forEach((row, index) => {
      const [note, ratio] = FROM_THE_FRAME[index]!;
      expect(row[0]!.trim(), `row ${index} note`).toBe(note);
      expect(row[1]!.trim(), `row ${index} ratio`).toBe(ratio);
    });
  });

  it('has frequencies that follow from the ratio and the base', () => {
    // Column 2 is A0 = 27 Hz, column 6 is A4 = 432 Hz. A table whose numbers do
    // not follow from its own ratios is a transcription error waiting to be
    // copied into the app.
    const rows = csvRows();
    for (const [column, base] of [[2, 27], [6, 432]] as const) {
      for (const row of rows) {
        const [numerator, denominator] = row[1]!.split('/').map(Number);
        const expected = base * (numerator! / denominator!);
        expect(Number(row[column]), `${row[0]} column ${column}`).toBeCloseTo(expected, 3);
      }
    }
  });

  it('is the same twelve positions the app ships as a-chromatic-5-limit', () => {
    const definition = profileDefinitions.find((item) => item.id === 'a-chromatic-5-limit')!;
    const profile = buildProfile(definition, 432);
    const ratios = profile.notes.map((note) => `${note.ratio.numerator}/${note.ratio.denominator}`);
    // The profile runs A3 to A4 inclusive: the twelve frame rows plus the octave.
    expect(ratios).toEqual([...FROM_THE_FRAME.map(([, ratio]) => ratio), '2/1']);
  });
});

describe('the analysis document keeps up with the verification', () => {
  const document = readFileSync(resolve(process.cwd(), 'docs/FAAR_VIDEO_ANALYSIS.md'), 'utf8');

  it('no longer says the table is unverified', () => {
    // These sentences were true before the frame was read and became false
    // after. A document that keeps apologising for a gap it no longer has is
    // its own kind of inaccuracy.
    for (const stale of [
      'still requires a direct transcription',
      'records the omission rather than guessing',
      'Until each label is independently checked',
    ]) {
      expect(document, stale).not.toContain(stale);
    }
  });

  it('links the frame it was verified against', () => {
    expect(document).toContain('https://i.ytimg.com/vi/NFxDcsCMMnM/maxresdefault.jpg');
  });
});
