#!/usr/bin/env node
/**
 * Перевірити, що сторінка `experiments/sound-views` справді малює три подання.
 *
 * Юніт-тести перевіряють ядра: кругову осцилограму, спектрограму, детектор.
 * Але сторінка між ними — окремий артефакт: досить переплутати id або забути
 * підключити модуль, і всі тести зелені, а екран порожній. У цьому репозиторії
 * так уже було з лабораторією кругової хвилі.
 *
 * Сторінка живе в `experiments/`, тому коренева перевірка покриття її не
 * бачить — цей скрипт і є її єдиний захист.
 *
 * Використання: npm run sound-views:smoke
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const SR = 48_000;
const OUT = '.sound-views-smoke';
const PAGE = 'experiments/sound-views/index.html';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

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
      /* наступний */
    }
  }
  throw new Error('Не знайдено Chromium. Вкажіть CHROMIUM_PATH.');
}

/** Тон із гармоніками: чистий синус дав би рівне кільце й нудну спектрограму. */
function writeTone(frequencyHz, weights, seconds = 8) {
  const total = Math.round(SR * seconds);
  const data = Buffer.alloc(total * 2);
  for (let index = 0; index < total; index += 1) {
    const time = index / SR;
    let value = 0;
    weights.forEach((weight, order) => {
      value += weight * Math.sin(2 * Math.PI * frequencyHz * (order + 1) * time);
    });
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value * 0.5)) * 32000), index * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

execFileSync(npmCommand, ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });
const wav = join(OUT, 'tone.wav');
await writeFile(wav, writeTone(440, [1, 0.6, 0.4, 0.2]));

const server = createServer(async (request, response) => {
  const relative = normalize((request.url ?? '/').split('?')[0]).replace(/^(\.\.[/\\])+/, '');
  const file = join('dist', relative === '/' ? 'index.html' : relative);
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const report = { canvases: {}, status: '', errors: [] };
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  page.on('pageerror', (error) => report.errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.push(message.text());
  });

  // 'networkidle0' тут не годиться: сторінка тримає живий графік аудіо й
  // requestAnimationFrame, тому мережевий «спокій» може не настати.
  await page.goto(origin + PAGE, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await new Promise((resolve) => setTimeout(resolve, 1500));

  // Сторінка мусить мати кнопку запуску мікрофона; назву не фіксуємо — шукаємо
  // за роллю, щоб перейменування кнопки не ламало перевірку.
  const startButton = await page.$('button');
  check(Boolean(startButton), 'на сторінці немає жодної кнопки запуску');
  if (startButton) {
    await startButton.click();
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }

  const state = await page.evaluate(() => {
    const painted = {};
    for (const canvas of document.querySelectorAll('canvas')) {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let index = 3; index < data.length; index += 400) if (data[index] !== 0) count += 1;
      painted[canvas.id || 'unnamed'] = count;
    }
    return { painted, text: document.body.innerText.slice(0, 200) };
  });

  report.canvases = state.painted;
  const ids = Object.keys(state.painted);
  check(ids.length >= 3, `очікували три полотна, знайшли ${ids.length}`);
  for (const [id, count] of Object.entries(state.painted)) {
    check(count > 0, `${id}: полотно порожнє`);
  }
  check(report.errors.length === 0, `помилки сторінки: ${report.errors.slice(0, 2).join(' | ')}`);

  await page.screenshot({ path: join(OUT, 'sound-views.png'), fullPage: true });
  await writeFile(join(OUT, 'result.json'), JSON.stringify({ ...report, failures }, null, 2));
} finally {
  await browser.close();
  server.close();
}

for (const [id, count] of Object.entries(report.canvases)) {
  console.log(`${id.padEnd(22)} намальовано ${count}`);
}

if (failures.length) {
  console.error('\nSound views smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nSound views smoke passed: усі подання малюються на живому сигналі.');
