import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { profileDefinitions } from '../src/data/profiles';
import {
  findTableDrift,
  importTuningTable,
  parseTuningTableCsv,
  tableRowsToProfile,
} from '../src/core/table-import';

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
    const cFlat = cProfile.notes.find((item) => item.id === 'cs4')!;
    const aSharpC = profile.notes.find((item) => item.id === 'cs4')!;
    expect(cFlat.frequencyHz).toBeCloseTo(276.48, 9); // 16/15 above C — D♭, not C♯
    expect(aSharpC.frequencyHz).toBeCloseTo(270, 9); // 25/24 above C — C♯ proper
  });

  it('serves the same table from public/ without drift', () => {
    const published = fileURLToPath(new URL('../public/data/nat-tuning-table.csv', import.meta.url));
    const normalize = (value: string) => value.replace(/\r\n/g, '\n');
    expect(normalize(readFileSync(published, 'utf8'))).toBe(
      normalize(readFileSync(fileURLToPath(new URL('../docs/data/nat-tuning-table.csv', import.meta.url)), 'utf8')),
    );
  });
});

describe('arbitrary CSV tuning table import', () => {
  const csv = [
    '# власна таблиця музиканта',
    'C,1/1,261.63',
    'D,9/8,294.33',
    'E,5/4,327.03',
    '',
    'F,4/3,349.23',
  ].join('\n');

  it('parses a table that is not nat.csv', () => {
    const rows = parseTuningTableCsv(csv);
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.label)).toEqual(['C', 'D', 'E', 'F']);
    expect(rows[1]!.ratio).toEqual({ numerator: 9, denominator: 8 });
    expect(rows[1]!.frequenciesHz).toEqual([294.33]);
  });

  it('reads a bare integer ratio as n/1', () => {
    const rows = parseTuningTableCsv('A,1\nB,2');
    expect(rows.map((row) => row.ratio)).toEqual([
      { numerator: 1, denominator: 1 },
      { numerator: 2, denominator: 1 },
    ]);
  });

  it('builds a profile whose ratios are exact and whose frequencies follow the anchor', () => {
    const definition = importTuningTable(csv, {
      id: 'own-table',
      name: 'Власна таблиця',
      source: 'Файл музиканта, 2026-12-02',
      anchor: { numerator: 2, denominator: 1 },
    });
    const profile = buildProfile(definition, 432);
    expect(profile.notes).toHaveLength(4);
    expect(profile.notes[1]!.ratio).toEqual({ numerator: 9, denominator: 8 });
    // A4 is one octave above the table origin, so the origin sits at 216 Hz.
    expect(profile.tonicFrequencyHz).toBeCloseTo(216, 9);
    expect(profile.notes[1]!.frequencyHz).toBeCloseTo(216 * (9 / 8), 9);
    expect(profile.source).toBe('Файл музиканта, 2026-12-02');
  });

  it('says in source when the anchor was assumed rather than given', () => {
    const definition = importTuningTable(csv, {
      id: 'own-table',
      name: 'Власна таблиця',
      source: 'Файл музиканта',
    });
    expect(definition.anchor).toEqual({ numerator: 1, denominator: 1 });
    expect(definition.source).toContain('припускає A4 = 1/1');
  });

  it('does not invent an anchor when one was given', () => {
    const definition = importTuningTable(csv, {
      id: 'own-table',
      name: 'Власна таблиця',
      source: 'Файл музиканта',
      anchor: { numerator: 5, denominator: 3 },
    });
    expect(definition.source).not.toContain('припускає');
  });

  it('takes the first row as the origin label', () => {
    const definition = importTuningTable(csv, {
      id: 'own-table',
      name: 'Власна таблиця',
      source: 'Файл музиканта',
    });
    expect(definition.tonicLabel).toBe('C');
  });

  it('reduces a ratio without changing its value', () => {
    const definition = importTuningTable('C,2/2\nD,18/16', {
      id: 'own-table',
      name: 'Власна таблиця',
      source: 'Файл музиканта',
    });
    expect(definition.notes.map((note) => note.ratio)).toEqual([
      { numerator: 1, denominator: 1 },
      { numerator: 9, denominator: 8 },
    ]);
  });

  it('keeps a label that is not a note name', () => {
    const definition = importTuningTable('початок,1/1\nдруга,9/8', {
      id: 'own-table',
      name: 'Власна таблиця',
      source: 'Файл музиканта',
    });
    expect(definition.notes.map((note) => note.label)).toEqual(['початок', 'друга']);
    expect(definition.notes.every((note) => note.octave === 0)).toBe(true);
  });

  it('skips a separator row of empty cells', () => {
    // docs/data/nat-tuning-table.csv ends with one; treating it as a degree would
    // break the import of the project's own canonical table.
    const rows = parseTuningTableCsv('C,1/1\nD,9/8\n,,,,,');
    expect(rows).toHaveLength(2);
  });

  it('still rejects a row that is empty only in the first column', () => {
    expect(() => parseTuningTableCsv('C,1/1\n,9/8')).toThrow(/перша колонка/);
  });

  it('rejects a malformed ratio instead of guessing', () => {
    expect(() => parseTuningTableCsv('C,1/1\nD,whole-tone')).toThrow(/не є дробом/);
  });

  it('rejects a zero denominator', () => {
    expect(() => parseTuningTableCsv('C,1/0\nD,9/8')).toThrow(/знаменник/);
  });

  it('rejects a zero numerator instead of importing a 0 Hz degree', () => {
    expect(() => parseTuningTableCsv('C,0/1\nD,9/8')).toThrow(/чисельник/);
  });

  it('rejects a ratio term above 2^53-1 instead of silently rounding it', () => {
    // 9007199254740993 is not representable as a double: Number() gives ...992.
    expect(() => parseTuningTableCsv('C,9007199254740993/1\nD,9/8')).toThrow(/безпечну межу/);
    expect(() => parseTuningTableCsv('C,1/9007199254740993\nD,9/8')).toThrow(/безпечну межу/);
  });

  it('accepts the largest safe integer ratio term', () => {
    const rows = parseTuningTableCsv('C,9007199254740991/1\nD,9/8');
    expect(rows[0]!.ratio).toEqual({ numerator: 9007199254740991, denominator: 1 });
  });

  it('rejects a malformed frequency instead of dropping it', () => {
    expect(() => parseTuningTableCsv('C,1/1,261.63\nD,9/8,abc')).toThrow(/не є додатною частотою/);
  });

  it('rejects a duplicated degree', () => {
    expect(() => parseTuningTableCsv('C,1/1\nC,1/1')).toThrow(/уже є в рядку 1/);
  });

  it('rejects a table with a single degree', () => {
    expect(() => parseTuningTableCsv('C,1/1')).toThrow(/щонайменше два ступені/);
  });

  it('rejects a table with no rows', () => {
    expect(() => parseTuningTableCsv('# лише коментар\n\n')).toThrow(/жодного рядка/);
  });

  it('rejects a missing source, because provenance is not optional', () => {
    expect(() =>
      tableRowsToProfile(parseTuningTableCsv(csv), { id: 'x', name: 'y', source: '  ' }),
    ).toThrow(/source/);
  });

  it('parses the canonical nat.csv through the same code path', () => {
    const text = readFileSync(
      fileURLToPath(new URL('../docs/data/nat-tuning-table.csv', import.meta.url)),
      'utf8',
    );
    const rows = parseTuningTableCsv(text);
    expect(rows).toHaveLength(12);
    expect(rows[0]!.label).toBe('A');
    expect(rows[0]!.ratio).toEqual({ numerator: 1, denominator: 1 });
  });
});

describe('table self-consistency', () => {
  it('reports nothing when frequencies follow the declared ratios', () => {
    const rows = parseTuningTableCsv('A,1/1,100\nD,4/3,133.3333333333\nE,5/4,125');
    expect(findTableDrift(rows)).toEqual([]);
  });

  it('reports a row whose frequency disagrees with its ratio', () => {
    // 150 Hz against a declared 3/2 above 100 Hz: the ratio says 150, so this is clean.
    // 148 Hz is ~23 cents flat, which is a typo rather than rounding.
    const rows = parseTuningTableCsv('A,1/1,100\nE,3/2,148');
    const drift = findTableDrift(rows);
    expect(drift).toHaveLength(1);
    expect(drift[0]!.label).toBe('E');
    expect(drift[0]!.cents).toBeLessThan(-20);
  });

  it('is anchor-free: the same table scaled by ten reports the same drift', () => {
    const quiet = findTableDrift(parseTuningTableCsv('A,1/1,100\nE,3/2,148'));
    const loud = findTableDrift(parseTuningTableCsv('A,1/1,1000\nE,3/2,1480'));
    expect(quiet.map((item) => item.label)).toEqual(loud.map((item) => item.label));
    expect(quiet[0]!.cents).toBeCloseTo(loud[0]!.cents, 6);
  });

  it('checks every frequency column independently', () => {
    const rows = parseTuningTableCsv('A,1/1,100,200\nE,3/2,150,300\nG,2/1,201,400');
    const drift = findTableDrift(rows);
    // G is 2/1: 200 and 400 are right; 201 is about 8.6 cents sharp.
    expect(drift).toHaveLength(1);
    expect(drift[0]!.label).toBe('G');
    expect(drift[0]!.column).toBe(1);
  });

  it('skips rows and columns that carry no frequency', () => {
    expect(findTableDrift(parseTuningTableCsv('A,1/1\nE,3/2'))).toEqual([]);
    expect(findTableDrift(parseTuningTableCsv('A,1/1,100\nE,3/2,150\nG,2/1'))).toEqual([]);
  });

  it('accepts a tolerance so ordinary rounding does not read as an error', () => {
    const rows = parseTuningTableCsv('A,1/1,261.63\nE,3/2,392.44');
    expect(findTableDrift(rows, 1)).toEqual([]);
  });

  it('finds no drift in the canonical table', () => {
    const text = readFileSync(
      fileURLToPath(new URL('../docs/data/nat-tuning-table.csv', import.meta.url)),
      'utf8',
    );
    expect(findTableDrift(parseTuningTableCsv(text))).toEqual([]);
  });
});

