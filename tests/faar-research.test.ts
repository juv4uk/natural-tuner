import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name: string) => readFileSync(`${root}/docs/${name}`, 'utf8');

/**
 * Дослідження, яке лежить у чаті, не має версії й не має шляху з коду.
 * Тому три звіти й синтез мусять бути в репозиторії, пов'язані між собою,
 * і містити те, що обіцяють назви.
 */
describe('FaaR research in the repository', () => {
  const reports = [
    'FAAR-432-VS-440-SCIENCE.md',
    'FAAR-NUMBERS-VERIFIED.md',
    'FAAR-SPECTRUM-AND-CMB.md',
    'FAAR-VERDICT.md',
  ];

  it('keeps all four documents, and none of them is a stub', () => {
    for (const name of reports) {
      const path = `${root}/docs/${name}`;
      expect(existsSync(path), name).toBe(true);
      expect(statSync(path).size, name).toBeGreaterThan(3_000);
    }
  });

  it('keeps the numbers actually worked out, not asserted', () => {
    const numbers = read('FAAR-NUMBERS-VERIFIED.md');
    // The arithmetic that matters: 27 × 25/24 and the polygon sums.
    expect(numbers).toContain('28.125');
    expect(numbers).toContain('900');
    expect(numbers).toMatch(/\(n−2\)·180|\(n-2\)·180/);
  });

  it('states the historical fact that 432 was briefly official somewhere', () => {
    // The honest position is neither "432 was never standard" nor "it was the standard".
    const science = read('FAAR-432-VS-440-SCIENCE.md');
    expect(science).toMatch(/1881|1884/);
    expect(science).toContain('ISO');
  });

  it('records the CMB peak positions instead of a vague claim about cosmic harmony', () => {
    const cmb = read('FAAR-SPECTRUM-AND-CMB.md');
    expect(cmb).toMatch(/220[.,]6/);
    expect(cmb).toMatch(/10⁻¹⁴|10\^-14/);
  });

  it('links every report from the verdict and the verdict from the analysis', () => {
    const verdict = read('FAAR-VERDICT.md');
    for (const name of reports.slice(0, 3)) {
      expect(verdict, name).toContain(name);
    }
    expect(read('FAAR_VIDEO_ANALYSIS.md')).toContain('FAAR-VERDICT.md');
  });

  it('says plainly that four frames are not the whole video', () => {
    expect(read('FAAR-VERDICT.md')).toContain('Межа цього дослідження');
    expect(read('FAAR-VERDICT.md')).toContain('чотирьох кадрів');
  });
});
