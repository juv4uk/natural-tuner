#!/usr/bin/env node
/**
 * Drive the built app the way a player would, and fail if it misbehaves.
 *
 * Why this exists: on 2026-12-02 a merge left conflict markers in `src/main.ts`
 * and `main` stopped compiling. The suite stayed green through it, because no
 * test imported that file — 328 tests, none of which touched the one module the
 * whole app is built from. A green suite that never loads the app proves nothing
 * about the app.
 *
 * This script loads the real build in headless Chromium, interacts with the
 * controls, and asserts the behaviour a player would notice. It also fails on
 * any page error, which is the cheapest possible guard against a broken bundle.
 *
 * Usage: npm run ui:smoke
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const SNAPSHOT = '.ui-smoke-snapshot.html';
const OUT = '.ui-smoke';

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
      /* next */
    }
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH to a Chromium binary.');
}

function inlineBundle() {
  const html = readFileSync('dist/index.html', 'utf8');
  const asset = (extension) => readdirSync('dist/assets').find((name) => name.endsWith(extension));
  const css = readFileSync(join('dist/assets', asset('.css')), 'utf8');
  const js = readFileSync(join('dist/assets', asset('.js')), 'utf8');
  return html
    .replace(/<link[^>]+rel="stylesheet"[^>]*>/, `<style>${css}</style>`)
    .replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/, `<script type="module">${js}</script>`)
    .replace(/<link[^>]+(?:rel="(?:manifest|icon|apple-touch-icon)"|href="\/")[^>]*>/g, '');
}

const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });
writeFileSync(SNAPSHOT, inlineBundle(), 'utf8');

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(`file://${process.cwd()}/${SNAPSHOT}`, { waitUntil: 'networkidle0', timeout: 60_000 });

  // 1. The bundle loaded at all. Conflict markers or a syntax error land here.
  check(errors.length === 0, `the page reported errors: ${errors.join(' | ')}`);

  const options = await page.$$eval('#profile-select option', (nodes) =>
    nodes.map((node) => ({ value: node.value, text: node.textContent.trim() })),
  );
  check(options.length >= 11, `expected at least 11 profiles in the selector, found ${options.length}`);

  const ragas = options.filter((option) => option.value.startsWith('raga-'));
  check(ragas.length === 3, `expected 3 raga profiles, found ${ragas.length}`);

  // 2. Every raga can be selected, and selecting it reveals its panel.
  for (const raga of ragas) {
    await page.select('#profile-select', raga.value);
    const state = await page.evaluate(() => ({
      panelHidden: document.querySelector('#raga-panel').hidden,
      saHidden: document.querySelector('#sa-field').hidden,
      aroha: document.querySelector('#raga-aroha').textContent,
      avaroha: document.querySelector('#raga-avaroha').textContent,
      vaadi: document.querySelector('#raga-vaadi').textContent,
      targetRatio: document.querySelector('#target-ratio').textContent,
    }));
    check(!state.panelHidden, `${raga.value}: the raga panel stayed hidden`);
    check(!state.saHidden, `${raga.value}: the Sa field stayed hidden on a raga profile`);
    check(state.aroha.includes('S'), `${raga.value}: aroha is empty`);
    check(state.avaroha.includes('S'), `${raga.value}: avaroha is empty`);
    check(state.vaadi.length > 0, `${raga.value}: vaadi is empty`);
  }

  // 3. A manual Sa moves the pitches and leaves the intervals alone.
  await page.select('#profile-select', ragas[0].value);
  const before = await page.evaluate(() => ({
    target: document.querySelector('#target-frequency').textContent,
    ratio: document.querySelector('#target-ratio').textContent,
  }));

  await page.evaluate(() => {
    const input = document.querySelector('#sa-custom');
    input.value = '300';
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const after = await page.evaluate(() => ({
    target: document.querySelector('#target-frequency').textContent,
    ratio: document.querySelector('#target-ratio').textContent,
    source: document.querySelector('#sa-source').textContent,
  }));
  check(after.target !== before.target, 'a manual Sa did not change the target frequency');
  check(after.ratio === before.ratio, 'a manual Sa changed the interval ratio');
  check(after.source.includes('вручну'), `the Sa provenance badge says "${after.source}", expected "вручну"`);

  // 4. A Western profile hides the Sa field again: it has no movable Sa.
  await page.select('#profile-select', 'c-major-5-limit');
  const western = await page.evaluate(() => ({
    saHidden: document.querySelector('#sa-field').hidden,
    panelHidden: document.querySelector('#raga-panel').hidden,
    markers: document.querySelectorAll('.dial-note-dot').length,
  }));
  check(western.saHidden, 'the Sa field is still visible on a Western profile');
  check(western.panelHidden, 'the raga panel is still visible on a Western profile');
  check(western.markers >= 6, `expected dial markers on a Western profile, found ${western.markers}`);

  // 5. Nothing threw while we clicked through all of that.
  check(errors.length === 0, `interaction produced page errors: ${errors.join(' | ')}`);

  await page.screenshot({ path: join(OUT, 'ui-smoke.png'), fullPage: true });

  // 6. The separate raga-practice route is a real built page, not just a source
  // file that happens to type-check. Serve dist over localhost so its assets and
  // production service worker resolve exactly as they do on GitHub Pages.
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
  const staticServer = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const relative = pathname.startsWith('/') ? pathname.slice(1) || 'index.html' : pathname || 'index.html';
    const filename = resolve(distRoot, relative);
    if (filename !== distRoot && !filename.startsWith(distRoot + sep)) {
      response.writeHead(403).end();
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
  if (!address || typeof address === 'string') throw new Error('Could not start the UI smoke server.');
  const origin = 'http://127.0.0.1:' + address.port;

  try {
    await page.goto(origin + '/raga-practice.html', { waitUntil: 'networkidle0', timeout: 60_000 });
    const practiceOptions = await page.$$eval('#raga-select option', (nodes) =>
      nodes.map((node) => node.value),
    );
    check(practiceOptions.length === 3, `raga practice should offer 3 researched ragas, found ${practiceOptions.length}`);

    await page.select('#raga-select', 'raga-yaman-5lim');
    await page.$eval('#sa-frequency', (input) => {
      input.value = '177.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const practiceReady = await page.evaluate(() => ({
      sa: document.querySelector('#sa-readout').textContent,
      steps: document.querySelectorAll('#sequence-steps .sequence-step').length,
      playDisabled: document.querySelector('#play-aroha').disabled,
      droneDisabled: document.querySelector('#start-drone').disabled,
      pakadDisabled: document.querySelector('#play-pakad').disabled,
    }));
    check(practiceReady.sa.includes('177.50'), `practice did not apply entered Sa: ${practiceReady.sa}`);
    check(practiceReady.steps === 7, `Yaman aroha should show 7 swaras, found ${practiceReady.steps}`);
    check(!practiceReady.playDisabled, 'aroha playback stayed disabled after Sa was entered');
    check(!practiceReady.pakadDisabled, 'pakad playback stayed disabled for Yaman');
    check(!practiceReady.droneDisabled, 'drone stayed disabled after Sa was entered');

    // The continuous drone uses the chosen pure Ma (4:3), then stops independently.
    await page.select('#drone-companion', 'ma');
    await page.click('#start-drone');
    try {
      await page.waitForFunction(
        () => document.querySelector('#drone-status').classList.contains('is-playing'),
        { timeout: 5_000 },
      );
      const droneMessage = await page.$eval('#drone-status', (node) => node.textContent);
      check(droneMessage.includes('Ма (4:3)'), `the selected Ma drone was not reflected in status: ${droneMessage}`);
    } catch {
      check(false, 'the continuous drone did not reach the playing state');
    }
    await page.click('#stop-drone');
    await page.waitForFunction(
      () => document.querySelector('#drone-status').textContent.includes('Дрон зупинено'),
      { timeout: 3_000 },
    );

    // Sequence playback also starts, highlights a current swara and responds to Stop.
    await page.click('#play-aroha');
    await page.waitForFunction(
      () => document.querySelector('#sequence-steps .sequence-step.is-active') !== null,
      { timeout: 3_000 },
    );
    await page.click('#stop-sequence');
    check((await page.$eval('#playback-status', (node) => node.textContent)).includes('зупинено'), 'sequence Stop did not update its status');

    await page.setViewport({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!mobileOverflow, 'raga practice page overflows horizontally at 390px');
    await page.screenshot({ path: join(OUT, 'raga-practice-mobile.png'), fullPage: true });
    check(errors.length === 0, `raga practice reported page errors: ${errors.join(' | ')}`);
  } finally {
    await new Promise((resolve) => staticServer.close(resolve));
  }
} finally {
  await browser.close();
}

writeFileSync(join(OUT, 'result.json'), JSON.stringify({ failures }, null, 2) + '\n', 'utf8');

if (failures.length) {
  console.error('\nUI smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nUI smoke passed: the tuner loads, raga practice opens, Sa moves pitches, the drone and swara player start/stop, and mobile layout fits.');
