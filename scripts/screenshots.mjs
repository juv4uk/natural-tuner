#!/usr/bin/env node
/**
 * Regenerate docs/screenshots/ from the built app.
 *
 * Why this exists: issue #1 asks for desktop/mobile screenshots, and a
 * screenshot taken once by hand is a picture, not evidence - nobody can tell
 * which build it came from or reproduce it. This script builds the app,
 * serves the complete dist tree over a temporary localhost HTTP server so
 * every split Vite chunk loads from one origin, drives headless Chromium, and
 * prints the measurements the acceptance criteria name
 * (square dial, marker count, horizontal overflow) as machine-readable JSON.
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

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const report = [];
let staticServer;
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
  staticServer = createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }
    const relative = pathname.startsWith('/') ? pathname.slice(1) || 'index.html' : pathname || 'index.html';
    const filename = resolve(distRoot, relative);
    if (filename !== distRoot && !filename.startsWith(distRoot + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    try {
      const bytes = readFileSync(filename);
      response.writeHead(200, { 'Content-Type': contentTypes[extname(filename)] ?? 'application/octet-stream' });
      response.end(bytes);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  await new Promise((resolve, reject) => {
    staticServer.once('error', reject);
    staticServer.listen(0, '127.0.0.1', resolve);
  });
  const address = staticServer.address();
  if (!address || typeof address === 'string') throw new Error('Could not start the screenshot HTTP server.');
  const origin = 'http://127.0.0.1:' + address.port;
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
      return {
        dialPresent: true,
        width: Math.round(box.width),
        height: Math.round(box.height),
        // Acceptance criterion 6: the circle stays a circle on a narrow screen.
        square: Math.abs(box.width - box.height) <= 1,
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
  if (staticServer?.listening) {
    await new Promise((resolve) => staticServer.close(resolve));
  }
}

writeFileSync(
  join(OUT, 'report.json'),
  JSON.stringify({ generatedFrom: 'npm run build', viewports: report }, null, 2) + '\n',
  'utf8',
);
console.log(JSON.stringify(report, null, 2));

// With --assert the script is a check, not a generator: it exits non-zero when
// the acceptance criteria are not met, so CI can run it on every push. Without
// this the screenshots would rot silently - a script nothing runs is a script
// nobody has checked.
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
