/**
 * CRC-32 (поліном 0xEDB88320, відбитий; початок 0xFFFFFFFF, вихід XOR 0xFFFFFFFF) —
 * те саме, що zlib.crc32 і CRC-32/ISO-HDLC. Той самий, що в чанках PNG.
 *
 * Спільні проби: tests/fixtures/hash-vectors.tsv (копія ecosystem/scripts/spilne/hash-vectors.tsv).
 * Перевірка: tests/crc32-vectors.test.ts.
 */
export function crc32(buffer: Buffer): number {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  let c = -1;
  for (const byte of buffer) c = table[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
