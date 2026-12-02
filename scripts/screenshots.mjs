#!/usr/bin/env node
/**
 * Regenerate docs/screenshots/ from the built app.
 *
 * This is an acceptance check, not just a screenshot helper: it measures the
 * circular dial, chromatic marker count/labels and mobile horizontal overflow.
 *
 * Serve the real Vite build over localhost instead of rewriting its HTML into a
 * file:// snapshot. Vite may split shared dependencies into additional chunks;
 * a local HTTP origin lets Chromium load those modules under the same CORS and
 * module-preload rules as the deployed PWA.
 *
 * Usage: npm run shots
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const OUT = 'docs/screenshots';
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2 },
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
      /* try the next one */
    }
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH to a Chromium binary.');
}

function startDistServer() {
  const distRoot = resolve('dist');
  const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
  };

  const server = createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }

    const requestedPath = resolve(distRoot, `.${pathname}`);
    if (requestedPath !== distRoot && !requestedPath.startsWith(distRoot + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    const filePath = pathname.endsWith('/') ? join(requestedPath, 'index.html') : requestedPath;

    try {
      const body = readFileSync(filePath);
      response.writeHead(200, {
        'Content-Type': contentTypes[extname(filePath)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });

  return new Promise((resolveServer, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Could not start the screenshot server.'));
        return;
      }
      resolveServer({
        server,
        origin: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const { server, origin } = await startDistServer();
const report = [];

try {
  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(origin + '/', {
      waitUntil: 'networkidle0',
      timeout: 60_000,
    });

    const metrics = await page.evaluate(() => {
      const stage = document.querySelector('.dial-stage');
      if (!stage) return { dialPresent: false };
      const box = stage.getBoundingClientRect();
      return {
        dialPresent: true,
        width: Math.round(box.width),
        height: Math.round(box.height),
        square: Math.abs(box.width - box.height) <= 1,
        markers: document.querySelectorAll('.dial-note-dot').length,
        labels: [...document.querySelectorAll('.dial-note-label')].map((el) =>
          el.textContent.trim(),
        ),
        horizontalOverflow:
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    await page.screenshot({
      path: join(OUT, `${viewport.name}.jpg`),
      fullPage: true,
      type: 'jpeg',
      quality: 82,
    });
    const stage = await page.$('.dial-stage');
    if (stage) await stage.screenshot({ path: join(OUT, `${viewport.name}-dial.png`) });

    report.push({ viewport: viewport.name, ...metrics, errors });
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolveClose, rejectClose) => {
    server.close((error) => error ? rejectClose(error) : resolveClose());
  });
}

writeFileSync(
  join(OUT, 'report.json'),
  JSON.stringify({ generatedFrom: 'npm run build', viewports: report }, null, 2) + '\n',
  'utf8',
);
console.log(JSON.stringify(report, null, 2));

if (process.argv.includes('--assert')) {
  const failures = [];
  for (const entry of report) {
    const where = entry.viewport;
    if (!entry.dialPresent) failures.push(`${where}: the dial is missing from the page`);
    if (!entry.square) failures.push(`${where}: the dial is ${entry.width}x${entry.height}, not a circle`);
    if (entry.markers !== 12) failures.push(`${where}: expected 12 chromatic markers, found ${entry.markers}`);
    if (entry.horizontalOverflow) failures.push(`${where}: the page scrolls horizontally`);
    if (entry.errors.length) failures.push(`${where}: page errors: ${entry.errors.join('; ')}`);
    const expected = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
    if (JSON.stringify(entry.labels) !== JSON.stringify(expected)) {
      failures.push(`${where}: labels are ${JSON.stringify(entry.labels)}, expected ${JSON.stringify(expected)}`);
    }
  }
  if (failures.length) {
    console.error('\nDial acceptance failed:');
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log('\nDial acceptance passed for every viewport.');
}
