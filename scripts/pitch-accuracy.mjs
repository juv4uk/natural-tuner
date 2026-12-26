#!/usr/bin/env node
/**
 * Наскільки точно застосунок вимірює висоту?
 *
 * Юніт-тести перевіряють YIN на синтетичних масивах. Це не те саме, що
 * застосунок: між мікрофоном і цифрою на екрані лежать AudioWorklet, згладжування
 * медіаною, вибір цілі й форматування. Помилка в будь-якій ланці дасть красиві
 * тести й неправильне число на екрані.
 *
 * Тому тут замкнене коло: скрипт генерує тон відомої висоти, подає його
 * Chromium як фальшивий мікрофон і читає те, що побачив би музикант.
 *
 * Допуск — 2 центи. Це не «ідеально»: детектор має свою похибку, а згладжування
 * медіаною додає ще трохи. Але 2 центи — межа, за якою тюнер уже не годиться
 * для строю.
 *
 * Використання: npm run pitch:accuracy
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
const OUT = '.pitch-accuracy';
const TOLERANCE_CENTS = 2;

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

/** WAV із чистим синусом заданої частоти. */
function writeSine(frequencyHz, seconds = 8) {
  const total = Math.round(SR * seconds);
  const data = Buffer.alloc(total * 2);
  // Chromium грає файл по колу. Якщо на межі петлі сигнал обривається зі
  // стрибком, детектор бачить широкосмуговий клац і на мить показує висоту
  // на 10–20 центів вище. Це не похибка застосунку, а артефакт файлу — але
  // саме він робив цю перевірку нестабільною. Тому вхід і вихід плавні.
  const fade = Math.max(1, Math.round(0.01 * SR));
  for (let index = 0; index < total; index += 1) {
    let value = 0.7 * Math.sin((2 * Math.PI * frequencyHz * index) / SR);
    if (index < fade) value *= index / fade;
    if (index >= total - fade) value *= (total - index) / fade;
    data.writeInt16LE(Math.round(value * 32000), index * 2);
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

// Три висоти: ля першої октави, 432 (опора проєкту) і ля третьої.
const TARGETS = [
  { playHz: 440, expectHz: 440, label: 'A4 = 440 Гц' },
  { playHz: 432, expectHz: 432, label: 'A4 = 432 Гц' },
  { playHz: 880, expectHz: 880, label: 'A5 = 880 Гц' },
];

const results = [];
for (const target of TARGETS) {
  const wav = join(OUT, `tone-${target.playHz}.wav`);
  await writeFile(wav, writeSine(target.playHz));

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

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    await page.goto(origin, { waitUntil: 'networkidle0', timeout: 60_000 });
    await page.click('#start-button');
    // Два різні ефекти, які легко сплутати з похибкою тюнера:
    //  1) перші кадри — перехідний процес, поки медіанне згладжування не
    //     набрало буфер (на 432 Гц перший відлік був 432,8);
    //  2) кінець файлу — якщо читати ближче до петлі, стик дає стрибок.
    // Тому після прогріву читаємо три відліки й беремо їхню медіану.
    // Десять відліків по секунді: у прогонах тракт холодного браузера блукав
    // до 22 ¢ перші 3–7 секунд. Три відліки по 1,5 с цей хвіст ще застають.
    const readings = [];
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      readings.push(await page.evaluate(() => document.querySelector('#measured-frequency')?.textContent ?? ''));
    }

    const readout = await page.evaluate(() => ({
      frequency: document.querySelector('#measured-frequency')?.textContent ?? '',
      note: document.querySelector('#measured-note')?.textContent ?? '',
      cents: document.querySelector('#cents-value')?.textContent ?? '',
    }));
    check(!readout.cents.includes('¢'),
      target.label + ': cents value must not duplicate the unit already shown below the SVG indicator (' + readout.cents + ')');

    // Беремо МЕДІАНУ трьох відліків, а не останній: один випадковий кадр може
    // припасти на перехідний процес, і тоді перевірка падає не через дефект, а
    // через момент читання. Музикант читає тюнер так само — оком по кількох
    // кадрах, а не по одному.
    const all = readings
      .map((text) => Number((text.match(/(\d+(?:[.,]\d+)?)/) ?? [])[1]?.replace(',', '.')))
      .filter((value) => Number.isFinite(value) && value > 0);
    // Медіана останніх трьох: хвіст ряду — це вже встояний показ.
    const tail = all.slice(-3).sort((a, b) => a - b);
    check(tail.length === 3, target.label + ': очікувалося три валідні відліки в хвості, отримано ' + tail.length);
    const measured = tail.length === 3 ? tail[1] : Number.NaN;
    console.log(`${target.label}: ${all.map((v) => v.toFixed(2)).join(' → ')}`);
    const cents = measured > 0 ? 1200 * Math.log2(measured / target.expectHz) : Number.NaN;

    results.push({ ...target, measured, cents, note: readout.note.trim(), errors: errors.length });
    check(Number.isFinite(measured), `${target.label}: частота не прочитана з екрана («${readout.frequency}»)`);
    check(Math.abs(cents) <= TOLERANCE_CENTS,
      `${target.label}: показано ${measured} Гц, це ${cents.toFixed(1)} ¢ від справжньої висоти`);
    check(errors.length === 0, `${target.label}: помилки сторінки (${errors[0] ?? ''})`);
  } finally {
    await browser.close();
  }
}

server.close();
await writeFile(join(OUT, 'result.json'), JSON.stringify({ results, failures, toleranceCents: TOLERANCE_CENTS }, null, 2));

for (const row of results) {
  console.log(`${row.label.padEnd(14)} → ${String(row.measured).padStart(7)} Гц · ${row.cents.toFixed(1).padStart(5)} ¢ · ${row.note}`);
}

if (failures.length) {
  console.error('\nPitch accuracy failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`\nPitch accuracy passed: усі тони в межах ${TOLERANCE_CENTS} ¢.`);
