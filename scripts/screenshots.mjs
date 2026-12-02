#!/usr/bin/env node
/**
 * Regenerate docs/screenshots/ from the built app.
 *
 * Why this exists: issue #1 asks for desktop/mobile screenshots, and a
 * screenshot taken once by hand is a picture, not evidence - nobody can tell
 * which build it came from or reproduce it. This script builds the app,
 * inlines the bundle into one file so no server is needed, drives headless
 * Chromium, and prints the measurements the acceptance criteria name
 * (square dial, marker count, horizontal overflow) as machine-readable JSON.
 *
 * Usage: npm run shots
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const OUT = 'docs/screenshots';
const SNAPSHOT = '.screenshots-snapshot.html';
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2 },
];

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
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

function inlineBundle() {
  const html = readFileSync('dist/index.html', 'utf8');
  const asset = (extension) =>
    readdirSync('dist/assets').find((name) => name.endsWith(extension));

  const css = readFileSync(join('dist/assets', asset('.css')), 'utf8');
  const js = readFileSync(join('dist/assets', asset('.js')), 'utf8');

  // Inline everything: a file:// page cannot load sibling assets (CORS), and
  // running a server just to take a picture adds a moving part that can fail.
  return html
    .replace(/<link[^>]+rel="stylesheet"[^>]*>/, `<style>${css}</style>`)
    .replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/, `<script type="module">${js}</script>`)
    .replace(/<link rel="manifest"[^>]*>/, '');
}

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });
writeFileSync(SNAPSHOT, inlineBundle(), 'utf8');

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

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

    await page.goto(`file://${process.cwd()}/${SNAPSHOT}`, {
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
}

writeFileSync(
  join(OUT, 'report.json'),
  JSON.stringify({ generatedFrom: 'npm run build', viewports: report }, null, 2) + '\n',
  'utf8',
);
console.log(JSON.stringify(report, null, 2));
