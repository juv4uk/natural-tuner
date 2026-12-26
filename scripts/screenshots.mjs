#!/usr/bin/env node
/**
 * Regenerate docs/screenshots/ from the built app.
 *
 * The build may contain several HTML entry points and shared Vite chunks.
 * Serve the real dist directory over HTTP so every stylesheet, script and
 * shared module is loaded by Chromium exactly as it is on the deployed site.
 *
 * The script prints the measurements named by the dial acceptance criteria
 * (square dial, marker count, horizontal overflow) as machine-readable JSON.
 *
 * Usage: npm run shots
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const OUT = 'docs/screenshots';
const DIST_ROOT = resolve('dist');
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2 },
];

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    // GitHub's ubuntu-latest ships Google Chrome, not a `chromium` binary.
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

function createStaticServer() {
  return createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed');
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400).end('Invalid request path');
      return;
    }

    const relative = pathname.replace(/^\/+/, '') || 'index.html';
    const filename = resolve(DIST_ROOT, relative);
    if (filename !== DIST_ROOT && !filename.startsWith(DIST_ROOT + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }

    try {
      const bytes = readFileSync(filename);
      response.writeHead(200, {
        'Content-Type': CONTENT_TYPES[extname(filename)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      if (request.method === 'HEAD') response.end();
      else response.end(bytes);
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    }
  });
}

async function listen(server) {
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not start the screenshots HTTP server.');
  }
  return 'http://127.0.0.1:' + address.port;
}

async function closeServer(server) {
  if (!server.listening) return;
  await new Promise((resolveClose, reject) => {
    server.close((error) => error ? reject(error) : resolveClose());
  });
}

execFileSync(npmCommand, ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

const server = createStaticServer();
const origin = await listen(server);
let browser;

const report = [];
try {
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(origin + '/index.html', {
      waitUntil: 'networkidle0',
      timeout: 60_000,
    });

    const metrics = await page.evaluate(() => {
      const stage = document.querySelector('.dial-stage');
      if (!stage) return { dialPresent: false };
      const box = stage.getBoundingClientRect();
      const noteLabel = stage.querySelector('.dial-note-label');
      const centreDisc = stage.querySelector('.dial-center-disc');
      const centreBounds = centreDisc?.getBBox();
      const centreFrequency = stage.querySelector('.dial-center #measured-frequency');
      const centreCents = stage.querySelector('.dial-center #cents-value');
      const centreOctave = stage.querySelector('.dial-center #dial-octave');
      const needle = stage.querySelector('.dial-needle-outline');
      const needleHub = stage.querySelector('.dial-needle-hub');
      const needleStyle = needle ? getComputedStyle(needle) : null;
      const hubStyle = needleHub ? getComputedStyle(needleHub) : null;
      return {
        dialPresent: true,
        noteLabelFontSize: noteLabel
          ? Number.parseFloat(getComputedStyle(noteLabel).fontSize)
          : 0,
        width: Math.round(box.width),
        height: Math.round(box.height),
        // The outer dial and its SVG centre must both remain true circles.
        square: Math.abs(box.width - box.height) <= 1,
        centreDiscPresent: Boolean(centreDisc),
        centreDiscSquare: Boolean(centreBounds)
          && Math.abs(centreBounds.width - centreBounds.height) <= 0.01,
        centreDiscRadius: Number(centreDisc?.getAttribute('r') ?? 0),
        centreFrequencyIsCentered: Boolean(centreFrequency)
          && centreFrequency.tagName.toLowerCase() === 'text'
          && centreFrequency.getAttribute('x') === '180'
          && centreFrequency.getAttribute('y') === '202',
        centreCentsPresent: Boolean(centreCents)
          && centreCents.tagName.toLowerCase() === 'text'
          && centreCents.getAttribute('x') === '146',
        centreOctavePresent: Boolean(centreOctave)
          && centreOctave.tagName.toLowerCase() === 'text'
          && centreOctave.getAttribute('x') === '214',
        needleOutlineOnly: Boolean(needle) && needleStyle?.fill === 'none'
          && needleStyle.stroke !== 'none' && Number.parseFloat(needleStyle.strokeWidth) >= 1,
        needleHubOutlineOnly: Boolean(needleHub) && hubStyle?.fill === 'none'
          && hubStyle.stroke !== 'none',
        markers: document.querySelectorAll('.dial-note-dot').length,
        labels: [...document.querySelectorAll('.dial-note-label')].map((el) =>
          el.textContent.trim(),
        ),
        // Acceptance criterion 6: no horizontal scrolling.
        horizontalOverflow:
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    // Full-page shots are large; JPEG at 82 keeps them a fraction of the size
    // without visible loss on a flat dark UI. The dial itself stays PNG so the
    // tick marks and labels remain crisp.
    await page.screenshot({
      path: join(OUT, viewport.name + '.jpg'),
      fullPage: true,
      type: 'jpeg',
      quality: 82,
    });
    const stage = await page.$('.dial-stage');
    if (stage) await stage.screenshot({ path: join(OUT, viewport.name + '-dial.png') });

    report.push({ viewport: viewport.name, ...metrics, errors });
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  await closeServer(server);
}

writeFileSync(
  join(OUT, 'report.json'),
  JSON.stringify({ generatedFrom: 'npm run build', viewports: report }, null, 2) + '\n',
  'utf8',
);
console.log(JSON.stringify(report, null, 2));

// With --assert the script is a check, not a generator: it exits non-zero when
// the acceptance criteria are not met, so CI can run it on every push.
if (process.argv.includes('--assert')) {
  const failures = [];
  for (const entry of report) {
    const where = entry.viewport;
    if (!entry.dialPresent) failures.push(`${where}: the dial is missing from the page`);
    if (!entry.square) failures.push(`${where}: the dial is ${entry.width}x${entry.height}, not a circle`);
    if (!entry.centreDiscPresent || !entry.centreDiscSquare
      || entry.centreDiscRadius <= 84 || entry.centreDiscRadius >= 104) {
      failures.push(`${where}: the centre disc must be a compact circle that stays clear of the radial history track (84 < r < 104)`);
    }
    if (!entry.centreFrequencyIsCentered) {
      failures.push(`${where}: the centre must contain the measured frequency at (180, 202)`);
    }
    if (!entry.centreCentsPresent || !entry.centreOctavePresent) {
      failures.push(`${where}: the centre must show cents and octave indicators`);
    }
    if (!entry.needleOutlineOnly || !entry.needleHubOutlineOnly) {
      failures.push(`${where}: the needle and hub must have transparent interiors and visible outlines`);
    }
    if (entry.markers !== 12) failures.push(`${where}: expected 12 chromatic markers, found ${entry.markers}`);
    const minimumLabelSize = where === 'mobile' ? 14 : 16;
    if (entry.noteLabelFontSize < minimumLabelSize) {
      failures.push(`${where}: note labels are ${entry.noteLabelFontSize}px, expected at least ${minimumLabelSize}px`);
    }
    if (entry.horizontalOverflow) failures.push(`${where}: the page scrolls horizontally`);
    if (entry.errors.length) failures.push(`${where}: page errors: ${entry.errors.join('; ')}`);
    const expected = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
    if (JSON.stringify(entry.labels) !== JSON.stringify(expected)) {
      failures.push(where + ': labels are ' + JSON.stringify(entry.labels) + ', expected ' + JSON.stringify(expected));
    }
  }
  if (failures.length) {
    console.error('\nDial acceptance failed:');
    for (const failure of failures) console.error('  - ' + failure);
    process.exit(1);
  }
  console.log('\nDial acceptance passed for every viewport.');
}
