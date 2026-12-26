#!/usr/bin/env node
/**
 * Play a phrase into the tuner and check that the app shows it back.
 *
 * This is the one journey the research says matters most for Hindustani music:
 * meend and andolan are movement, and a tuner that shows a single steady number
 * cannot display them. The pieces existed — a pitch detector, a trace recorder,
 * an ornament analyser, a chart — but nothing proved they worked *together*,
 * from the microphone to the picture.
 *
 * The audio is synthetic and fed in as a fake capture device, so the test needs
 * no musician and no sound card. The phrase is Sa → Ga over 1.5 seconds: the
 * analyser must report at least one glide, and the chart must draw it.
 *
 * Usage: npm run journey:smoke
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const SAMPLE_RATE = 48_000;
const WAV = '/tmp/journey-meend.wav';
const OUT = '.journey-smoke';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function findChromium() {
  for (const candidate of [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
  ].filter(Boolean)) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* next */
    }
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH to a Chromium binary.');
}

/** Write a mono 16-bit WAV of a meend: hold Sa, glide to Ga, hold Ga. */
function writeMeend(path, fromHz, toHz) {
  const seconds = 4;
  const total = SAMPLE_RATE * seconds;
  const data = Buffer.alloc(total * 2);
  let phase = 0;
  for (let index = 0; index < total; index += 1) {
    const time = index / SAMPLE_RATE;
    const frequency = time < 1 ? fromHz
      : time < 2.5 ? fromHz * (toHz / fromHz) ** ((time - 1) / 1.5)
      : toHz;
    phase += (2 * Math.PI * frequency) / SAMPLE_RATE;
    // A second harmonic keeps the input realistic without confusing the detector.
    const sample = 0.6 * Math.sin(phase) + 0.2 * Math.sin(2 * phase);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32000), index * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

execFileSync(npmCommand, ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });
await writeFile(WAV, writeMeend(WAV, 259.2, 324));

const server = createServer(async (request, response) => {
  const relative = normalize((request.url ?? '/').split('?')[0]).replace(/^(\.\.[/\\])+/, '');
  const file = join('dist', relative === '/' ? 'index.html' : relative);
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    // A fake capture device is what makes this test possible at all: no sound
    // card, no musician, and the same phrase every run.
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${WAV}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  // Emulate Android WebViews that do not implement Array.prototype.at.
  // The microphone start path must still initialise and analyse a synthetic input.
  await page.evaluateOnNewDocument(() => {
    Array.prototype.at = undefined;
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(origin, { waitUntil: 'networkidle0', timeout: 60_000 });

  // The centre follows CarlTune's hierarchy: cents + octave badges above a large Hz readout.
  const inspectDialCentre = () => {
    const group = document.querySelector('.dial-center');
    const disc = group?.querySelector('.dial-center-disc');
    const frequency = group?.querySelector('#measured-frequency');
    const cents = group?.querySelector('#cents-value');
    const octave = group?.querySelector('#dial-octave');
    const bounds = disc?.getBBox();
    return {
      discWidth: bounds?.width ?? 0,
      discHeight: bounds?.height ?? 0,
      discRadius: Number(disc?.getAttribute('r') ?? 0),
      frequencyTag: frequency?.tagName?.toLowerCase() ?? '',
      frequencyX: Number(frequency?.getAttribute('x') ?? NaN),
      frequencyY: Number(frequency?.getAttribute('y') ?? NaN),
      frequencyText: frequency?.textContent?.trim() ?? '',
      frequencyAnchor: frequency ? getComputedStyle(frequency).textAnchor : '',
      centsTag: cents?.tagName?.toLowerCase() ?? '',
      octaveTag: octave?.tagName?.toLowerCase() ?? '',
      readoutHasFrequency: Boolean(group?.querySelector('#measured-frequency')),
      readoutHasDeviation: Boolean(group?.querySelector('#cents-value')),
      readoutHasOctave: Boolean(group?.querySelector('#dial-octave')),
      readoutHas12TetOffset: Boolean(document.querySelector('.live-readout #detected-note')),
    };
  };
  const desktopDialLayout = await page.evaluate(inspectDialCentre);
  check(desktopDialLayout.discRadius > 84 && desktopDialLayout.discRadius < 104
    && Math.abs(desktopDialLayout.discWidth - desktopDialLayout.discHeight) <= 0.01,
    `the SVG dial centre disc is not a true circle at desktop size: ${desktopDialLayout.discWidth}×${desktopDialLayout.discHeight}`);
  check(desktopDialLayout.frequencyTag === 'text' && desktopDialLayout.frequencyX === 180
    && desktopDialLayout.frequencyY === 202 && desktopDialLayout.frequencyAnchor === 'middle',
    'the live frequency is not centred in the SVG dial');
  check(desktopDialLayout.readoutHasFrequency && desktopDialLayout.readoutHasDeviation
    && desktopDialLayout.readoutHasOctave && desktopDialLayout.readoutHas12TetOffset,
    'the central frequency, cents, octave and supporting 12-TET offset are not present');

  for (const viewport of [{ width: 768, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 720 }]) {
    await page.setViewport(viewport);
    const mobileDialLayout = await page.evaluate(inspectDialCentre);
    check(mobileDialLayout.discRadius > 84 && mobileDialLayout.discRadius < 104
      && Math.abs(mobileDialLayout.discWidth - mobileDialLayout.discHeight) <= 0.01,
      `the SVG centre disc must remain compact and circular at ${viewport.width}px: r=${mobileDialLayout.discRadius}, ${mobileDialLayout.discWidth}×${mobileDialLayout.discHeight}`);
    check(mobileDialLayout.frequencyTag === 'text' && mobileDialLayout.frequencyX === 180
      && mobileDialLayout.frequencyY === 202,
      `the frequency is not precisely centred at ${viewport.width}px`);
  }
  await page.setViewport({ width: 1280, height: 900 });

  await page.select('#profile-select', 'raga-yaman-5lim');

  await page.click('#start-button');
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const listening = await page.evaluate(() => ({
    status: document.querySelector('#audio-status')?.textContent?.trim() ?? '',
    frequency: document.querySelector('#measured-frequency')?.textContent?.trim() ?? '',
    equalTemperedOffset: document.querySelector('#detected-note')?.textContent?.trim() ?? '',
    centreFrequency: document.querySelector('.dial-center #measured-frequency')?.textContent?.trim() ?? '',
    centreCents: document.querySelector('.dial-center #cents-value')?.textContent?.trim() ?? '',
    centreCentsUnit: document.querySelector('.dial-center .dial-mini-caption')?.textContent?.trim() ?? '',
    centreOctave: document.querySelector('.dial-center #dial-octave')?.textContent?.trim() ?? '',
    noteLabels: document.querySelectorAll('.dial-note-label').length,
  }));
  check(/активн/i.test(listening.status), `the microphone did not start: "${listening.status}"`);
  check(/\d/.test(listening.frequency), 'no frequency was measured while audio was playing');
  check(listening.equalTemperedOffset.includes('12-TET Δ'), 'the 12-TET offset is missing from the supporting readout');
  check(/\d/.test(listening.centreFrequency), 'the dial centre does not show the measured frequency');
  check(/^[+-]?\d+(?:,\d+)?$/.test(listening.centreCents) && listening.centreCentsUnit === '¢',
    'the dial centre must show a numeric cents value and its separate unit caption: ' + listening.centreCents + ' ' + listening.centreCentsUnit);
  check(/^-?\d+$/.test(listening.centreOctave), 'the dial centre does not show the octave');
  check(listening.noteLabels > 0, 'note names are missing from the dial face');

  await page.click('#ornament-record');
  await new Promise((resolve) => setTimeout(resolve, 4000));
  await page.click('#ornament-record');
  await new Promise((resolve) => setTimeout(resolve, 800));

  const result = await page.evaluate(() => ({
    status: document.querySelector('#ornament-status')?.textContent?.trim() ?? '',
    chartHidden: document.querySelector('#ornament-chart-wrap')?.hidden ?? true,
    segments: document.querySelectorAll('#ornament-chart-traces path').length,
    glides: [...document.querySelectorAll('#ornament-chart-traces path')]
      .filter((path) => (path.getAttribute('class') ?? '').includes('is-glide')).length,
  }));

  check(!result.chartHidden, 'the ornament chart stayed hidden after a recording');
  check(result.segments > 0, 'the chart drew no segments');
  check(result.glides > 0, `the chart drew no glide segment, so the meend was lost (${result.segments} segments)`);
  check(errors.length === 0, `the page reported errors: ${errors.join(' | ')}`);

  await page.screenshot({ path: join(OUT, 'journey.png'), fullPage: false });
  await writeFile(join(OUT, 'result.json'), JSON.stringify({ listening, result, errors, failures }, null, 2));
  console.log(JSON.stringify({ listening, result }, null, 2));
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error('\nJourney smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nJourney smoke passed: a played meend reached the microphone, the analyser and the chart.');
