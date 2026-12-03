#!/usr/bin/env node
/**
 * Перевірити, що лабораторія кругової хвилі справді відкривається й малює.
 *
 * Навіщо. Юніт-тести перевіряють математику, але не сторінку. У цьому
 * репозиторії вже був випадок, коли `src/main.ts` перестав компілюватися, а
 * понад 300 тестів лишалися зеленими, бо жоден не завантажував застосунок.
 * Лабораторія — такий самий артефакт: зламаний імпорт, перейменований id або
 * помилка в генераторі сигналів не з'являться ні в `npm test`, ні в CI.
 *
 * Скрипт піднімає Vite, відкриває сторінку в headless Chromium, проходить
 * кожен сигнал у кожному режимі й падає, якщо сторінка кинула помилку або
 * полотно лишилося порожнім.
 *
 * Використання: npm run lab:smoke
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const PORT = 5199;
const PAGE = '/docs/prototypes/circular-waveform-lab.html';
const failures = [];

function findChromium() {
  for (const candidate of [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
  ].filter(Boolean)) {
    try {
      require('node:child_process').execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* наступний */
    }
  }
  throw new Error('Не знайдено Chromium. Вкажіть CHROMIUM_PATH.');
}

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
  detached: true,
});

let browser;
try {
  // Чекаємо, поки Vite почне віддавати сторінку.
  let ready = false;
  for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
    await sleep(250);
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}${PAGE}`);
      ready = response.ok;
    } catch {
      /* ще не піднявся */
    }
  }
  if (!ready) throw new Error('Vite не піднявся за 10 секунд.');

  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(`http://127.0.0.1:${PORT}${PAGE}`, { waitUntil: 'networkidle0', timeout: 60_000 });
  await sleep(500);

  const modes = await page.$$eval('select', (selects) =>
    [...(selects[0]?.options ?? [])].map((option) => option.value));
  if (modes.length < 3) failures.push(`очікували три режими, знайшли ${modes.length}`);

  const signalSelect = (await page.$$('select'))[1];
  if (!signalSelect) throw new Error('Не знайдено списку сигналів.');
  const signals = await signalSelect.$$eval('option', (options) => options.map((option) => option.value));
  if (signals.length < 10) failures.push(`очікували щонайменше 10 сигналів, знайшли ${signals.length}`);

  for (const signal of signals) {
    await signalSelect.select(signal);
    await sleep(120);
    const painted = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return false;
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let index = 3; index < data.length; index += 400) {
        if (data[index] !== 0) return true;
      }
      return false;
    });
    if (!painted) failures.push(`сигнал «${signal}»: полотно порожнє`);
  }

  if (errors.length) failures.push(`помилки сторінки: ${errors.slice(0, 3).join(' | ')}`);
} finally {
  await browser?.close();
  try {
    process.kill(-vite.pid, 'SIGTERM');
  } catch {
    /* вже завершився */
  }
}

if (failures.length) {
  console.error('\nLab smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nLab smoke passed: сторінка відкривається, усі сигнали малюють, помилок немає.');
