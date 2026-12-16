#!/usr/bin/env node
/**
 * Chromium smoke for the isolated hold-ring YIN microphone spike.
 *
 * The input is a deterministic synthetic WAV routed through Chromium's
 * fake-capture device. This verifies browser capture/analysis wiring only;
 * it is not a real instrument, physical microphone, or Android acceptance.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUTPUT = resolve('.hold-ring-mic-smoke');
const PAGE_PATH = '/experiments/hold-ring-live/';
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile-320', width: 320, height: 720, deviceScaleFactor: 2 },
];
const failures = [];
const results = [];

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
      // Try the next candidate.
    }
  }
  throw new Error('Chromium is unavailable. Set CHROMIUM_PATH to its executable.');
}

function makeSineWave(filePath, frequencyHz = 440, durationSeconds = 8, sampleRate = 44_100) {
  const sampleCount = Math.floor(sampleRate * durationSeconds);
  const dataBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);

  const amplitude = 0.24 * 32_767;
  for (let i = 0; i < sampleCount; i += 1) {
    const fadeIn = Math.min(1, i / (sampleRate * 0.04));
    const fadeOut = Math.min(1, (sampleCount - i) / (sampleRate * 0.04));
    const envelope = Math.min(fadeIn, fadeOut);
    const sample = Math.round(Math.sin((2 * Math.PI * frequencyHz * i) / sampleRate) * amplitude * envelope);
    wav.writeInt16LE(sample, 44 + i * 2);
  }
  writeFileSync(filePath, wav);
}

async function waitForFrequency(page, viewportName, timeout = 12_000) {
  try {
    await page.waitForFunction(
      () => {
        const value = document.querySelector('#frequency-value')?.textContent?.trim() ?? '';
        const confidence = document.querySelector('#confidence')?.textContent?.trim() ?? '';
        return value !== '— Hz' && Number.isFinite(Number.parseFloat(value)) && confidence !== '—';
      },
      { timeout },
    );
    return true;
  } catch {
    const state = await page.evaluate(() => ({
      frequency: document.querySelector('#frequency-value')?.textContent.trim(),
      confidence: document.querySelector('#confidence')?.textContent.trim(),
      error: document.querySelector('#error')?.textContent.trim(),
      verdict: document.querySelector('#verdict')?.textContent.trim(),
      liveStatus: document.querySelector('#live-status')?.textContent.trim(),
    }));
    failures.push(viewportName + ': mic input did not produce a valid YIN estimate: ' + JSON.stringify(state));
    return false;
  }
}

mkdirSync(OUTPUT, { recursive: true });
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'natural-tuner-mic-'));
const wavPath = join(temporaryDirectory, 'steady-a4.wav');
makeSineWave(wavPath);

let vite;
let browser;
try {
  vite = await createServer({
    configFile: resolve('vite.config.ts'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  });
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('Could not determine Vite port.');
  const origin = 'http://127.0.0.1:' + address.port;

  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + wavPath,
    ],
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

    const initial = await page.evaluate(() => ({
      title: document.title,
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      startDisabled: document.querySelector('#start')?.disabled,
      stopDisabled: document.querySelector('#stop')?.disabled,
      initialVerdict: document.querySelector('#verdict')?.textContent.trim(),
    }));
    check(initial.width <= initial.viewport,
      viewport.name + ': initial horizontal overflow (' + initial.width + ' > ' + initial.viewport + ')', );
    check(!initial.startDisabled && initial.stopDisabled,
      viewport.name + ': microphone controls have unexpected initial states', );

    await page.click('#start');
    const gotFrequency = await waitForFrequency(page, viewport.name);
    if (gotFrequency) {
      await new Promise((resolve) => setTimeout(resolve, 3_400));
      const stable = await page.evaluate(() => ({
        frequency: document.querySelector('#frequency-value')?.textContent.trim() ?? '',
        confidence: document.querySelector('#confidence')?.textContent.trim() ?? '',
        note: document.querySelector('#note-value')?.textContent.trim() ?? '',
        cents: document.querySelector('#cents-value')?.textContent.trim() ?? '',
        verdict: document.querySelector('#verdict')?.textContent.trim() ?? '',
        fraction: document.querySelector('#fraction')?.textContent.trim() ?? '',
        startDisabled: document.querySelector('#start')?.disabled,
        stopDisabled: document.querySelector('#stop')?.disabled,
      }));
      const frequencyHz = Number.parseFloat(stable.frequency);
      check(Number.isFinite(frequencyHz) && frequencyHz >= 430 && frequencyHz <= 450,
        viewport.name + ': synthetic A4 estimate out of expected range: ' + stable.frequency, );
      check(stable.confidence !== '—' && Number.parseFloat(stable.confidence) >= 55,
        viewport.name + ': YIN confidence below threshold: ' + stable.confidence, );
      check(stable.note.startsWith('A4'),
        viewport.name + ': A4 readout missing: ' + stable.note, );
      check(stable.startDisabled && !stable.stopDisabled,
        viewport.name + ': microphone controls did not switch to active state', );
      check(stable.verdict === 'Тримає ноту' || stable.verdict === 'Коливається',
        viewport.name + ': expected a live hold verdict after stable capture, got ' + stable.verdict, );

      await page.screenshot({ path: join(OUTPUT, viewport.name + '-live-a4.png'), fullPage: true });

      await page.$eval('#target-frequency', (node) => {
        node.value = '445';
        node.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const reset = await page.evaluate(() => ({
        frequency: document.querySelector('#frequency-value')?.textContent.trim(),
        cents: document.querySelector('#cents-value')?.textContent.trim(),
      }));
      check(reset.frequency === '— Hz' && reset.cents === '— ¢',
        viewport.name + ': changing target did not clear the previous readout', );

      const afterTarget = await waitForFrequency(page, viewport.name);
      if (afterTarget) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const shifted = await page.$eval('#cents-value', (node) => node.textContent.trim());
        const cents = Number.parseFloat(shifted);
        check(Number.isFinite(cents) && cents < -10 && cents > -35,
          viewport.name + ': target change did not produce the expected negative cents offset: ' + shifted, );
      }

      await page.click('#stop');
      const stopped = await page.evaluate(() => ({
        frequency: document.querySelector('#frequency-value')?.textContent.trim(),
        cents: document.querySelector('#cents-value')?.textContent.trim(),
        confidence: document.querySelector('#confidence')?.textContent.trim(),
        verdict: document.querySelector('#verdict')?.textContent.trim(),
        liveStatus: document.querySelector('#live-status')?.textContent.trim(),
        startDisabled: document.querySelector('#start')?.disabled,
        stopDisabled: document.querySelector('#stop')?.disabled,
      }));
      check(stopped.frequency === '— Hz' && stopped.cents === '— ¢' && stopped.confidence === '—',
        viewport.name + ': stop did not clear live readouts', );
      check(stopped.verdict === 'Немає сигналу',
        viewport.name + ': stop did not transition to silent, got ' + stopped.verdict, );
      check(!stopped.startDisabled && stopped.stopDisabled,
        viewport.name + ': stop did not restore microphone controls', );
      check(stopped.liveStatus === 'Мікрофон вимкнено.',
        viewport.name + ': stop announcement is missing', );

      await page.screenshot({ path: join(OUTPUT, viewport.name + '-stopped.png'), fullPage: true });
      results.push({ viewport: viewport.name, stable, shiftedCents: afterTarget ? 'checked' : 'not observed', stopped, pageErrors });
    } else {
      results.push({ viewport: viewport.name, initial, pageErrors });
    }

    if (pageErrors.length) failures.push(viewport.name + ': browser errors: ' + pageErrors.join(' | '));
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  if (vite) await vite.close();
  rmSync(temporaryDirectory, { recursive: true, force: true });
}

console.log(JSON.stringify(results, null, 2));
if (failures.length) {
  console.error('\nHold-ring fake-microphone browser smoke failed:');
  for (const failure of failures) console.error('  - ' + failure);
  process.exit(1);
}
console.log('\nHold-ring fake-microphone browser smoke passed for desktop and 320px.');
