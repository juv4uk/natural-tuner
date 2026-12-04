#!/usr/bin/env node
/**
 * Перевірити, що сторінка атласу справді працює в браузері.
 *
 * Навіщо окремий скрипт. Сторінка `prototypes/atlas.html` входить у збірку й у реліз
 * 0.6.0, але юніт-тести її не бачать: вони перевіряють корпус карток, а не екран. Досить
 * переплутати id або зламати вибір системи — і всі тести зелені, а сторінка порожня.
 * У цьому репозиторії такий випадок уже був з лабораторією кругової хвилі.
 *
 * Використання: npm run atlas:smoke
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const PAGE = 'prototypes/atlas.html';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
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

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });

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
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));

  await page.goto(`${origin}${PAGE}`, { waitUntil: 'networkidle0', timeout: 30_000 });

  const state = await page.evaluate(() => {
    const canvas = document.getElementById('stage');
    const first = document.getElementById('first');
    const summary = document.getElementById('summary');
    const rows = document.querySelectorAll('#pairs tbody tr');
    let painted = 0;
    if (canvas) {
      const context = canvas.getContext('2d');
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let index = 3; index < data.length; index += 4) if (data[index] > 0) painted += 1;
    }
    return {
      options: first ? first.options.length : 0,
      summary: summary ? summary.textContent.trim() : '',
      rows: rows.length,
      painted,
      evidence: (document.getElementById('evidence')?.textContent ?? '').trim().length,
    };
  });

  console.log(`  варіантів у виборі: ${state.options}`);
  console.log(`  рядків порівняння:  ${state.rows}`);
  console.log(`  зафарбованих пікселів: ${state.painted}`);
  console.log(`  текст висновку:     ${state.evidence} символів`);

  check(state.options >= 2, 'у виборі систем менше двох варіантів — корпус не підключився');
  check(state.rows > 0, 'таблиця порівняння порожня');
  check(state.painted > 0, 'коло інтервалів не намальоване');
  check(state.summary !== '' && state.summary !== '—', 'підсумок не пораховано');
  check(consoleErrors.length === 0, `помилки в консолі: ${consoleErrors.slice(0, 3).join(' | ')}`);
} finally {
  await browser.close();
  server.close();
}

if (failures.length > 0) {
  console.error('\nПРОВАЛ:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('\nAtlas page smoke passed: сторінка рахує й малює порівняння систем.');
