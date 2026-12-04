/**
 * Renders the three alternative modes for the canonical scenarios and writes a PNG.
 *
 *   npx vite-node scripts/alt-modes-render.ts --out docs/sound-views/alt-modes.png
 *
 * Unit tests prove the maths; this proves the pictures. Nine panels: three modes
 * down the columns, three scenarios across the rows, so the contrast is visible
 * without opening the app.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import {
  VISUAL_SCENARIOS,
  harmonicRingState,
  holdRingState,
  scenarioSamples,
  vibratoEstimate,
} from '../src/core/visual-modes';

const PANEL = 220;
const COLS = 3;
const ROWS = 3;
const W = PANEL * COLS;
const H = PANEL * ROWS;
const pixels = Buffer.alloc(W * H * 3, 18);

type Rgb = [number, number, number];

function put(x: number, y: number, colour: Rgb): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  pixels[i] = colour[0];
  pixels[i + 1] = colour[1];
  pixels[i + 2] = colour[2];
}

/** Arc drawn as an annulus: dial convention, 0 at twelve o'clock, clockwise. */
function drawRing(ox: number, oy: number, radius: number, thickness: number, arcDeg: number, colour: Rgb): void {
  const cx = ox + PANEL / 2;
  const cy = oy + PANEL / 2;
  for (let y = 0; y < PANEL; y += 1) {
    for (let x = 0; x < PANEL; x += 1) {
      const dx = x - PANEL / 2;
      const dy = y - PANEL / 2;
      const r = Math.hypot(dx, dy);
      if (Math.abs(r - radius) > thickness / 2) continue;
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      if (((angle % 360) + 360) % 360 <= arcDeg) put(ox + x, oy + y, colour);
    }
  }
  void cx;
  void cy;
}

function drawLine(ox: number, oy: number, angleRad: number, length: number, colour: Rgb, width = 2): void {
  const cx = PANEL / 2;
  const cy = PANEL / 2;
  for (let t = 0; t <= length; t += 0.5) {
    const x = cx + Math.sin(angleRad) * t;
    const y = cy - Math.cos(angleRad) * t;
    for (let w = -width; w <= width; w += 1) put(ox + Math.round(x + w), oy + Math.round(y), colour);
  }
}

function drawFrame(ox: number, oy: number): void {
  for (let x = 0; x < PANEL; x += 1) {
    put(ox + x, oy, [48, 54, 61]);
    put(ox + x, oy + PANEL - 1, [48, 54, 61]);
  }
  for (let y = 0; y < PANEL; y += 1) {
    put(ox, oy + y, [48, 54, 61]);
    put(ox + PANEL - 1, oy + y, [48, 54, 61]);
  }
}

const scenarioIds = ['stable-440', 'vibrato-wide', 'harmonic-rich-stable-f0'];

scenarioIds.forEach((id, row) => {
  const scenario = VISUAL_SCENARIOS.find((s) => s.id === id)!;
  const samples = scenarioSamples(scenario);
  const hold = holdRingState(samples);
  const vibrato = vibratoEstimate(samples);
  const ring = harmonicRingState(scenario.harmonics);

  // Column 1: hold ring.
  const holdX = 0;
  const holdY = row * PANEL;
  drawFrame(holdX, holdY);
  const holdColour: Rgb = hold.verdict === 'holding' ? [63, 185, 80] : hold.verdict === 'wobbling' ? [210, 153, 34] : [248, 81, 73];
  drawRing(holdX, holdY, 82, 14, hold.arcDeg, holdColour);
  drawRing(holdX, holdY, 34, 4 + Math.round(10 * Math.min(1, hold.streakMs / 3000)), holdColour);

  // Column 2: vibrato compass.
  const vibX = PANEL;
  const vibY = row * PANEL;
  drawFrame(vibX, vibY);
  const depth = Math.min(1, vibrato.depthCents / 50);
  const angle = (vibrato.rateHz ?? 0) * 0.9;
  drawLine(vibX, vibY, angle, 22 + 74 * depth, [88, 166, 255], 3);
  drawRing(vibX, vibY, 82, 2, 360, [48, 54, 61]);

  // Column 3: harmonic ring.
  const harX = PANEL * 2;
  const harY = row * PANEL;
  drawFrame(harX, harY);
  for (const point of ring.points) {
    if (point.radius <= 0) continue;
    drawLine(harX, harY, (point.angleDeg * Math.PI) / 180, 24 + 76 * point.radius, [63, 185, 80], 2);
  }
  drawRing(harX, harY, 82, 2, 360, [48, 54, 61]);
});

function crc32(buffer: Buffer): number {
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

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function writePng(path: string): number {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(W, 0);
  header.writeUInt32BE(H, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y += 1) {
    raw[y * (W * 3 + 1)] = 0;
    pixels.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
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

const outIndex = process.argv.indexOf('--out');
const outPath = resolve(outIndex > -1 ? process.argv[outIndex + 1]! : 'docs/sound-views/alt-modes.png');
const size = writePng(outPath);
const nonBackground = pixels.reduce((count, value, index) => (index % 3 === 0 && value > 18 ? count + 1 : count), 0);
console.log(`${outPath} — ${size} байт, ${nonBackground} непорожніх пікселів`);
if (nonBackground < 500) {
  console.error('Картинка майже порожня — режими не намалювалися');
  process.exit(1);
}
