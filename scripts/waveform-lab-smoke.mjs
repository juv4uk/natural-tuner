#!/usr/bin/env node
/**
 * Перевірити, що сторінка «Форми звуку» справді малює всі три подання.
 *
 * Юніт-тести перевіряють ядра: спектрограму, кругову осцилограму, детектор.
 * Але сторінка між ними — це окремий артефакт: досить переплутати id або
 * забути підключити модуль, і всі тести зелені, а екран порожній.
 *
 * Тому тут справжній мікрофон (фальшивий пристрій Chromium із синтетичним
 * тоном) і перевірка, що **кожне полотно має намальовані пікселі**.
 *
 * Використання: npm run waveform-lab:smoke
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const SR = 48_000;
const OUT = '.waveform-lab-smoke';
const PAGE = 'waveform-lab.html';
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
function writeTone(path, frequencyHz, weights, seconds = 8) {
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

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });
const wav = join(OUT, 'tone.wav');
await writeFile(wav, writeTone(wav, 440, [1, 0.6, 0.4, 0.2]));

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

const report = { readout: '', canvases: {}, errors: [] };
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  page.on('pageerror', (error) => report.errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.push(message.text());
  });

  await page.goto(origin + PAGE, { waitUntil: 'networkidle0', timeout: 60_000 });
  await page.click('#waveform-start');
  await new Promise((resolve) => setTimeout(resolve, 4000));

  const state = await page.evaluate(() => {
    const painted = {};
    for (const canvas of document.querySelectorAll('canvas')) {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let index = 3; index < data.length; index += 400) if (data[index] !== 0) count += 1;
      painted[canvas.id || 'unnamed'] = count;
    }
    return {
      readout: document.querySelector('#waveform-readout')?.textContent ?? '',
      status: document.querySelector('#waveform-status')?.textContent ?? '',
      painted,
    };
  });

  report.readout = state.readout;
  report.canvases = state.painted;

  check(/Слухаю/.test(state.status), `мікрофон не запустився: «${state.status}»`);
  check(/\d/.test(state.readout), 'частота не показана');

  // Кожне з трьох подань мусить мати пікселі. Порожнє полотно — це та сама
  // поломка, що й незавантажений модуль, тільки тихіша.
  for (const id of ['trace-canvas', 'circle-canvas', 'spectrogram-canvas']) {
    const count = state.painted[id] ?? 0;
    check(count > 0, `${id}: полотно порожнє`);
  }
  check(report.errors.length === 0, `помилки сторінки: ${report.errors.slice(0, 2).join(' | ')}`);

  await page.screenshot({ path: join(OUT, 'waveform-lab.png'), fullPage: true });
  await writeFile(join(OUT, 'result.json'), JSON.stringify({ ...report, failures }, null, 2));
} finally {
  await browser.close();
  server.close();
}

console.log(`Частота: ${report.readout}`);
for (const [id, count] of Object.entries(report.canvases)) {
  console.log(`${id.padEnd(22)} намальовано ${count}`);
}

if (failures.length) {
  console.error('\nWaveform lab smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nWaveform lab smoke passed: усі три подання малюються на живому сигналі.');
