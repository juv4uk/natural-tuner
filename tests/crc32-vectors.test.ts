import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { crc32 } from '../scripts/crc32';

/**
 * Спільні проби CRC-32 зі сховища ecosystem (`scripts/spilne/hash-vectors.tsv`).
 * Копія лежить поруч, у `tests/fixtures/hash-vectors.tsv`; походження записано в
 * `ecosystem/scripts/copies.txt`. Той самий файл перевіряють Python і Node.
 *
 * Стовпці: назва, вхід у hex, crc32, sha256. Тут звіряємо лише crc32 — саме його
 * рахує `scripts/crc32.ts` (ним пишуться чанки PNG у `scripts/alt-modes-render.ts`).
 */

type Row = { name: string; hex: string; input: Buffer; crc: string };

function readVectors(): Row[] {
  return readFileSync(fileURLToPath(new URL('./fixtures/hash-vectors.tsv', import.meta.url)), 'utf8')
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => {
      const [name, hex, crc] = line.split('\t');
      return { name: name!, hex: hex!, input: Buffer.from(hex!, 'hex'), crc: crc! };
    });
}

const hexOf = (value: number): string => value.toString(16).padStart(8, '0');

describe('CRC-32 збігається зі спільними пробами ecosystem', () => {
  const rows = readVectors();

  it('проби прочитано і вхід у них — малий hex', () => {
    expect(rows.length).toBeGreaterThanOrEqual(18);
    for (const row of rows) expect(row.input.toString('hex')).toBe(row.hex);
  });

  for (const row of rows) {
    it(`«${row.name}»`, () => {
      expect(hexOf(crc32(row.input))).toBe(row.crc);
    });
  }

  it('зіпсована відповідь не проходить', () => {
    const row = rows.find((one) => one.crc !== '00000000')!;
    expect(hexOf(crc32(row.input))).not.toBe(hexOf(parseInt(row.crc, 16) ^ 1));
  });
});
