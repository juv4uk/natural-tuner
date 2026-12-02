import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Дослідження, яке лежить у чаті, не має версії, посилання й шляху з коду.
 * Цей тест тримає обидва артефакти в репозиторії й досяжними з документації.
 */
describe('Research artefacts live in the repository', () => {
  it('keeps the shruti reference, and it is not a stub', () => {
    const path = `${root}/docs/SHRUTI-22-REFERENCE.md`;
    expect(existsSync(path)).toBe(true);
    expect(statSync(path).size).toBeGreaterThan(50_000);
    const text = readFileSync(path, 'utf8');
    expect(text).toContain('Nāṭyaśāstra');
    expect(text).toContain('Oke');
  });

  it('keeps the acoustics paper as a real PDF', () => {
    const path = `${root}/docs/AKUSTYKA-OTVORIV-25MM.pdf`;
    expect(existsSync(path)).toBe(true);
    const head = readFileSync(path).subarray(0, 5).toString('latin1');
    expect(head).toBe('%PDF-');
    expect(statSync(path).size).toBeGreaterThan(50_000);
  });

  it('keeps the machine-readable table next to the prose', () => {
    const path = `${root}/docs/data/shruti-22.csv`;
    expect(existsSync(path)).toBe(true);
    const rows = readFileSync(path, 'utf8').trim().split('\n');
    expect(rows[0]).toContain('ratio');
    expect(rows.length).toBeGreaterThan(30);
  });

  it('links the reference from both documents that depend on it', () => {
    for (const name of ['docs/INDIAN_SHRUTI.md', 'docs/INDIAN-TUNING.md']) {
      expect(readFileSync(`${root}/${name}`, 'utf8')).toContain('SHRUTI-22-REFERENCE.md');
    }
  });

  it('links the paper from the calculator and the acoustic method', () => {
    for (const name of ['docs/BORE_CALCULATOR.md', 'docs/SAXOPHONE_BANSURI_ACOUSTIC_METHOD.md']) {
      expect(readFileSync(`${root}/${name}`, 'utf8')).toContain('AKUSTYKA-OTVORIV-25MM.pdf');
    }
  });
});
