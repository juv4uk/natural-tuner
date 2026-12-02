import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { profileDefinitions } from '../src/data/profiles';

interface TableRow {
  label: string;
  ratio: string;
  frequencies: number[];
}

function loadTable(): TableRow[] {
  const path = fileURLToPath(new URL('../docs/data/nat-tuning-table.csv', import.meta.url));
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.split(',').map((cell) => cell.trim()))
    .filter((cells) => (cells[0] ?? '').length > 0 && (cells[1] ?? '').includes('/'))
    .map((cells) => ({
      label: cells[0]!,
      ratio: cells[1]!,
      frequencies: cells
        .slice(2)
        .filter((cell) => cell.length > 0)
        .map(Number),
    }));
}

describe('nat.csv tuning table', () => {
  const table = loadTable();
  const definition = profileDefinitions.find((item) => item.id === 'a-chromatic-5-limit');
  if (!definition) throw new Error('Missing A chromatic profile definition');
  const profile = buildProfile(definition, 432);

  it('parses twelve chromatic positions', () => {
    expect(table).toHaveLength(12);
    expect(table.map((row) => row.label)).toEqual([
      'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#',
    ]);
  });

  it('names nat.csv as an A-starting table, not as A minor', () => {
    expect(definition.name).toBe('A-стартова хроматична таблиця · 5-limit');
    expect(definition.description).not.toMatch(/ля-мінор|A-мінор|A-minor/i);
    expect(profile.tonicLabel).toBe('A3'); // v1 field stores the table origin/base note.
    expect(profile.tonicFrequencyHz).toBeCloseTo(216, 9);
    expect(profile.notes.find((item) => item.id === 'fs4')?.frequencyHz).toBeCloseTo(360, 9);
    expect(profile.notes.find((item) => item.id === 'fs4')!.frequencyHz / 2).toBeCloseTo(180, 9);
  });

  it('reproduces the A3 octave column exactly', () => {
    expect(profile.notes).toHaveLength(table.length + 1);
    table.forEach((row, index) => {
      const note = profile.notes[index]!;
      expect(note.ratio).toEqual({
        numerator: Number(row.ratio.split('/')[0]),
        denominator: Number(row.ratio.split('/')[1]),
      });
      expect(note.frequencyHz).toBeCloseTo(row.frequencies[3]!, 9);
    });
    expect(profile.notes.at(-1)?.frequencyHz).toBeCloseTo(432, 9);
  });

  it('scales every further column by whole octaves', () => {
    for (const row of table) {
      row.frequencies.forEach((frequency, octave) => {
        expect(frequency).toBeCloseTo(row.frequencies[3]! * Math.pow(2, octave - 3), 9);
      });
    }
  });

  it('lands A4 on the configured reference pitch', () => {
    expect(buildProfile(definition, 440).notes.at(-1)?.frequencyHz).toBeCloseTo(440, 9);
    expect(buildProfile(definition, 415).notes.at(-1)?.frequencyHz).toBeCloseTo(415, 9);
  });

  it('keeps the sharp spelling distinct from the C-based chromatic profile', () => {
    const cChromatic = profileDefinitions.find((item) => item.id === 'c-major-5-limit-chromatic')!;
    const cProfile = buildProfile(cChromatic, 432);
    const cSharp = cProfile.notes.find((item) => item.id === 'cs4')!;
    const aSharpC = profile.notes.find((item) => item.id === 'cs4')!;
    expect(cSharp.frequencyHz).toBeCloseTo(276.48, 9); // 16/15 above C
    expect(aSharpC.frequencyHz).toBeCloseTo(270, 9); // 25/24 above C
  });

  it('serves the same table from public/ without drift', () => {
    const published = fileURLToPath(new URL('../public/data/nat-tuning-table.csv', import.meta.url));
    const normalize = (value: string) => value.replace(/\r\n/g, '\n');
    expect(normalize(readFileSync(published, 'utf8'))).toBe(
      normalize(readFileSync(fileURLToPath(new URL('../docs/data/nat-tuning-table.csv', import.meta.url)), 'utf8')),
    );
  });
});
