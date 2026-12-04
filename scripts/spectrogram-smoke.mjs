#!/usr/bin/env node
/** Browser acceptance for the isolated time-frequency spectrogram lab. */
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUTPUT = resolve('.spectrogram-preview');
const PAGE_PATH = '/experiments/spectrogram/index.html';
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '768', width: 768, height: 900, deviceScaleFactor: 1 },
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
      // Try the next candidate.
    }
  }
  throw new Error('Chromium is unavailable. Set CHROMIUM_PATH to its executable.');
}

function check(condition, message, failures) {
  if (!condition) failures.push(message);
}

mkdirSync(OUTPUT, { recursive: true });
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
  if (!address || typeof address === 'string') throw new Error('Could not determine Vite port.');
  const origin = 'http://127.0.0.1:' + address.port;
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  });

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/favicon\\.ico.*404/i.test(message.text())) {
        pageErrors.push(message.text());
      }
    });
    await page.goto(origin + PAGE_PATH, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(() => Number(document.documentElement.dataset.frames || 0) >= 5, { timeout: 15000 });

    const initial = await page.evaluate(() => {
      const canvas = document.querySelector('#spectrogram');
      const plot = canvas.getContext('2d');
      const pixels = plot.getImageData(0, 0, canvas.width, canvas.height).data;
      let colored = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] > 35 || pixels[index + 1] > 45 || pixels[index + 2] > 65) colored += 1;
      }
      return {
        width: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
        frames: Number(document.documentElement.dataset.frames || 0),
        colored,
        axis: document.querySelector('.frequency-axis')?.textContent ?? '',
        status: document.querySelector('#signal-state')?.textContent ?? '',
      };
    });
    check(initial.width <= initial.viewport,
      viewport.name + ': horizontal overflow (' + initial.width + ' > ' + initial.viewport + ')', failures);
    check(initial.frames >= 5, viewport.name + ': fewer than five rendered FFT columns', failures);
    check(initial.colored > 50, viewport.name + ': spectrogram raster is blank', failures);
    check(/6 кГц/.test(initial.axis) && /80 Гц/.test(initial.axis),
      viewport.name + ': logarithmic frequency labels are missing', failures);

    await page.select('#scenario', 'sweep');
    await page.waitForFunction(() => Number(document.documentElement.dataset.frames || 0) >= 8, { timeout: 10000 });
    await page.select('#scenario', 'silence');
    await page.waitForFunction(() => /Сигналу немає/.test(document.querySelector('#signal-state')?.textContent || ''),
      { timeout: 10000 });
    await page.select('#scenario', 'harmonics');
    await page.waitForFunction(() => Number(document.documentElement.dataset.frames || 0) >= 12, { timeout: 10000 });

    if (viewport.width === 1280) {
      await page.click('#start-mic');
      await page.waitForFunction(() => /Мікрофон активний/.test(document.querySelector('#signal-state')?.textContent || ''),
        { timeout: 12000 });
      await page.click('#stop-mic');
      await page.waitForFunction(() => /Мікрофон зупинено/.test(document.querySelector('#signal-state')?.textContent || ''),
        { timeout: 5000 });
    }

    await page.screenshot({ path: join(OUTPUT, viewport.name + '.png'), fullPage: true });
    check(pageErrors.length === 0,
      viewport.name + ': browser errors: ' + pageErrors.join(' | '), failures);
    results.push({ viewport: viewport.name, frames: initial.frames, coloredPixels: initial.colored, browserErrors: pageErrors.length });
    await page.close();
  }

  const summary = { success: failures.length === 0, viewports: results, failures };
  process.stdout.write(JSON.stringify(summary, null, 2) + '\\n');
  if (failures.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await vite.close();
}
