#!/usr/bin/env node
/**
 * Browser acceptance check for the standalone Bansax factor-comparison page.
 * The fixture is synthetic and exists only to test the displayed calculations.
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUT = '.ui-bansax-analysis';

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next installed browser.
    }
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH to a Chromium binary.');
}

function makeCaptureProvenance({ edited = false, yin = 'stable', mpm = 'stable', autocorrelation = 'stable' } = {}) {
  const quality = (status) => ({
    status,
    frameCount: status === 'insufficient' ? 2 : 8,
    spreadP95P05Cents: status === 'insufficient' ? null : 12,
    octaveFlipDetected: status === 'unstable',
  });
  return {
    schemaVersion: 1,
    audioContextSampleRateHz: 48_000,
    mediaTrackSampleRateHz: 48_000,
    analyserFftSize: 2_048,
    estimatorWindowSamples: 1_024,
    spectrumWindowSamples: 2_048,
    captureDurationMs: 2_400,
    frameIntervalMs: 120,
    totalFrameCount: 20,
    estimators: {
      yin: quality(yin),
      mpm: quality(mpm),
      autocorrelation: quality(autocorrelation),
    },
    audioProcessing: {
      echoCancellationRequested: false,
      noiseSuppressionRequested: false,
      autoGainControlRequested: false,
      echoCancellationApplied: false,
      noiseSuppressionApplied: false,
      autoGainControlApplied: false,
    },
    measurementsEdited: edited,
  };
}

function makeTrial(id, mode, factor, factorValue, repeatIndex, frequencyHz, evidence = {}) {
  return {
    id,
    mode,
    factor,
    factorValue,
    repeatIndex,
    capturedAt: new Date(Date.UTC(2026, 11, 2, 18, repeatIndex)).toISOString(),
    fundamentalHz: frequencyHz,
    yinHz: frequencyHz,
    mpmHz: frequencyHz,
    autocorrelationHz: frequencyHz,
    fftPeaks: [],
    captureProvenance: evidence.captureProvenance ?? null,
    conditionsSnapshot: evidence.conditionsSnapshot ?? null,
    embouchureNotes: '',
  };
}

const geometry = {
  straightBodyLengthMm: 440,
  adapterCenterlineLengthMm: null,
  adapterBendDegrees: null,
  mouthpieceInsertionDepthMm: null,
  boreDiameterMm: 12.6,
  wallThicknessMm: 3.4,
  jointStatus: 'sealed',
  holeState: 'none',
  notes: '',
};
const reed = {
  makeModel: 'synthetic',
  strength: '2.5',
  moisture: 'soaked',
  soakMinutes: 5,
  mouthpiecePositionNotes: '',
};
const environment = { temperatureC: 22, humidityPercent: 45 };
function makeConditionsSnapshot() {
  return {
    schemaVersion: 1,
    geometry: { ...geometry },
    reed: { ...reed },
    environment: { ...environment },
  };
}

const session = {
  schemaVersion: 1,
  id: 'comparison-smoke',
  title: 'Синтетична перевірка порівняння',
  createdAt: '2026-12-02T18:00:00.000Z',
  updatedAt: '2026-12-02T18:10:00.000Z',
  geometry,
  reed,
  environment,
  generalNotes: '',
  trials: [
    makeTrial('baseline-0', 'low', 'baseline', '', 1, 177.4, {
      captureProvenance: makeCaptureProvenance(),
      conditionsSnapshot: makeConditionsSnapshot(),
    }),
    makeTrial('baseline-1', 'low', 'baseline', '', 2, 177.5, {
      captureProvenance: makeCaptureProvenance({ edited: true, yin: 'unstable', autocorrelation: 'insufficient' }),
      conditionsSnapshot: makeConditionsSnapshot(),
    }),
    makeTrial('baseline-2', 'low', 'baseline', '', 3, 177.8, {
      conditionsSnapshot: makeConditionsSnapshot(),
    }),
    makeTrial('pressure-0', 'low', 'air-pressure', 'трохи сильніше', 1, 180.9, {
      captureProvenance: makeCaptureProvenance({ mpm: 'unstable' }),
      conditionsSnapshot: makeConditionsSnapshot(),
    }),
    makeTrial('pressure-1', 'low', 'air-pressure', 'трохи сильніше', 2, 181, {
      captureProvenance: makeCaptureProvenance({ autocorrelation: 'insufficient' }),
      conditionsSnapshot: makeConditionsSnapshot(),
    }),
    makeTrial('pressure-2', 'low', 'air-pressure', 'трохи сильніше', 3, 181.1, {
      conditionsSnapshot: makeConditionsSnapshot(),
    }),
    makeTrial('middle-jaw', 'middle', 'jaw', 'розслаблена щелепа', 1, 482),
  ],
};
const archive = {
  schemaVersion: 1,
  activeSessionId: session.id,
  sessions: [session],
};

const failures = [];
function check(condition, message) {
  if (!condition) failures.push(message);
}

execFileSync(npmCommand, ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
let server;
try {
  const distRoot = resolve('dist');
  const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
  };
  server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const relative = pathname.startsWith('/') ? pathname.slice(1) || 'index.html' : pathname || 'index.html';
    const filename = resolve(distRoot, relative);
    if (filename !== distRoot && !filename.startsWith(distRoot + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const bytes = readFileSync(filename);
      response.writeHead(200, {
        'Content-Type': contentTypes[extname(filename)] ?? 'application/octet-stream',
      });
      response.end(bytes);
    } catch {
      if (!response.headersSent) response.writeHead(404).end('Not found');
      else response.destroy();
    }
  });
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start the UI smoke server.');

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.evaluateOnNewDocument((serialized) => {
    localStorage.setItem('natural-tuner.bansax-lab.v1', serialized);
  }, JSON.stringify(archive));

  const origin = 'http://127.0.0.1:' + address.port;
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(origin + '/bansax-analysis.html', { waitUntil: 'networkidle0', timeout: 60_000 });

  const heading = await page.$eval('h1', (node) => node.textContent);
  check(heading.includes('Порівняння'), 'Bansax comparison page did not load');
  check(await page.$$eval('#analysis-session option', (nodes) => nodes.length) === 1,
    'comparison page did not load the local session selector');

  const summary = await page.$eval('#mode-summary', (node) => node.textContent);
  const comparison = await page.$eval('#comparison-results', (node) => node.textContent);
  check(summary.includes('177,50 Гц'), 'baseline median was not rendered');
  check(comparison.includes('Тиск повітря'), 'changed factor was not rendered');
  check(comparison.includes('трохи сильніше'), 'factor value was not rendered');
  check(comparison.includes('+3,50 Гц'), 'median frequency delta is incorrect');
  check(comparison.includes('+33,8 ¢'), 'cents delta is incorrect');
  check(comparison.includes('Повні групи'), 'three-repeat groups were not marked complete');
  check(comparison.includes('Немає бази з ідентичними умовами'), 'mode without a baseline in the same conditions was not flagged');
  check(comparison.includes('придатна частота 3/3'), 'usable frequency coverage was not shown');
  check(comparison.includes('мікрофон 2/3 (без змін 1, редаг. 1)'),
    'baseline microphone provenance/edit counts were not shown');
  check(comparison.includes('без паспорта 1'), 'unknown/manual-or-legacy provenance was not counted');
  check(comparison.includes('знімок умов 3/3'), 'baseline condition snapshot coverage was not shown');
  check(comparison.includes('кадри YIN/MPM/AC ст./нест./мало 1/1/0'),
    'baseline YIN frame-quality status counts were not shown');
  check(comparison.includes('мікрофон 2/3 (без змін 2, редаг. 0)'),
    'changed group microphone provenance/edit counts were not shown');
  check(comparison.includes('знімок умов 3/3'), 'changed group condition snapshot coverage was not shown');

  await page.click('#analysis-refresh');
  check((await page.$eval('#comparison-count', (node) => node.textContent)).includes('2'),
    'refresh did not retain both factor comparisons');

  await page.setViewport({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(!overflow, 'Bansax comparison page overflows horizontally at 390px');
  await page.screenshot({ path: join(OUT, 'bansax-analysis-mobile.png'), fullPage: true });
  check(errors.length === 0, 'Bansax comparison page reported errors: ' + errors.join(' | '));
} finally {
  await browser.close();
  if (server) await new Promise((resolveClose) => server.close(resolveClose));
}

if (failures.length) {
  for (const failure of failures) process.stderr.write('FAIL: ' + failure + '\n');
  process.exitCode = 1;
} else {
  process.stdout.write('Bansax factor-comparison UI smoke passed.\n');
}
