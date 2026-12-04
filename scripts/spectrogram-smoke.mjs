#!/usr/bin/env node
/** Browser smoke test for the isolated spectrogram lab; it uses the built-in synthetic source. */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const PAGE_PATH = '/experiments/spectrogram/';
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

const vite = await createServer({
  configFile: resolve('vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, strictPort: false },
});
let browser;
const results = [];
const failures = [];

try {
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('Could not determine the Vite port.');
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
      if (message.type() === 'error' && !/favicon\.ico.*404/i.test(message.text())) {
        pageErrors.push(message.text());
      }
    });

    await page.goto(origin + PAGE_PATH, { waitUntil: 'networkidle0', timeout: 30_000 });
    await page.waitForFunction(
      () => Number(document.querySelector('#spectrogram')?.dataset.frames ?? 0) >= 8,
      { timeout: 15_000 },
    );

    const state = await page.evaluate(() => {
      const canvas = document.querySelector('#spectrogram');
      const pixels = canvas.getContext('2d').getImageData(75, 20, 900, 360).data;
      let litPixels = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] > 20 || pixels[index + 1] > 28 || pixels[index + 2] > 45) litPixels += 1;
      }
      return {
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        frameCount: Number(canvas.dataset.frames),
        durationSeconds: Number(canvas.dataset.durationSeconds),
        litPixels,
        title: document.querySelector('h1')?.textContent.trim(),
      };
    });

    if (state.scrollWidth > state.viewportWidth) failures.push(viewport.name + ': horizontal overflow');
    if (state.frameCount < 8) failures.push(viewport.name + ': too few spectral frames');
    if (state.litPixels < 100) failures.push(viewport.name + ': spectrogram canvas appears empty');
    if (!state.title?.includes('Спектрограма')) failures.push(viewport.name + ': page title is missing');
    if (pageErrors.length > 0) failures.push(viewport.name + ': browser errors: ' + pageErrors.join('; '));

    results.push({ viewport: viewport.name, ...state, browserErrors: pageErrors });
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  await vite.close();
}

if (failures.length > 0) {
  process.stderr.write(failures.join('\n') + '\n');
  process.exitCode = 1;
} else {
  process.stdout.write(JSON.stringify({ status: 'passed', results }, null, 2) + '\n');
}
