#!/usr/bin/env node
/**
 * Chromium acceptance for the isolated time-frequency spectrogram lab.
 * Uses Web Audio synthetic sources; it never requests microphone permission.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUT = resolve('.spectrogram-smoke');
const PAGE_PATH = '/docs/prototypes/spectrogram-lab.html';
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '1280', width: 1280, height: 900, deviceScaleFactor: 1 },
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
    throw new Error('Could not determine the Vite server port.');
  }
  const origin = 'http://127.0.0.1:' + address.port;
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--autoplay-policy=no-user-gesture-required',
    ],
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
    const initial = await page.evaluate(() => ({
      title: document.querySelector('h1')?.textContent.trim(),
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      canvas: Boolean(document.querySelector('#spectrogram')),
      noMicPrompt: !document.querySelector('#source-status')?.textContent.includes('дозвіл на мікрофон'),
    }));
    check(initial.title === 'Часова спектрограма',
      viewport.name + ': page title is missing or changed', failures);
    check(initial.width <= initial.viewport,
      viewport.name + ': horizontal overflow (' + initial.width + ' > ' + initial.viewport + ')', failures);
    check(initial.canvas, viewport.name + ': spectrogram canvas is missing', failures);

    await page.click('#start-tone');
    await page.waitForFunction(
      () => Number(document.querySelector('#spectrogram')?.dataset.columns ?? 0) >= 12,
      { timeout: 15000 },
    );
    const tone = await page.evaluate(() => {
      const canvas = document.querySelector('#spectrogram');
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let unique = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 20 || pixels[i + 1] > 30 || pixels[i + 2] > 45) unique += 1;
      }
      return {
        source: canvas.dataset.source,
        columns: Number(canvas.dataset.columns),
        energy: Number(canvas.dataset.signalEnergy),
        nonBackgroundPixels: unique,
        status: document.querySelector('#source-status')?.dataset.state,
      };
    });
    check(tone.source === 'synthetic-tone',
      viewport.name + ': harmonic tone was not selected', failures);
    check(tone.columns >= 12,
      viewport.name + ': harmonic tone produced too few time columns', failures);
    check(tone.energy > 500,
      viewport.name + ': harmonic tone produced an empty spectrum', failures);
    check(tone.nonBackgroundPixels > 100,
      viewport.name + ': rendered spectrogram image is blank', failures);
    check(tone.status === 'signal',
      viewport.name + ': synthetic tone status is not signal', failures);
    await page.screenshot({ path: join(OUT, viewport.name + '-harmonics.png'), fullPage: true });

    await page.click('#start-sweep');
    await page.waitForFunction(
      () => document.querySelector('#spectrogram')?.dataset.source === 'synthetic-sweep'
        && Number(document.querySelector('#spectrogram')?.dataset.columns ?? 0) >= 12,
      { timeout: 15000 },
    );
    const sweep = await page.evaluate(() => ({
      source: document.querySelector('#spectrogram')?.dataset.source,
      columns: Number(document.querySelector('#spectrogram')?.dataset.columns),
      energy: Number(document.querySelector('#spectrogram')?.dataset.signalEnergy),
      status: document.querySelector('#source-status')?.dataset.state,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    check(sweep.source === 'synthetic-sweep',
      viewport.name + ': sweep source was not selected', failures);
    check(sweep.columns >= 12 && sweep.energy > 500,
      viewport.name + ': sweep did not produce a visible time-frequency trace', failures);
    check(sweep.status === 'signal',
      viewport.name + ': sweep status is not signal', failures);
    check(!sweep.overflow,
      viewport.name + ': layout overflow appeared after switching to sweep', failures);
    await page.screenshot({ path: join(OUT, viewport.name + '-sweep.png'), fullPage: true });

    await page.click('#stop');
    const stopped = await page.evaluate(() => ({
      columns: Number(document.querySelector('#spectrogram')?.dataset.columns),
      state: document.querySelector('#source-status')?.dataset.state,
      sampleRate: document.querySelector('#sample-rate')?.textContent.trim(),
    }));
    check(stopped.columns === 0,
      viewport.name + ': Stop did not clear the time history', failures);
    check(stopped.state === 'idle',
      viewport.name + ': Stop did not return the status to idle', failures);
    check(stopped.sampleRate === '—',
      viewport.name + ': Stop did not clear the sample-rate readout', failures);

    results.push({ viewport: viewport.name, tone, sweep, stopped, pageErrors });
    check(pageErrors.length === 0,
      viewport.name + ': browser errors: ' + pageErrors.join(' | '), failures);
    await page.close();
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  if (browser) await browser.close();
  await vite.close();
}

writeFileSync(join(OUT, 'result.json'), JSON.stringify({ results, failures }, null, 2) + '\n');
console.log(JSON.stringify({ viewports: results.length, failures }, null, 2));
if (failures.length > 0) process.exitCode = 1;
