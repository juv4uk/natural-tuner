#!/usr/bin/env node
/**
 * Chromium acceptance for the family -> mode UX shell.
 * Checks responsive selectors, keyboard navigation, reduced motion,
 * persistent note/F0/cents readout, and horizontal overflow.
 */
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const PAGE = '/experiments/visualization-ux/index.html';
const OUT = resolve('.visualization-ux-preview');
const VIEWPORTS = [
  { name: '320', width: 320, height: 720 },
  { name: '390', width: 390, height: 844 },
  { name: '560', width: 560, height: 840 },
  { name: '820', width: 820, height: 900 },
  { name: '1280', width: 1280, height: 900 },
];
const EXPECTED = {
  height: ['pitch-history', 'hold', 'vibrato'],
  wave: ['wave-polar', 'wave-locked', 'phase-portrait'],
  analysis: ['harmonic-ring'],
};
const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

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

function assertNoPageErrors(errors, viewportName) {
  if (errors.length) failures.push(viewportName + ': browser errors: ' + errors.join(' | '));
}

mkdirSync(OUT, { recursive: true });
const vite = await createViteServer({
  configFile: resolve('vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, strictPort: false },
});
let browser;
const reports = [];

try {
  await vite.listen();
  const address = vite.httpServer && vite.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Could not determine the Vite server port.');
  const origin = 'http://127.0.0.1:' + address.port;
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport({ width: viewport.width, height: viewport.height, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(message.text());
    });
    await page.goto(origin + PAGE, { waitUntil: 'networkidle0', timeout: 30000 });

    const initial = await page.evaluate(() => {
      const modeList = document.getElementById('mode-list');
      const selectWrap = document.querySelector('.mode-select-wrap');
      const readout = document.getElementById('tuning-readout');
      const readoutRect = readout && readout.getBoundingClientRect();
      const stage = document.getElementById('stage');
      const legend = document.getElementById('legend');
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        mobileSelectDisplay: getComputedStyle(selectWrap).display,
        modeListDisplay: getComputedStyle(modeList).display,
        readoutVisible: !!readoutRect && readoutRect.width > 0 && readoutRect.height > 0,
        readoutText: readout ? readout.innerText : '',
        legendVisible: !!legend && !legend.hidden,
        stageMode: stage && stage.dataset.mode,
        modeAnnouncement: document.getElementById('mode-announcement')?.getAttribute('aria-live'),
        familyCount: document.querySelectorAll('[data-family]').length,
      };
    });

    check(!initial.overflow,
      viewport.name + 'px: horizontal overflow (' + initial.scrollWidth + ' > ' + initial.clientWidth + ')');
    check(initial.readoutVisible, viewport.name + 'px: persistent pitch readout is not visible');
    check(/A4/.test(initial.readoutText) && /440\.00 Hz/.test(initial.readoutText) && /\+0\.0/.test(initial.readoutText),
      viewport.name + 'px: note/F0/cents values are missing from the persistent readout');
    check(/не live-вимірювання/.test(initial.readoutText),
      viewport.name + 'px: static readout is not labelled as illustrative');
    check(initial.legendVisible, viewport.name + 'px: active-mode legend is not visible by default');
    check(initial.modeAnnouncement === 'polite', viewport.name + 'px: polite mode announcement region is missing');
    check(initial.familyCount === 3, viewport.name + 'px: expected three family selectors');

    const isMobile = viewport.width <= 560;
    check((initial.mobileSelectDisplay !== 'none') === isMobile,
      viewport.name + 'px: native mode select visibility does not match breakpoint');
    check((initial.modeListDisplay === 'none') === isMobile,
      viewport.name + 'px: mode-button list visibility does not match breakpoint');

    // Visit all three families and assert that each exposes only its own modes.
    for (const family of Object.keys(EXPECTED)) {
      await page.click('[data-family="' + family + '"]');
      const actual = await page.$$eval('#mode-list [data-mode]', (nodes) =>
        nodes.map((node) => node.dataset.mode));
      check(actual.join('|') === EXPECTED[family].join('|'),
        viewport.name + 'px: family ' + family + ' exposes ' + actual.join(',') + ' instead of its contract');
      const selectedFamilyCount = await page.$$eval('[data-family][aria-pressed="true"]', (nodes) => nodes.length);
      check(selectedFamilyCount === 1, viewport.name + 'px: family selector does not have exactly one active option');
      const selectedMode = await page.$eval('#stage', (node) => node.dataset.mode);
      check(selectedMode === EXPECTED[family][0],
        viewport.name + 'px: switching family did not select its first mode');
    }

    // Native select drives the same active mode state on narrow screens.
    await page.click('[data-family="wave"]');
    if (isMobile) {
      await page.select('#mobile-mode-select', 'phase-portrait');
      const mobileResult = await page.evaluate(() => ({
        select: document.getElementById('mobile-mode-select').value,
        stage: document.getElementById('stage').dataset.mode,
        announcement: document.getElementById('mode-announcement').textContent,
      }));
      check(mobileResult.select === 'phase-portrait' && mobileResult.stage === 'phase-portrait',
        viewport.name + 'px: native select and active renderer state are out of sync');
      check(/Phase portrait/.test(mobileResult.announcement),
        viewport.name + 'px: mobile selection was not announced');
    } else {
      await page.focus('#mode-list [data-mode="wave-polar"]');
      await page.keyboard.press('ArrowRight');
      let active = await page.$eval('#stage', (node) => node.dataset.mode);
      check(active === 'wave-locked', viewport.name + 'px: ArrowRight did not move to the next mode');
      await page.keyboard.press('End');
      active = await page.$eval('#stage', (node) => node.dataset.mode);
      check(active === 'phase-portrait', viewport.name + 'px: End did not move to the last mode');
      await page.keyboard.press('Home');
      active = await page.$eval('#stage', (node) => node.dataset.mode);
      check(active === 'wave-polar', viewport.name + 'px: Home did not move to the first mode');
    }

    // Family selector supports arrow-key movement and leaves one selected button.
    await page.focus('[data-family="height"]');
    await page.keyboard.press('ArrowRight');
    const familyKeyboard = await page.evaluate(() => ({
      active: document.querySelector('[data-family][aria-pressed="true"]')?.dataset.family,
      focused: document.activeElement?.dataset.family,
    }));
    check(familyKeyboard.active === 'wave' && familyKeyboard.focused === 'wave',
      viewport.name + 'px: family ArrowRight navigation failed');

    // Reduced motion must override the optional animation checkbox.
    await page.evaluate(() => { document.getElementById('settings-disclosure').open = true; });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.click('#animate-preview');
    const motion = await page.evaluate(() => ({
      checked: document.getElementById('animate-preview').checked,
      classApplied: document.body.classList.contains('motion-on'),
      announcement: document.getElementById('mode-announcement').textContent,
      animationName: getComputedStyle(document.querySelector('#mode-glyph .main-mark')).animationName,
    }));
    check(!motion.checked && !motion.classApplied,
      viewport.name + 'px: reduced-motion did not block preview animation');
    check(/reduced motion/.test(motion.announcement),
      viewport.name + 'px: reduced-motion explanation was not announced');
    check(motion.animationName === 'none',
      viewport.name + 'px: SVG remains animated while reduced-motion is active');

    // Save a representative screenshot after returning to the default family.
    await page.click('[data-family="height"]');
    await page.screenshot({ path: join(OUT, viewport.name + '.png'), fullPage: true });
    reports.push({
      viewport: viewport.name,
      modeSelector: isMobile ? 'native-select' : 'desktop-buttons',
      readout: initial.readoutVisible,
      overflow: initial.overflow,
      reducedMotion: !motion.checked && !motion.classApplied && motion.animationName === 'none',
      pageErrors: pageErrors.slice(),
    });
    assertNoPageErrors(pageErrors, viewport.name);
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  await vite.close();
}

console.log(JSON.stringify(reports, null, 2));
if (failures.length) {
  console.error('\nVisualization UX preview smoke failed:');
  for (const failure of failures) console.error('  - ' + failure);
  process.exit(1);
}
console.log('\nVisualization UX preview smoke passed for all five viewports.');
