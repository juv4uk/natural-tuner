#!/usr/bin/env node
/**
 * Browser smoke for the circular-waveform lab.
 *
 * It exercises every mode × every signal at mobile and desktop viewport widths.
 * The assertion checks the actual waveform stroke colour (#7dd3c7), not merely
 * non-transparent canvas pixels: the dashed reference circle is not a waveform.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const PAGE = '/docs/prototypes/circular-waveform-lab.html';
const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
];
const failures = [];

async function findFreePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Не вдалося визначити вільний порт.');
  const port = address.port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function findChromium() {
  for (const candidate of [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
  ].filter(Boolean)) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error('Не знайдено Chromium. Вкажіть CHROMIUM_PATH.');
}

const port = await findFreePort();
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: process.platform !== 'win32',
});
let browser;

try {
  let ready = false;
  for (let attempt = 0; attempt < 50 && !ready; attempt += 1) {
    await sleep(200);
    try {
      const response = await fetch(`http://127.0.0.1:${port}${PAGE}`);
      ready = response.ok;
    } catch {
      // Vite is not ready yet.
    }
  }
  if (!ready) throw new Error('Vite не піднявся за 10 секунд.');

  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });

  // Controls do not exist until the lab document has loaded.
  await page.setViewport(VIEWPORTS[0]);
  await page.goto(`http://127.0.0.1:${port}${PAGE}`, {
    waitUntil: 'networkidle0',
    timeout: 60_000,
  });

  const modes = await page.$$eval('#mode option', (options) =>
    options.map((option) => option.value));
  const signals = await page.$$eval('#scenario option', (options) =>
    options.map((option) => option.value));

  if (modes.length !== 3) failures.push(`очікували 3 режими, знайшли ${modes.length}`);
  if (signals.length < 10) failures.push(`очікували ≥10 сигналів, знайшли ${signals.length}`);

  for (const viewport of VIEWPORTS) {
    await page.setViewport(viewport);
    await page.goto(`http://127.0.0.1:${port}${PAGE}`, {
      waitUntil: 'networkidle0',
      timeout: 60_000,
    });

    const layout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (layout.scrollWidth > layout.clientWidth) {
      const offenders = await page.evaluate(() => [...document.querySelectorAll('body *')]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            id: element.id,
            className: typeof element.className === 'string' ? element.className : '',
            text: (element.textContent ?? '').trim().slice(0, 60),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          };
        })
        .filter((element) => element.right > window.innerWidth + 1 || element.left < -1)
        .sort((a, b) => b.right - a.right)
        .slice(0, 8));
      failures.push(`горизонтальний overflow при ${viewport.width}px: ${layout.scrollWidth}px > ${layout.clientWidth}px; елементи: ${JSON.stringify(offenders)}`);
    }

    for (const mode of modes) {
      await page.select('#mode', mode);
      for (const signal of signals) {
        await page.select('#scenario', signal);
        if (signal === 'pause' && viewport.width === 320) {
          // The scenario change resets sessionStart. Wait into its silent segment
          // so this matrix proves that no-signal is rendered, not just the voiced part.
          await page.click('#reset');
          await page.waitForFunction(
            () => document.querySelector('#status')?.textContent?.includes('Немає сигналу'),
            { timeout: 5_000 },
          );
        } else {
          await page.evaluate(() => new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))));
          await sleep(100);
        }

        const result = await page.evaluate(() => {
          const canvas = document.querySelector('#scope');
          const status = document.querySelector('#status')?.textContent ?? '';
          if (!canvas) return { waveformPixels: 0, status, missingCanvas: true };

          const context = canvas.getContext('2d', { willReadFrequently: true });
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let waveformPixels = 0;

          // The actual waveform stroke is #7dd3c7. The reference ring is #48606d
          // and deliberately does not pass this predicate.
          for (let index = 0; index < pixels.length; index += 4) {
            const red = pixels[index];
            const green = pixels[index + 1];
            const blue = pixels[index + 2];
            const alpha = pixels[index + 3];
            if (alpha > 100 && green > 170 && blue > 150 && green > red * 1.15) {
              waveformPixels += 1;
            }
          }
          return { waveformPixels, status, missingCanvas: false };
        });

        if (result.missingCanvas) {
          failures.push(`${viewport.width}px / ${mode} / ${signal}: canvas відсутній`);
          continue;
        }

        const silenceCase = signal === 'pause' && viewport.width === 320;
        if (silenceCase) {
          if (!/Немає сигналу/.test(result.status)) {
            failures.push(`${viewport.width}px / ${mode} / pause: не отримано стан «Немає сигналу» (status: ${result.status})`);
          }
          if (result.waveformPixels !== 0) {
            failures.push(`${viewport.width}px / ${mode} / pause: у тиші намальовано хвилю (${result.waveformPixels}px)`);
          }
          continue;
        }

        const explicitlyUnlocked =
          /^Unlocked\b/i.test(result.status) ||
          /Немає сигналу|Немає періодичної форми/.test(result.status);
        if (explicitlyUnlocked) {
          if (result.waveformPixels !== 0) {
            failures.push(`${viewport.width}px / ${mode} / ${signal}: статус unlocked, але хвиля намальована (${result.waveformPixels}px)`);
          }
        } else if (result.waveformPixels < 4) {
          failures.push(`${viewport.width}px / ${mode} / ${signal}: немає пікселів хвильової кривої (status: ${result.status})`);
        }
      }
    }
  }

  if (pageErrors.length) {
    failures.push(`помилки браузера: ${pageErrors.slice(0, 5).join(' | ')}`);
  }
} finally {
  await browser?.close();
  try {
    if (vite.pid && process.platform !== 'win32') process.kill(-vite.pid, 'SIGTERM');
    else vite.kill('SIGTERM');
  } catch {
    // The server already exited.
  }
}

if (failures.length) {
  console.error('Lab smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`Lab smoke passed: ${VIEWPORTS.length} viewports × 3 modes × all signals; waveform pixels verified.`);
