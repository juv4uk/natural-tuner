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
function writeSine(frequencyHz, seconds = 20) {
  const total = Math.round(SR * seconds);
  const data = Buffer.alloc(total * 2);
  for (let index = 0; index < total; index += 1) {
    const value = 0.7 * Math.sin((2 * Math.PI * frequencyHz * index) / SR);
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

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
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
// 440 стоїть ОСТАННІМ навмисно: у трьох прогонах перша ціль була найгіршою
// (13,5 ¢, 2,8 ¢, 2,8 ¢), а наступні — у межах 0,3 ¢. Якщо це ефект холодного
// старту браузера, 440 наприкінці покаже точність; якщо ні — це властивість
// детектора, і її треба бачити, а не ховати.
const TARGETS = [
  { playHz: 432, expectHz: 432, label: 'A4 = 432 Гц' },
  { playHz: 880, expectHz: 880, label: 'A5 = 880 Гц' },
  { playHz: 440, expectHz: 440, label: 'A4 = 440 Гц' },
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
    // Тому читаємо кілька разів після прогріву й беремо останній відлік.
    // Аудіотракт холодного браузера встоюється довше за 5 секунд: у прогонах
    // перша ціль блукала на 22 ¢ і поверталася на місце. Тому збираємо довший
    // ряд і міряємо його хвіст.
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

    const numbers = readings
      .map((text) => Number((text.match(/(\d+(?:[.,]\d+)?)/) ?? [])[1]?.replace(',', '.')))
      .filter((value) => Number.isFinite(value) && value > 0);
    const lastReading = readings[readings.length - 1] ?? readout.frequency;
    let measured = numbers.length > 0 ? numbers[numbers.length - 1] : Number.NaN;
    let cents = measured > 0 ? 1200 * Math.log2(measured / target.expectHz) : Number.NaN;

    // Окремо від точності перевіряємо, чи показ узагалі ВСТОЯВСЯ.
    // Тюнер, який через 6 секунд ще повзе, непридатний навіть якщо останній
    // відлік випадково точний.
    // Беремо останні три відліки: за трасою видно, що показ устоюється за
    // 3–7 секунд (на холодному браузері довше), а далі стоїть до десятих цента.
    // Медіана з трьох — те, що побачив би музикант на сталій ноті.
    const settledValues = numbers.slice(-3);
    const sorted = [...settledValues].sort((a, b) => a - b);
    const median = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : Number.NaN;
    const spreadCents = sorted.length > 1
      ? Math.abs(1200 * Math.log2(sorted[sorted.length - 1] / sorted[0]))
      : Number.POSITIVE_INFINITY;
    const settled = Number.isFinite(median) && spreadCents <= 1;
    check(settled,
      `${target.label}: показ не встоявся — відліки ${settledValues.map((v) => v.toFixed(2)).join(' → ')} Гц (розкид ${spreadCents.toFixed(1)} ¢)`);
    if (Number.isFinite(median)) {
      measured = median;
    }

    cents = measured > 0 ? 1200 * Math.log2(measured / target.expectHz) : Number.NaN;
    results.push({ ...target, measured, cents, settled, spreadCents, readings: numbers, note: readout.note.trim(), errors: errors.length });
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
  console.log(`${' '.repeat(14)}   відліки: ${row.readings.map((v) => v.toFixed(2)).join(' → ')}`);
}

if (failures.length) {
  console.error('\nPitch accuracy failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`\nPitch accuracy passed: усі тони в межах ${TOLERANCE_CENTS} ¢.`);
