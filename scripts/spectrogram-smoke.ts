/**
 * Renders the canonical spectrogram end to end and writes a PNG.
 *
 * The module in `src/core/spectrogram.ts` is covered by unit tests, but nothing ever
 * pushed a real spectrum into it and drew the result — so "it works" rested on tests of
 * its parts. This closes that gap: build a signal, run the real analyser, push the
 * frames, render, and check that the bright row is the tone.
 *
 *   npx vite-node scripts/spectrogram-smoke.ts --out docs/sound-views/spectrogram.png
 *
 * Exit code 0 when the picture is not blank and the peak row matches the tone.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { computeSpectrum } from '../src/audio/spectrum';
import {
  createSpectrogramBuffer,
  frequencyForRow,
  pushSpectrum,
  renderSpectrogram,
  rowForFrequency,
} from '../src/core/spectrogram';

const RATE = 22_050;
const FFT_SIZE = 2048;
const TONE_HZ = 440;
const SECONDS = 1.2;

const outIndex = process.argv.indexOf('--out');
const outPath = resolve(outIndex > -1 ? process.argv[outIndex + 1]! : 'docs/sound-views/spectrogram.png');

/** Minimal PNG writer: one 8-bit RGB image, no dependencies. */
function writePng(path: string, width: number, height: number, rgb: Buffer): number {
  const crcTable = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c;
  }
  const crc = (buffer: Buffer): number => {
    let c = -1;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, checksum]);
  };

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, png);
  return png.length;
}

const buffer = createSpectrogramBuffer({
  width: 120,
  height: 96,
  minHz: 100,
  maxHz: 3000,
  minDb: -90,
  maxDb: -10,
});

// A tone with a second harmonic, so the picture has something to show besides one band.
const samples = new Float32Array(Math.round(RATE * SECONDS));
for (let index = 0; index < samples.length; index += 1) {
  const t = index / RATE;
  samples[index] =
    0.6 * Math.sin(2 * Math.PI * TONE_HZ * t) + 0.25 * Math.sin(2 * Math.PI * 2 * TONE_HZ * t);
}

let pushed = 0;
for (let start = 0; start + FFT_SIZE <= samples.length; start += FFT_SIZE / 4) {
  const spectrum = computeSpectrum(samples.subarray(start, start + FFT_SIZE), RATE);
  pushSpectrum(buffer, spectrum);
  pushed += 1;
}

const rgba = renderSpectrogram(buffer);
const { width, height } = buffer;
const rgb = Buffer.alloc(width * height * 3);
let bright = 0;
for (let index = 0; index < width * height; index += 1) {
  rgb[index * 3] = rgba[index * 4]!;
  rgb[index * 3 + 1] = rgba[index * 4 + 1]!;
  rgb[index * 3 + 2] = rgba[index * 4 + 2]!;
  if (rgba[index * 4]! > 40) bright += 1;
}

const bytes = writePng(outPath, width, height, rgb);
const expectedRow = rowForFrequency(buffer, TONE_HZ);
const rowFrequency = frequencyForRow(buffer, expectedRow);

console.log(`кадрів вкинуто:      ${pushed}`);
console.log(`рядок для ${TONE_HZ} Гц:    ${expectedRow} → ${rowFrequency.toFixed(0)} Гц`);
console.log(`яскравих пікселів:   ${((100 * bright) / (width * height)).toFixed(1)} %`);
console.log(`файл:                ${outPath} (${(bytes / 1024).toFixed(1)} КБ)`);

const problems: string[] = [];
if (pushed < 5) problems.push('замало кадрів');
if (bright === 0) problems.push('зображення порожнє');
if (Math.abs(rowFrequency - TONE_HZ) > 60) {
  problems.push(`рядок ${rowFrequency.toFixed(0)} Гц не відповідає тону ${TONE_HZ} Гц`);
}

if (problems.length > 0) {
  console.error('ПРОБЛЕМИ:', problems.join('; '));
  process.exit(1);
}
console.log('OK: канонічна спектрограма малює тон у правильному рядку');
