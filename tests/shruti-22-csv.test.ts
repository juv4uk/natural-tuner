import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Етап 2 атласу: CSV — джерело структури шарів (core/alt_/pyth/reject),
 * а не «універсальні 22 шруті». Тест перевіряє арифметику й інваріанти шарів,
 * не історичну істинність реконструкцій.
 */

const path = fileURLToPath(new URL('../docs/data/shruti-22.csv', import.meta.url));

interface ShrutiRow {
  layer: string;
  degree: string;
  carnaticName: string;
  ratio: string;
  cents: number;
  deviationFrom12et: string;
  source: string;
  note: string;
}

function parseCsv(text: string): ShrutiRow[] {
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0]!;
  expect(header).toBe(
    'layer,degree,carnatic_name,ratio,cents,deviation_from_12et,source,note',
  );
  return lines.slice(1).map((line) => {
    // source/note may contain commas inside quotes
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === '"') {
        inQuotes = !inQuotes;
        continue;
      }
      if (ch === ',' && !inQuotes) {
        cells.push(current);
        current = '';
        continue;
      }
      current += ch;
    }
    cells.push(current);
    while (cells.length < 8) cells.push('');
    return {
      layer: cells[0]!.trim(),
      degree: cells[1]!.trim(),
      carnaticName: cells[2]!.trim(),
      ratio: cells[3]!.trim(),
      cents: Number(cells[4]!.trim()),
      deviationFrom12et: cells[5]!.trim(),
      source: cells[6]!.trim(),
      note: cells[7]!.trim(),
    };
  });
}

function ratioToCents(ratio: string): number {
  const [pRaw, qRaw] = ratio.split('/');
  const p = Number(pRaw);
  const q = Number(qRaw);
  if (!Number.isFinite(p) || !Number.isFinite(q) || q === 0) {
    throw new Error(`invalid ratio: ${ratio}`);
  }
  return (1200 * Math.log2(p / q));
}

const rows = parseCsv(readFileSync(path, 'utf8'));

describe('docs/data/shruti-22.csv structure', () => {
  it('has exactly 35 data rows with four layers', () => {
    expect(rows).toHaveLength(35);
    const counts = rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.layer] = (acc[row.layer] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({
      core: 12,
      alt_: 11,
      pyth: 9,
      reject: 3,
    });
  });

  it('does not pretend that core alone is twenty-two shruti', () => {
    expect(rows.filter((r) => r.layer === 'core')).toHaveLength(12);
  });

  it('keeps Sa as 1/1 in core', () => {
    const sa = rows.find((r) => r.layer === 'core' && r.degree === 'Sa');
    expect(sa?.ratio).toBe('1/1');
    expect(sa?.cents).toBe(0);
  });
});

describe('docs/data/shruti-22.csv cents ↔ ratio', () => {
  const rational = rows.filter((r) => r.ratio.includes('/'));

  it('has rational ratios for all non-EDO rows', () => {
    expect(rational.length).toBe(34);
    const nonRational = rows.filter((r) => !r.ratio.includes('/'));
    expect(nonRational).toHaveLength(1);
    expect(nonRational[0]!.layer).toBe('reject');
    expect(nonRational[0]!.ratio).toBe('n/a');
  });

  it('matches published cents within 0.05 ¢ for every rational row', () => {
    for (const row of rational) {
      const computed = ratioToCents(row.ratio);
      // CSV stores one decimal place; allow modest rounding slack.
      expect(Math.abs(computed - row.cents), `${row.layer}/${row.degree} ${row.ratio}`).toBeLessThan(
        0.05,
      );
    }
  });

  it('records the schisma gap between 729/512 and 64/45 in alt_', () => {
    const a = rows.find((r) => r.layer === 'alt_' && r.ratio === '729/512');
    const b = rows.find((r) => r.layer === 'alt_' && r.ratio === '64/45');
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    const gap = ratioToCents('729/512') - ratioToCents('64/45');
    expect(gap).toBeCloseTo(1.953, 2);
    expect(Math.abs((a!.cents - b!.cents) - gap)).toBeLessThan(0.05);
  });
});

describe('docs/data/shruti-22.csv provenance hygiene', () => {
  it('gives every row a non-empty source field', () => {
    for (const row of rows) {
      expect(row.source.length, `${row.layer}/${row.degree}`).toBeGreaterThan(0);
    }
  });

  it('keeps reject models out of core', () => {
    const rejectDegrees = rows.filter((r) => r.layer === 'reject').map((r) => r.degree);
    expect(rejectDegrees).toEqual(
      expect.arrayContaining(['22-EDO step', 'Sa unit shruti', 'Dha (Ahobala)']),
    );
    for (const degree of rejectDegrees) {
      expect(rows.some((r) => r.layer === 'core' && r.degree === degree)).toBe(false);
    }
  });
});
