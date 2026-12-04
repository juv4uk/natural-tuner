#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const PAGE = '/docs/prototypes/spectrogram-lab.html';
const OUT = resolve('.spectrogram-smoke');
const VIEWPORTS = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
];
const failures = [];
const results = [];

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Continue to the next browser path.
    }
  }
  throw new Error('Chromium не знайдено. Вкажіть CHROMIUM_PATH.');
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

function createSineWav(frequencyHz = 440, sampleRateHz = 48_000, seconds = 4) {
  const count = Math.round(sampleRateHz * seconds);
  const dataBytes = count * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRateHz, 24);
  wav.writeUInt32LE(sampleRateHz * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  for (let index = 0; index < count; index += 1) {
    const value = Math.round(Math.sin(2 * Math.PI * frequencyHz * index / sampleRateHz) * 0.3 * 32767);
    wav.writeInt16LE(value, 44 + index * 2);
  }
  return wav;
}

async function inspect(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('#spectrogram');
    const context = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !context) return { present: false, colouredPixels: 0 };
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    let colouredPixels = 0;
    for (let index = 0; index < image.data.length; index += 4 * 8) {
      const r = image.data[index];
      const g = image.data[index + 1];
      const b = image.data[index + 2];
      if (r > 20 || g > 20 || b > 28) colouredPixels += 1;
    }
    return {
      present: true,
      colouredPixels,
      status: document.querySelector('#status')?.textContent ?? '',
      metrics: document.querySelector('#metrics')?.textContent ?? '',
      level: document.querySelector('#level-label')?.textContent ?? '',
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
  const wavPath = join(OUT, 'fake-mic-440.wav');
  writeFileSync(wavPath, createSineWav());
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('Не вдалося визначити порт Vite.');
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
      if (message.type() === 'error') pageErrors.push(message.text());
    });
    await page.goto(origin + PAGE, { waitUntil: 'networkidle0', timeout: 60000 });

    const initialScale = await page.$eval('#level-label', node => node.textContent || '');
    check(initialScale.includes('dBFS'), viewport.width + 'px: absolute dBFS should be the lab default');
    await page.select('#level-scale', 'peak-relative');
    const relativeScale = await page.$eval('#level-label', node => node.textContent || '');
    check(relativeScale.includes('Відносний'), viewport.width + 'px: relative scale label did not update');
    await page.select('#level-scale', 'dBFS');
    const absoluteScale = await page.$eval('#level-label', node => node.textContent || '');
    check(absoluteScale.includes('dBFS'), viewport.width + 'px: dBFS scale label did not restore');

    for (const scenario of ['steady', 'sweep', 'vibrato', 'harmonics', 'quiet', 'silence']) {
      await page.select('#scenario', scenario);
      await page.click('#generate');
      await sleep(80);
      const frame = await inspect(page);
      check(frame.present, viewport.width + 'px / ' + scenario + ': canvas missing');
      check(frame.metrics.includes('кадрів у буфері'), viewport.width + 'px / ' + scenario + ': frame count missing');
      check(frame.scrollWidth <= frame.clientWidth, viewport.width + 'px / ' + scenario + ': horizontal overflow');
      check(frame.colouredPixels > 10, viewport.width + 'px / ' + scenario + ': canvas appears blank');
      if (scenario === 'silence') check(frame.status.includes('Тиша'), viewport.width + 'px: silence not labelled');
      results.push({ viewport: viewport.width, scenario, status: frame.status, metrics: frame.metrics });
    }

    await page.screenshot({ path: join(OUT, 'spectrogram-' + viewport.width + '.png'), fullPage: true });
    if (pageErrors.length > 0) failures.push(viewport.width + 'px: ' + pageErrors.join('; '));

    if (viewport.width === 1280) {
      await page.click('#mic-start');
      try {
        await page.waitForFunction(() => {
          const status = document.querySelector('#status')?.textContent ?? '';
          const metrics = document.querySelector('#metrics')?.textContent ?? '';
          return status.includes('Мікрофон активний') && metrics.includes('кадрів у буфері');
        }, { timeout: 10000 });
      } catch {
        failures.push('fake microphone: PCM columns did not arrive');
      }
      const micFrame = await inspect(page);
      check(micFrame.metrics.includes('кадрів у буфері'), 'fake microphone: metrics missing');
      await page.screenshot({ path: join(OUT, 'spectrogram-fake-mic.png'), fullPage: true });
      results.push({ viewport: 1280, scenario: 'fake-microphone', status: micFrame.status, metrics: micFrame.metrics });
      await page.click('#mic-stop');
    }
    await page.close();
  }

  const report = { results, failures };
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (failures.length > 0) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await vite.close();
}
