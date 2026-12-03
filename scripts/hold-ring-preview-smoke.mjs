#!/usr/bin/env node
/**
 * Browser acceptance for the isolated hold-ring dial preview.
 * Runs the actual Vite module graph in Chromium at narrow and desktop widths.
 */
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUT = resolve('.hold-ring-preview');
const PAGE_PATH = '/experiments/hold-ring-dial-preview/index.html';
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '360', width: 360, height: 780, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '430', width: 430, height: 932, deviceScaleFactor: 2 },
  { name: '768', width: 768, height: 900, deviceScaleFactor: 1 },
  { name: '1280', width: 1280, height: 900, deviceScaleFactor: 1 },
];
const SCENARIOS = [
  { value: 'stable', verdict: 'holding' },
  { value: 'transition', verdict: 'wobbling' },
  { value: 'drift', verdict: 'wobbling' },
  { value: 'off', verdict: 'off' },
  { value: 'warming', verdict: 'warming' },
  { value: 'silent', verdict: 'silent' },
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

    await page.goto(origin + PAGE_PATH, { waitUntil: 'networkidle0', timeout: 30000 });

    const metrics = await page.evaluate(() => {
      const stage = document.querySelector('.dial-stage');
      const center = document.querySelector('.dial-center');
      const ring = document.querySelector('#hold-ring-arc');
      const status = document.querySelector('#hold-status');
      const announcement = document.querySelector('#hold-announcement');
      const demoDisclaimer = document.querySelector('.demo-disclaimer');
      if (!stage || !center || !ring || !status || !announcement || !demoDisclaimer) {
        return { complete: false };
      }
      const stageRect = stage.getBoundingClientRect();
      const centerRect = center.getBoundingClientRect();
      const announcementRect = announcement.getBoundingClientRect();
      const announcementStyle = getComputedStyle(announcement);
      const firstDialLabel = stage.querySelector('.dial-label');
      const labelFontSize = firstDialLabel ? Number.parseFloat(getComputedStyle(firstDialLabel).fontSize) : 0;
      return {
        complete: true,
        stageWidth: Math.round(stageRect.width),
        stageHeight: Math.round(stageRect.height),
        square: Math.abs(stageRect.width - stageRect.height) <= 1,
        centerWidthRatio: centerRect.width / stageRect.width,
        ringRadius: Number(ring.getAttribute('r')),
        noteLabels: document.querySelectorAll('#dial-markers text').length,
        renderedLabelFontSize: labelFontSize * stageRect.width / 360,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
        hasDemoDisclaimer: /статичні макетні значення, не live-вимірювання/u.test(demoDisclaimer.textContent ?? ''),
        hasLiveAnnouncement: announcement.getAttribute('aria-live') === 'polite',
        announcementVisuallyHidden: announcementRect.width <= 1.5
          && announcementRect.height <= 1.5
          && announcementStyle.overflow === 'hidden'
          && announcementStyle.position === 'absolute',
      };
    });

    check(metrics.complete, viewport.name + ': preview elements are missing', failures);
    if (metrics.complete) {
      check(metrics.square, viewport.name + ': dial is not square', failures);
      check(!metrics.horizontalOverflow, viewport.name + ': horizontal overflow detected', failures);
      check(Math.abs(metrics.centerWidthRatio - 0.7) < 0.01,
        viewport.name + ': central readout width changed from the 70% preview baseline', failures);
      check(metrics.ringRadius === 168,
        viewport.name + ': hold ring is not on the expected outer radius 168', failures);
      check(metrics.noteLabels === 12,
        viewport.name + ': expected 12 note labels, found ' + metrics.noteLabels, failures);
      const minimumRenderedLabelSize = viewport.width <= 360 ? 13 : 12;
      check(metrics.renderedLabelFontSize >= minimumRenderedLabelSize,
        viewport.name + ': note labels render at ' + metrics.renderedLabelFontSize.toFixed(1)
          + 'px, expected at least ' + minimumRenderedLabelSize + 'px', failures);
      check(metrics.hasDemoDisclaimer,
        viewport.name + ': static A4/432 Hz/+2.4 cent sample values are not labelled as illustrative', failures);
      check(metrics.hasLiveAnnouncement,
        viewport.name + ': verdict-only live announcement region is missing', failures);
      check(metrics.announcementVisuallyHidden,
        viewport.name + ': screen-reader announcement is not visually hidden', failures);
    }

    for (const scenario of SCENARIOS) {
      await page.select('#scenario', scenario.value);
      const expectedClass = 'hold-ring--' + scenario.verdict;
      try {
        await page.waitForFunction(
          (className) => document.querySelector('#hold-ring-arc')?.classList.contains(className),
          { timeout: 5000 },
          expectedClass,
        );
      } catch {
        const actual = await page.$eval('#hold-ring-arc', (node) => node.getAttribute('class'));
        failures.push(viewport.name + ': scenario ' + scenario.value
          + ' expected ' + expectedClass + ', got ' + actual);
      }
    }

    // The stable signal must remain stable at both common tracker rates.
    await page.select('#scenario', 'stable');
    for (const sampleStep of ['50', '20']) {
      await page.select('#sample-rate', sampleStep);
      try {
        await page.waitForFunction(
          () => document.querySelector('#hold-ring-arc')?.classList.contains('hold-ring--holding'),
          { timeout: 5000 },
        );
      } catch {
        failures.push(viewport.name + ': stable signal failed at '
          + (sampleStep === '50' ? '20 Hz' : '50 Hz'));
      }
    }

    // A real state transition must be cadence-invariant, not just a steady note.
    await page.select('#scenario', 'transition');
    for (const sampleStep of ['50', '20']) {
      await page.select('#sample-rate', sampleStep);
      try {
        await page.waitForFunction(
          () => document.querySelector('#hold-ring-arc')?.classList.contains('hold-ring--wobbling'),
          { timeout: 5000 },
        );
        const transitionLabel = await page.$eval('#hold-status', (node) => node.textContent ?? '');
        check(transitionLabel.includes('50%'),
          viewport.name + ': 0¢→+20¢ transition should keep 50% in tune, got ' + transitionLabel,
          failures);
      } catch {
        failures.push(viewport.name + ': transition scenario failed at '
          + (sampleStep === '50' ? '20 Hz' : '50 Hz'));
      }
    }

    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const transitionDuration = await page.$eval(
      '#hold-ring-arc',
      (node) => getComputedStyle(node).transitionDuration,
    );
    check(transitionDuration.split(',').every((value) => Number.parseFloat(value) === 0),
      viewport.name + ': reduced-motion did not disable the arc transition', failures);

    await page.select('#scenario', 'stable');
    await page.screenshot({ path: join(OUT, viewport.name + '.png') });
    results.push({
      viewport: viewport.name,
      ...metrics,
      transitionDuration,
      pageErrors,
    });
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
  console.error('\nHold-ring preview smoke failed:');
  for (const failure of failures) console.error('  - ' + failure);
  process.exit(1);
}
console.log('\nHold-ring preview smoke passed for all six viewport widths.');
