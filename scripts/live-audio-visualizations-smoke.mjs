#!/usr/bin/env node
/**
 * Exercise the live oscillogram and spectrogram against Chromium's fake mic.
 * This verifies UI wiring and render cost, not physical microphone quality.
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUT = resolve('.live-audio-visualizations-smoke');
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '1280', width: 1280, height: 900, deviceScaleFactor: 1 },
];
const failures = [];
const results = [];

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

function check(condition, message) {
  if (!condition) failures.push(message);
}

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const distRoot = resolve('dist');
const server = createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  const relative = pathname.startsWith('/') ? pathname.slice(1) || 'index.html' : pathname || 'index.html';
  const filename = resolve(distRoot, relative);
  if (filename !== distRoot && !filename.startsWith(distRoot + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    // Read first: if the asset is absent, headers have not been sent and the
    // 404 below remains valid. Writing 200 before readFileSync can throw would
    // make the catch path attempt a second writeHead() and crash Node.
    const body = readFileSync(filename);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(filename)] ?? 'application/octet-stream',
    });
    response.end(body);
  } catch {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    response.writeHead(404).end('Not found');
  }
});

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start static smoke server.');
  const origin = 'http://127.0.0.1:' + address.port;

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.evaluateOnNewDocument(() => {
      const stats = {
        rafFrames: 0,
        firstRafAt: 0,
        lastRafAt: 0,
        canvases: {},
      };
      Object.defineProperty(window, '__liveVisualStats', { value: stats });
      const nativeRaf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => nativeRaf((time) => {
        stats.rafFrames += 1;
        if (!stats.firstRafAt) stats.firstRafAt = time;
        stats.lastRafAt = time;
        callback(time);
      });

      const prototype = CanvasRenderingContext2D.prototype;
      for (const method of ['stroke', 'putImageData']) {
        const nativeMethod = prototype[method];
        prototype[method] = function(...args) {
          const id = this.canvas?.id || 'other';
          const record = stats.canvases[id] || (stats.canvases[id] = {
            calls: 0,
            totalMs: 0,
            maxMs: 0,
          });
          const started = performance.now();
          try {
            return nativeMethod.apply(this, args);
          } finally {
            const elapsed = performance.now() - started;
            record.calls += 1;
            record.totalMs += elapsed;
            record.maxMs = Math.max(record.maxMs, elapsed);
          }
        };
      }
    });

    const pageErrors = [];
    const httpErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/favicon\.ico.*404/i.test(message.text())) {
        pageErrors.push(message.text());
      }
    });
    page.on('response', (response) => {
      if (response.status() >= 400 && !/favicon\.ico(?:\?|$)/i.test(response.url())) {
        httpErrors.push(response.status() + ' ' + response.url());
      }
    });

    await page.goto(origin + '/index.html', { waitUntil: 'networkidle0', timeout: 60_000 });
    const initial = await page.evaluate(() => ({
      status: document.querySelector('#audio-status')?.textContent.trim(),
      oscillogram: document.querySelector('#oscillogram-status')?.textContent.trim(),
      spectrogram: document.querySelector('#spectrogram-status')?.textContent.trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      canvases: Boolean(document.querySelector('#oscillogram-canvas') && document.querySelector('#spectrogram-canvas')),
    }));
    check(initial.status === 'Мікрофон вимкнено',
      viewport.name + ': microphone should start disabled');
    check(initial.overflow === false,
      viewport.name + ': page overflows before capture');
    check(initial.canvases,
      viewport.name + ': live visual canvases are missing');
    check(/Увімкни мікрофон/.test(initial.oscillogram ?? '') &&
      /Увімкни мікрофон/.test(initial.spectrogram ?? ''),
    viewport.name + ': initial no-signal guidance is missing');

    await page.click('#start-button');
    try {
      await page.waitForFunction(() => {
        const status = document.querySelector('#audio-status');
        return status?.classList.contains('status-live')
          && status.textContent.includes('Мікрофон активний');
      }, { timeout: 12_000 });
    } catch {
      const status = await page.$eval('#audio-status', (node) => node.textContent);
      check(false, viewport.name + ': fake microphone did not start: ' + status);
    }

    try {
      await page.waitForFunction(() => {
        const status = document.querySelector('#spectrogram-status')?.textContent ?? '';
        return /кадрів:\s*[1-9]\d*/.test(status);
      }, { timeout: 12_000 });
    } catch {
      const status = await page.$eval('#spectrogram-status', (node) => node.textContent);
      check(false, viewport.name + ': live spectrum history did not advance: ' + status);
    }

    // Check the polar mode first (it needs signal, not a pitch lock).
    await page.select('#oscillogram-mode', 'polar');
    await new Promise((resolve) => setTimeout(resolve, 700));
    const polar = await page.evaluate(() => ({
      status: document.querySelector('#oscillogram-status')?.textContent.trim(),
      frames: Number(window.__liveVisualStats.rafFrames),
      canvases: window.__liveVisualStats.canvases,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    check(!/Увімкни мікрофон/.test(polar.status ?? ''),
      viewport.name + ': polar oscillogram did not leave its initial state');
    check((polar.canvases['oscillogram-canvas']?.calls ?? 0) > 0,
      viewport.name + ': oscillogram draw calls were not observed');
    check((polar.canvases['spectrogram-canvas']?.calls ?? 0) > 0,
      viewport.name + ': spectrogram draw calls were not observed');
    check(!polar.overflow,
      viewport.name + ': live visual panel overflows after microphone start');

    // Phase modes may correctly remain unlocked on an unpitched fake device.
    // They must never invent a pitch just to draw a phase-locked picture.
    const modeResults = [];
    for (const mode of ['phase-locked', 'portrait']) {
      await page.select('#oscillogram-mode', mode);
      await new Promise((resolve) => setTimeout(resolve, 180));
      const state = await page.$eval('#oscillogram-status', (node) => node.textContent.trim());
      const allowed = /Фаза прив’язана|Фазовий портрет|потребує впевненої виміряної f₀/.test(state);
      check(allowed,
        viewport.name + ': ' + mode + ' has an unexpected state: ' + state);
      modeResults.push({ mode, status: state });
    }

    await new Promise((resolve) => setTimeout(resolve, 1_000));
    const metrics = await page.evaluate(() => {
      const stats = window.__liveVisualStats;
      const spanMs = Math.max(1, stats.lastRafAt - stats.firstRafAt);
      const rate = stats.rafFrames > 1 ? (stats.rafFrames - 1) * 1000 / spanMs : 0;
      return {
        rafFrames: stats.rafFrames,
        observedRafFps: Number(rate.toFixed(1)),
        canvases: stats.canvases,
        spectrumStatus: document.querySelector('#spectrogram-status')?.textContent.trim(),
      };
    });
    check(metrics.rafFrames > 10,
      viewport.name + ': too few animation frames were observed');
    check((metrics.canvases['spectrogram-canvas']?.calls ?? 0) > 1,
      viewport.name + ': spectrogram did not redraw over time');
    await page.screenshot({ path: join(OUT, viewport.name + '-live.png'), fullPage: true });

    await page.click('#stop-button');
    try {
      await page.waitForFunction(
        () => document.querySelector('#audio-status')?.textContent.includes('Мікрофон вимкнено'),
        { timeout: 5_000 },
      );
    } catch {
      check(false, viewport.name + ': Stop did not close the microphone session');
    }

    const stopped = await page.evaluate(() => ({
      micStatus: document.querySelector('#audio-status')?.textContent.trim(),
      spectrumStatus: document.querySelector('#spectrogram-status')?.textContent.trim(),
      oscillogramStatus: document.querySelector('#oscillogram-status')?.textContent.trim(),
      stopDisabled: document.querySelector('#stop-button')?.disabled,
    }));
    check(stopped.stopDisabled === true,
      viewport.name + ': Stop control remained enabled after closing capture');
    check(/Увімкни мікрофон/.test(stopped.spectrogramStatus ?? ''),
      viewport.name + ': spectrogram history was not cleared on capture Stop');
    check(/Сигнал відсутній|Увімкни мікрофон|потребує впевненої виміряної f₀/.test(stopped.oscillogramStatus ?? ''),
      viewport.name + ': oscillogram did not return to its no-signal state');

    check(pageErrors.length === 0,
      viewport.name + ': browser errors: ' + pageErrors.join(' | '));
    check(httpErrors.length === 0,
      viewport.name + ': HTTP errors: ' + httpErrors.join(' | '));

    results.push({ viewport: viewport.name, initial, polar, modeResults, metrics, stopped, pageErrors, httpErrors });
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

writeFileSync(join(OUT, 'result.json'), JSON.stringify({ results, failures }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ viewportCount: results.length, failures }, null, 2) + '\n');
if (failures.length > 0) process.exitCode = 1;
