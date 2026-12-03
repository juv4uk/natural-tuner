#!/usr/bin/env node
/**
 * Browser acceptance for the isolated family -> mode visualization UX.
 * Uses synthetic preview values only; it does not request microphone access.
 */
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUTPUT = resolve('.visualization-ux-preview');
const PAGE_PATH = '/experiments/visualization-ux/index.html';
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '360', width: 360, height: 780, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '430', width: 430, height: 932, deviceScaleFactor: 2 },
  { name: '768', width: 768, height: 900, deviceScaleFactor: 1 },
  { name: '1280', width: 1280, height: 900, deviceScaleFactor: 1 },
];
const FAMILIES = {
  height: ['pitch-history', 'hold', 'vibrato'],
  wave: ['wave-polar', 'wave-locked', 'phase-portrait'],
  analysis: ['harmonic-ring'],
};
const READOUT = {
  note: 'A4',
  frequency: '440,00 Гц',
  cents: '+0,0¢',
};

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
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/favicon\.ico.*404/i.test(message.text())) {
        pageErrors.push(message.text());
      }
    });
    await page.goto(origin + PAGE_PATH, { waitUntil: 'networkidle0', timeout: 30000 });

    const initial = await page.evaluate(() => {
      const required = [
        '#stage', '#mode-glyph', '#preview-title', '#preview-description',
        '#mode-list', '#mobile-mode-select', '#shared-readout',
        '#readout-note', '#readout-frequency', '#readout-cents',
        '#legend', '#settings-disclosure', '#mode-announcement',
      ];
      const missing = required.filter((selector) => !document.querySelector(selector));
      const visible = (node) => {
        const style = getComputedStyle(node);
        return style.display !== 'none' && style.visibility !== 'hidden'
          && node.getBoundingClientRect().width > 0;
      };
      const list = document.querySelector('#mode-list');
      const selectWrap = document.querySelector('.mode-select-wrap');
      const readout = document.querySelector('#shared-readout');
      return {
        missing,
        width: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
        familyCount: document.querySelectorAll('.family-tab[data-family]').length,
        initialFamily: document.querySelector('.family-tab[aria-pressed="true"]')?.dataset.family,
        initialMode: document.querySelector('#stage')?.dataset.mode,
        modeListVisible: visible(list),
        modeSelectVisible: visible(selectWrap),
        settingsOpen: document.querySelector('#settings-disclosure')?.open,
        readoutVisible: visible(readout),
        readout: {
          note: document.querySelector('#readout-note')?.textContent.trim(),
          frequency: document.querySelector('#readout-frequency')?.textContent.trim(),
          cents: document.querySelector('#readout-cents')?.textContent.trim(),
        },
        readoutDisclaimer: document.querySelector('.readout-disclaimer')?.textContent ?? '',
        readoutRect: readout?.getBoundingClientRect().toJSON(),
        readoutFieldOverflows: Array.from(readout?.querySelectorAll('dd') ?? [], (node) =>
          node.scrollWidth > node.clientWidth + 1),
        familyButtonsMinHeight: Math.min(...Array.from(
          document.querySelectorAll('.family-tab'),
          (node) => node.getBoundingClientRect().height,
        )),
      };
    });

    check(initial.missing.length === 0,
      viewport.name + ': missing required UX elements: ' + initial.missing.join(', '), failures);
    check(initial.width <= initial.viewport,
      viewport.name + ': horizontal page overflow (' + initial.width + ' > ' + initial.viewport + ')', failures);
    check(initial.familyCount === 3,
      viewport.name + ': expected 3 family choices, found ' + initial.familyCount, failures);
    check(initial.initialFamily === 'height' && initial.initialMode === 'pitch-history',
      viewport.name + ': default selection is not Height → Pitch history', failures);
    check(initial.readoutVisible
      && initial.readout.note === READOUT.note
      && initial.readout.frequency === READOUT.frequency
      && initial.readout.cents === READOUT.cents,
    viewport.name + ': shared note/F0/cents readout is missing or changed', failures);
    check(/статичн|демо|не live|не є live|не вимір/i.test(initial.readoutDisclaimer),
      viewport.name + ': illustrative readout is not clearly labelled', failures);
    check(initial.readoutFieldOverflows.every((overflow) => !overflow),
      viewport.name + ': one or more persistent readout values are clipped', failures);
    check(initial.familyButtonsMinHeight >= 44,
      viewport.name + ': family buttons are below the 44px touch target', failures);

    const isCompact = viewport.width <= 560;
    check(initial.modeListVisible === !isCompact,
      viewport.name + ': desktop mode list visibility does not match breakpoint', failures);
    check(initial.modeSelectVisible === isCompact,
      viewport.name + ': native mode select visibility does not match breakpoint', failures);
    check(initial.settingsOpen === !isCompact,
      viewport.name + ': contextual settings disclosure has an unexpected default state', failures);

    await page.screenshot({ path: join(OUTPUT, viewport.name + '.png'), fullPage: true });

    for (const [family, expectedModes] of Object.entries(FAMILIES)) {
      await page.click('[data-family="' + family + '"]');
      const controls = await page.evaluate(() => ({
        modeButtons: Array.from(document.querySelectorAll('#mode-list [data-mode]'), (node) => node.dataset.mode),
        modeOptions: Array.from(document.querySelectorAll('#mobile-mode-select option'), (node) => node.value),
        selectedFamily: document.querySelector('.family-tab[aria-pressed="true"]')?.dataset.family,
      }));
      check(controls.selectedFamily === family,
        viewport.name + ': family ' + family + ' did not become active', failures);
      check(JSON.stringify(controls.modeButtons) === JSON.stringify(expectedModes),
        viewport.name + ': ' + family + ' desktop mode buttons are ' + controls.modeButtons.join(', '), failures);
      check(JSON.stringify(controls.modeOptions) === JSON.stringify(expectedModes),
        viewport.name + ': ' + family + ' mobile options are ' + controls.modeOptions.join(', '), failures);

      for (const mode of expectedModes) {
        if (isCompact) {
          await page.select('#mobile-mode-select', mode);
        } else {
          await page.click('#mode-list [data-mode="' + mode + '"]');
        }
        const state = await page.evaluate(() => ({
          family: document.querySelector('.family-tab[aria-pressed="true"]')?.dataset.family,
          mode: document.querySelector('#stage')?.dataset.mode,
          title: document.querySelector('#preview-title')?.textContent.trim(),
          selectedMode: document.querySelector('#mobile-mode-select')?.value,
          pressedMode: document.querySelector('#mode-list [aria-pressed="true"]')?.dataset.mode,
          readout: [
            document.querySelector('#readout-note')?.textContent.trim(),
            document.querySelector('#readout-frequency')?.textContent.trim(),
            document.querySelector('#readout-cents')?.textContent.trim(),
          ],
          readoutVisible: document.querySelector('#shared-readout')?.getBoundingClientRect().height > 0,
          announcement: document.querySelector('#mode-announcement')?.textContent.trim(),
          legendItems: document.querySelectorAll('#legend-list .legend-item').length,
        }));
        check(state.family === family && state.mode === mode,
          viewport.name + ': selecting ' + family + '/' + mode + ' did not update the renderer', failures);
        check(state.readoutVisible && state.readout.join('|') === Object.values(READOUT).join('|'),
          viewport.name + ': the shared readout disappeared/changed in ' + family + '/' + mode, failures);
        check(state.announcement.length > 0,
          viewport.name + ': mode changes are not announced to assistive technology', failures);
        check(state.legendItems >= 1,
          viewport.name + ': mode-specific legend is empty for ' + mode, failures);
        if (isCompact) {
          check(state.selectedMode === mode,
            viewport.name + ': native select is not synchronized for ' + mode, failures);
        } else {
          check(state.pressedMode === mode,
            viewport.name + ': desktop mode button is not synchronized for ' + mode, failures);
        }
      }
    }

    if (!isCompact) {
      // Both navigation levels expose the promised arrow/Home/End behaviour.
      await page.focus('[data-family="height"]');
      await page.keyboard.press('ArrowRight');
      let familyAfterKey = await page.$eval('.family-tab[aria-pressed="true"]', (node) => node.dataset.family);
      check(familyAfterKey === 'wave',
        viewport.name + ': ArrowRight did not advance the family selector', failures);

      await page.focus('#mode-list [data-mode="wave-polar"]');
      await page.keyboard.press('End');
      let modeAfterEnd = await page.$eval('#stage', (node) => node.dataset.mode);
      check(modeAfterEnd === 'phase-portrait',
        viewport.name + ': End did not select the last mode', failures);
      await page.keyboard.press('Home');
      const modeAfterHome = await page.$eval('#stage', (node) => node.dataset.mode);
      check(modeAfterHome === 'wave-polar',
        viewport.name + ': Home did not select the first mode', failures);
    } else {
      // Native select is the only visible second-level control on compact screens.
      const wrapVisible = await page.$eval('.mode-select-wrap', (node) => getComputedStyle(node).display !== 'none');
      const listVisible = await page.$eval('#mode-list', (node) => getComputedStyle(node).display !== 'none');
      check(wrapVisible && !listVisible,
        viewport.name + ': mobile select and desktop mode strip are not mutually exclusive', failures);
    }

    // Open the contextual panel deliberately before interacting with its controls.
    await page.$eval('#settings-disclosure', (node) => { node.open = true; });

    // The shared legend toggle and reduced-motion preference remain functional.
    await page.click('#show-legend');
    let legendHidden = await page.$eval('#legend', (node) => node.hidden);
    check(legendHidden, viewport.name + ': legend toggle did not hide the legend', failures);
    await page.click('#show-legend');
    legendHidden = await page.$eval('#legend', (node) => node.hidden);
    check(!legendHidden, viewport.name + ': legend toggle did not restore the legend', failures);

    await page.click('#animate-preview');
    const motionState = await page.evaluate(() => ({
      checked: document.querySelector('#animate-preview').checked,
      classPresent: document.body.classList.contains('motion-on'),
    }));
    check(!motionState.checked && !motionState.classPresent,
      viewport.name + ': reduced-motion preference did not block preview animation', failures);

    const finalMetrics = await page.evaluate(() => ({
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      readoutVisible: document.querySelector('#shared-readout')?.getBoundingClientRect().height > 0,
      readoutText: document.querySelector('#shared-readout')?.textContent.trim(),
      settingsOpen: document.querySelector('#settings-disclosure')?.open,
    }));
    check(!finalMetrics.horizontalOverflow,
      viewport.name + ': horizontal overflow appeared after interaction', failures);
    check(finalMetrics.readoutVisible,
      viewport.name + ': shared readout is not visible after all mode changes', failures);

    await page.screenshot({ path: join(OUTPUT, viewport.name + '-after-modes.png'), fullPage: true });
    results.push({ viewport: viewport.name, initial, finalMetrics, pageErrors });
    if (pageErrors.length) failures.push(viewport.name + ': browser errors: ' + pageErrors.join(' | '));
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  await vite.close();
}

console.log(JSON.stringify(results, null, 2));
if (failures.length) {
  console.error('\nVisualization UX browser acceptance failed:');
  for (const failure of failures) console.error('  - ' + failure);
  process.exit(1);
}
console.log('\nVisualization UX browser acceptance passed for six viewport widths and all seven modes.');
