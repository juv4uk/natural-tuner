#!/usr/bin/env node
/**
 * Browser acceptance for the circular-waveform lab.
 *
 * Checks all 3 renderers × 11 PCM scenarios at 320, 390 and 1280 CSS pixels.
 * The pixel assertion looks for the actual waveform stroke (#7dd3c7), not the
 * dashed reference circle. Pause is separately checked after its 2.6 s dropout.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const PAGE = '/docs/prototypes/circular-waveform-lab.html';
const OUT = resolve('.lab-smoke');
const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
];
const EXPECTED_MODES = ['polar', 'locked', 'portrait'];
const EXPECTED_SCENARIOS = [
  'steady', 'plus5', 'drift', 'vibratoSlow', 'vibratoFast',
  'glide', 'octave', 'pluck', 'pause', 'harmonics', 'noise',
];
const failures = [];
const results = [];
const microphoneResults = [];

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
  throw new Error('Chromium не знайдено. Вкажіть CHROMIUM_PATH.');
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

function createSineWaveWav(frequencyHz = 440, sampleRateHz = 48_000, durationSeconds = 2) {
  const sampleCount = Math.round(sampleRateHz * durationSeconds);
  const dataBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(sampleRateHz, 24);
  wav.writeUInt32LE(sampleRateHz * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  for (let index = 0; index < sampleCount; index += 1) {
    const value = Math.round(Math.sin(2 * Math.PI * frequencyHz * index / sampleRateHz) * 0.32 * 32767);
    wav.writeInt16LE(value, 44 + index * 2);
  }
  return wav;
}

async function inspectFrame(page) {
  return page.evaluate(() => {
    const status = document.querySelector('#status')?.textContent?.trim() ?? '';
    const canvas = document.querySelector('#scope');
    if (!(canvas instanceof HTMLCanvasElement)) {
      return { status, waveformPixels: 0, canvasPresent: false };
    }

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return { status, waveformPixels: 0, canvasPresent: true };

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    let waveformPixels = 0;
    // Sample a 2px grid. The waveform is 2.8 CSS px wide; the reference ring
    // is muted grey and cannot satisfy this green/cyan colour predicate.
    for (let y = 0; y < pixels.height; y += 2) {
      for (let x = 0; x < pixels.width; x += 2) {
        const index = (y * pixels.width + x) * 4;
        const red = pixels.data[index];
        const green = pixels.data[index + 1];
        const blue = pixels.data[index + 2];
        if (green > 145 && blue > 135 && green > red + 30 && blue > red + 20) {
          waveformPixels += 1;
        }
      }
    }

    return {
      status,
      waveformPixels,
      canvasPresent: true,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
}

const vite = await createViteServer({
  configFile: resolve('vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, strictPort: false },
});
let browser;

try {
  mkdirSync(OUT, { recursive: true });
  const fakeMicPath = join(OUT, 'fake-mic-440.wav');
  writeFileSync(fakeMicPath, createSineWaveWav());
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === 'string') {
    throw new Error('Не вдалося визначити порт лабораторії Vite.');
  }
  const origin = 'http://127.0.0.1:' + address.port;

  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + fakeMicPath,
    ],
  });

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(message.text());
    });

    await page.goto(origin + PAGE, { waitUntil: 'networkidle0', timeout: 60000 });

    const controls = await page.evaluate(() => ({
      modes: [...document.querySelectorAll('#mode option')].map((node) => node.value),
      scenarios: [...document.querySelectorAll('#scenario option')].map((node) => node.value),
    }));
    check(
      JSON.stringify(controls.modes) === JSON.stringify(EXPECTED_MODES),
      viewport.width + 'px: unexpected mode list: ' + JSON.stringify(controls.modes),
    );
    check(
      JSON.stringify(controls.scenarios) === JSON.stringify(EXPECTED_SCENARIOS),
      viewport.width + 'px: unexpected scenario list: ' + JSON.stringify(controls.scenarios),
    );

    const layout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    check(
      layout.scrollWidth <= layout.clientWidth,
      viewport.width + 'px: horizontal overflow ' + layout.scrollWidth + ' > ' + layout.clientWidth,
    );

    for (const mode of EXPECTED_MODES) {
      await page.select('#mode', mode);
      for (const scenario of EXPECTED_SCENARIOS.filter((value) => value !== 'pause')) {
        await page.select('#scenario', scenario);
        await sleep(100);
        const frame = await inspectFrame(page);
        check(frame.canvasPresent, viewport.width + 'px / ' + mode + ' / ' + scenario + ': canvas missing');

        const unlocked = /^Unlocked:/i.test(frame.status);
        const noSignal = frame.status.includes('Немає сигналу');
        if (noSignal) {
          failures.push(viewport.width + 'px / ' + mode + ' / ' + scenario + ': unexpected no-signal status');
        } else if (unlocked) {
          check(
            mode === 'locked',
            viewport.width + 'px / ' + mode + ' / ' + scenario + ': unexpected unlocked status: ' + frame.status,
          );
          check(
            frame.waveformPixels === 0,
            viewport.width + 'px / ' + mode + ' / ' + scenario + ': unlocked mode drew a waveform',
          );
        } else {
          check(
            frame.waveformPixels >= 8,
            viewport.width + 'px / ' + mode + ' / ' + scenario + ': waveform stroke not found; status=' + frame.status,
          );
        }
        results.push({
          viewport: viewport.width,
          mode,
          scenario,
          status: frame.status,
          waveformPixels: frame.waveformPixels,
        });
      }

      // Capture a stable reference frame for visual inspection at each width.
      await page.select('#scenario', 'steady');
      await sleep(100);
      const stable = await inspectFrame(page);
      check(
        stable.waveformPixels >= 8,
        viewport.width + 'px / ' + mode + ': stable reference waveform was not drawn',
      );
      // Let the browser paint the stable frame, then export the canvas bitmap
      // directly. This avoids Chromium's intermittent blank-canvas fullPage clip.
      await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }));
      const canvasDataUrl = await page.$eval('#scope', (canvas) => canvas.toDataURL('image/png'));
      const canvasMatch = /^data:image\/png;base64,(.+)$/.exec(canvasDataUrl);
      check(Boolean(canvasMatch), viewport.width + 'px / ' + mode + ': canvas PNG export failed');
      if (canvasMatch) {
        writeFileSync(
          join(OUT, viewport.width + '-' + mode + '-canvas.png'),
          Buffer.from(canvasMatch[1], 'base64'),
        );
      }
      await page.screenshot({
        path: join(OUT, viewport.width + '-' + mode + '.png'),
        fullPage: true,
      });
    }

    // A pause is real only after the synthetic generator reaches 2.6 seconds.
    // Reset before each renderer so every mode must prove its own no-signal gate.
    if (viewport.width === 320) {
      for (const mode of EXPECTED_MODES) {
        await page.select('#mode', mode);
        await page.select('#scenario', 'pause');
        await page.click('#reset');
        try {
          await page.waitForFunction(
            () => document.querySelector('#status')?.textContent?.includes('Немає сигналу'),
            { timeout: 5000 },
          );
        } catch {
          failures.push(mode + ': pause did not reach the explicit no-signal state');
        }
        const silent = await inspectFrame(page);
        check(
          silent.waveformPixels === 0,
          mode + ': pause retained waveform pixels after signal dropout',
        );
        results.push({
          viewport: viewport.width,
          mode,
          scenario: 'pause-after-2.6s',
          status: silent.status,
          waveformPixels: silent.waveformPixels,
        });
      }
    }

    if (pageErrors.length) {
      failures.push(viewport.width + 'px: browser errors: ' + pageErrors.join(' | '));
    }
    await page.close();
  }

  // Exercise the real getUserMedia → AudioContext → AnalyserNode PCM path with
  // a deterministic 440 Hz WAV. This is browser fake-capture acceptance, not
  // a physical microphone or instrument test.
  for (const viewport of [
    { width: 320, height: 720 },
    { width: 1280, height: 900 },
  ]) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(message.text());
    });
    await page.goto(origin + PAGE, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.click('#mic');
    try {
      await page.waitForFunction(() => {
        const source = document.querySelector('#source')?.textContent?.trim();
        const acRms = Number.parseFloat(document.querySelector('#ac-rms')?.textContent ?? '0');
        return source === 'Мікрофон' && Number.isFinite(acRms) && acRms > 0.1;
      }, { timeout: 8000 });
    } catch {
      const state = await page.evaluate(() => ({
        source: document.querySelector('#source')?.textContent,
        rawRms: document.querySelector('#rms')?.textContent,
        acRms: document.querySelector('#ac-rms')?.textContent,
        status: document.querySelector('#status')?.textContent,
      }));
      failures.push(viewport.width + 'px: fake microphone did not deliver PCM: ' + JSON.stringify(state));
    }

    for (const mode of EXPECTED_MODES) {
      await page.select('#mode', mode);
      await sleep(150);
      const frame = await inspectFrame(page);
      const source = await page.$eval('#source', (node) => node.textContent?.trim() ?? '');
      const rawRms = Number.parseFloat(await page.$eval('#rms', (node) => node.textContent ?? '0'));
      const acRms = Number.parseFloat(await page.$eval('#ac-rms', (node) => node.textContent ?? '0'));
      check(source === 'Мікрофон',
        viewport.width + 'px / ' + mode + ': source did not remain on microphone');
      check(rawRms > 0.1 && acRms > 0.1,
        viewport.width + 'px / ' + mode + ': microphone RMS below the expected fake WAV level');
      check(frame.waveformPixels >= 8,
        viewport.width + 'px / ' + mode + ': live PCM waveform not rendered; status=' + frame.status);
      if (mode === 'locked') {
        check(frame.status.includes('Один захоплений цикл'),
          viewport.width + 'px: live phase-lock did not capture the 440 Hz waveform');
      }
      microphoneResults.push({
        viewport: viewport.width,
        mode,
        source,
        rawRms,
        acRms,
        status: frame.status,
        waveformPixels: frame.waveformPixels,
      });

      // Wait for two paints after inspecting the PCM buffer. A full-page screenshot
      // can otherwise land between clearRect() and the next live draw, leaving a
      // blank-looking canvas even though inspectFrame observed waveform pixels.
      await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }));
      const canvasDataUrl = await page.$eval('#scope', (canvas) => canvas.toDataURL('image/png'));
      const canvasPrefix = 'data:image/png;base64,';
      const canvasBase64 = canvasDataUrl.startsWith(canvasPrefix)
        ? canvasDataUrl.slice(canvasPrefix.length)
        : '';
      check(Boolean(canvasBase64), viewport.width + 'px / ' + mode + ': fake-mic canvas PNG export failed');
      if (canvasBase64) {
        writeFileSync(
          join(OUT, viewport.width + '-fake-mic-' + mode + '-canvas.png'),
          Buffer.from(canvasBase64, 'base64'),
        );
      }
      await page.screenshot({
        path: join(OUT, viewport.width + '-fake-mic-' + mode + '.png'),
        fullPage: true,
      });
    }

    await page.click('#mic');
    try {
      await page.waitForFunction(() =>
        document.querySelector('#source')?.textContent?.trim() === 'Синтетичний сигнал'
        && document.querySelector('#mic')?.textContent?.trim() === 'Увімкнути мікрофон',
      { timeout: 5000 });
    } catch {
      failures.push(viewport.width + 'px: microphone Stop did not return to the synthetic source state');
    }
    if (pageErrors.length) {
      failures.push(viewport.width + 'px fake microphone: browser errors: ' + pageErrors.join(' | '));
    }
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  await vite.close();
}

writeFileSync(
  join(OUT, 'result.json'),
  JSON.stringify({ results, microphoneResults, failures }, null, 2) + '\n',
  'utf8',
);

console.log(JSON.stringify({ testedFrames: results.length, microphoneFrames: microphoneResults.length, failures }, null, 2));
if (failures.length) {
  console.error('\nCircular waveform lab smoke failed:');
  for (const failure of failures) console.error('  - ' + failure);
  process.exit(1);
}
console.log('\nCircular waveform lab smoke passed: 3 modes × 11 scenarios at 3 viewport widths plus fake-microphone capture on desktop and 320px.');
