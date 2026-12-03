#!/usr/bin/env node
/**
 * Browser acceptance for the isolated radial pitch-history dial preview.
 * Exercises the real Vite module graph and captures narrow + desktop layouts.
 */
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUT = resolve('.radial-history-preview');
const PAGE_PATH = '/experiments/radial-pitch-history-preview/index.html';
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '360', width: 360, height: 780, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '430', width: 430, height: 932, deviceScaleFactor: 2 },
  { name: '768', width: 768, height: 900, deviceScaleFactor: 1 },
  { name: '1280', width: 1280, height: 900, deviceScaleFactor: 1 },
];
const SCENARIOS = [
  { value: 'stable', minPoints: 190, minBreaks: 0, state: 'signal' },
  { value: 'plus5', minPoints: 190, minBreaks: 0, state: 'signal' },
  { value: 'drift', minPoints: 190, minBreaks: 0, state: 'signal' },
  { value: 'vibrato', minPoints: 190, minBreaks: 0, state: 'signal' },
  { value: 'glissando', minPoints: 190, minBreaks: 0, state: 'signal' },
  { value: 'octave', minPoints: 190, minBreaks: 1, state: 'signal' },
  { value: 'dropout', minPoints: 160, minBreaks: 1, state: 'signal' },
  { value: 'silent', minPoints: 140, minBreaks: 0, state: 'stale' },
  { value: 'noise', minPoints: 190, minBreaks: 0, state: 'signal' },
];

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
  throw new Error('Chromium is unavailable. Set CHROMIUM_PATH to its executable.');
}

function check(condition, message, failures) {
  if (!condition) failures.push(message);
}

mkdirSync(OUT, { recursive: true });
const vite = await createServer({
  configFile: resolve('vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, strictPort: false },
});
let browser;
const failures = [];
const results = [];

try {
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not determine the Vite preview port.');
  }
  const origin = 'http://127.0.0.1:' + address.port;
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(message.text());
    });
    page.on('response', (response) => {
      if (response.status() >= 400) {
        pageErrors.push(response.status() + ' ' + response.url());
      }
    });

    await page.goto(origin + PAGE_PATH, { waitUntil: 'networkidle0', timeout: 30000 });

    const baseMetrics = await page.evaluate(() => {
      const stage = document.querySelector('.dial-stage');
      const center = document.querySelector('.dial-center');
      const dial = document.querySelector('#dial');
      if (!stage || !center || !dial) return { complete: false };
      const stageRect = stage.getBoundingClientRect();
      const centerRect = center.getBoundingClientRect();
      const label = document.querySelector('.dial-note-label');
      return {
        complete: true,
        stageWidth: stageRect.width,
        stageHeight: stageRect.height,
        isSquare: Math.abs(stageRect.width - stageRect.height) <= 1,
        centerWidthRatio: centerRect.width / stageRect.width,
        centerHeightRatio: centerRect.height / stageRect.height,
        centerFits: center.scrollHeight <= center.clientHeight + 1,
        labelCount: document.querySelectorAll('#note-markers text').length,
        labelCssPixels: label
          ? Number.parseFloat(getComputedStyle(label).fontSize) * stageRect.width / 360
          : 0,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
        screenReaderStatus: document.querySelector('#trace-status')?.getAttribute('aria-live') === 'polite',
        demoDisclosure: document.querySelector('.demo-note')?.textContent.includes('не production UI') ?? false,
      };
    });

    check(baseMetrics.complete, viewport.name + ': preview elements are missing', failures);
    if (baseMetrics.complete) {
      check(baseMetrics.isSquare, viewport.name + ': dial stage is not square', failures);
      check(!baseMetrics.horizontalOverflow, viewport.name + ': horizontal overflow detected', failures);
      check(Math.abs(baseMetrics.centerWidthRatio - 0.4) < 0.01,
        viewport.name + ': central readout is not 40% of dial width', failures);
      check(Math.abs(baseMetrics.centerHeightRatio - 0.4) < 0.01,
        viewport.name + ': central readout is not 40% of dial height', failures);
      check(baseMetrics.centerFits, viewport.name + ': central note/F0/cents readout overflows its compact circle', failures);
      check(baseMetrics.labelCount === 12,
        viewport.name + ': expected 12 note labels, found ' + baseMetrics.labelCount, failures);
      check(baseMetrics.labelCssPixels >= 12,
        viewport.name + ': note labels render below 12 CSS px', failures);
      check(baseMetrics.screenReaderStatus, viewport.name + ': status live region is missing', failures);
      check(baseMetrics.demoDisclosure, viewport.name + ': mock/profile disclaimer is missing', failures);
    }

    for (const scenario of SCENARIOS) {
      await page.select('#scenario', scenario.value);
      const data = await page.$eval('#dial', (node) => ({
        pointCount: Number(node.dataset.pointCount),
        breakCount: Number(node.dataset.breakCount),
        minimumRadius: node.dataset.minimumRadius === '' ? null : Number(node.dataset.minimumRadius),
        maximumRadius: node.dataset.maximumRadius === '' ? null : Number(node.dataset.maximumRadius),
        state: document.querySelector('#trace-status')?.dataset.state,
        hasPath: [...document.querySelectorAll('#trace-layer path')].some((path) => (path.getAttribute('d') ?? '').length > 0),
        hasNewestPoint: Boolean(document.querySelector('#trace-layer circle')),
        status: document.querySelector('#trace-status')?.textContent ?? '',
      }));

      check(data.pointCount >= scenario.minPoints,
        viewport.name + ': ' + scenario.value + ' retained only ' + data.pointCount + ' points', failures);
      check(data.breakCount >= scenario.minBreaks,
        viewport.name + ': ' + scenario.value + ' expected at least ' + scenario.minBreaks
          + ' path breaks, got ' + data.breakCount, failures);
      check(data.state === scenario.state,
        viewport.name + ': ' + scenario.value + ' expected state ' + scenario.state
          + ', got ' + data.state, failures);
      if (data.minimumRadius !== null && data.maximumRadius !== null) {
        check(data.minimumRadius >= 75.99,
          viewport.name + ': ' + scenario.value + ' trace entered the readout safe zone', failures);
        check(data.maximumRadius <= 131.01,
          viewport.name + ': ' + scenario.value + ' trace crossed the note-marker band', failures);
      }
      if (scenario.value === 'stable' || scenario.value === 'plus5') {
        check(data.hasPath || data.hasNewestPoint,
          viewport.name + ': ' + scenario.value + ' produced no visible trace', failures);
      }
      if (scenario.value === 'silent') {
        check(data.status.includes('Немає свіжого сигналу'),
          viewport.name + ': stale signal was not announced honestly', failures);
      }
    }

    await page.select('#scenario', 'stable');
    await page.screenshot({ path: join(OUT, viewport.name + '.png') });
    results.push({ viewport: viewport.name, ...baseMetrics, pageErrors });
    if (pageErrors.length) {
      failures.push(viewport.name + ': browser errors: ' + pageErrors.join(' | '));
    }
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  await vite.close();
}

console.log(JSON.stringify(results, null, 2));
if (failures.length) {
  console.error('\nRadial-history preview smoke failed:');
  for (const failure of failures) console.error('  - ' + failure);
  process.exit(1);
}
console.log('\nRadial-history preview smoke passed for all six viewport widths and nine scenarios.');
