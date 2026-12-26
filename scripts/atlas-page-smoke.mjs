#!/usr/bin/env node
/**
 * Перевірити сторінку атласу саме в тому Pages-шляху, який отримає користувач.
 *
 * Сторінка є самодостатнім HTML зі знімком корпусу, але Vite має включити її
 * окремим entry point. Цей smoke будує Pages bundle, відкриває
 * /natural-tuner/prototypes/atlas.html і перевіряє DOM, намальоване коло,
 * таблицю, перемикання систем та відсутність HTTP/JS-помилок.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const PAGE = 'prototypes/atlas.html';
const BASE = '/natural-tuner/';
const DIST = resolve('dist');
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

// Будуємо саме GitHub Pages target, а не кореневу Vite-сторінку.
execFileSync(npmCommand, ['run', 'build:pages'], { stdio: 'inherit' });

const server = createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    response.writeHead(400);
    response.end('bad request');
    return;
  }

  // Chromium може окремо попросити favicon; це не ресурс сторінки атласу.
  if (pathname === '/favicon.ico') {
    response.writeHead(204);
    response.end();
    return;
  }

  if (!pathname.startsWith(BASE)) {
    response.writeHead(404);
    response.end('not found');
    return;
  }

  const relativePath = pathname.slice(BASE.length);
  const file = resolve(DIST, relativePath || 'index.html');
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    response.writeHead(403);
    response.end('forbidden');
    return;
  }

  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((resolveServer) => server.listen(0, '127.0.0.1', resolveServer));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  page.on('response', (response) => {
    if (response.status() >= 400) {
      failedResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  const navigation = await page.goto(`${origin}${BASE}${PAGE}`, {
    waitUntil: 'networkidle0',
    timeout: 30_000,
  });
  check(navigation?.status() === 200, `сторінка відповіла HTTP ${navigation?.status() ?? 'без відповіді'}`);

  const initial = await page.evaluate(() => {
    const canvas = document.getElementById('stage');
    const first = document.getElementById('first');
    const second = document.getElementById('second');
    const summary = document.getElementById('summary');
    const rows = document.querySelectorAll('#pairs tbody tr');
    let painted = 0;
    if (canvas) {
      const context = canvas.getContext('2d');
      if (context) {
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        for (let index = 3; index < data.length; index += 4) {
          if (data[index] > 0) painted += 1;
        }
      }
    }
    return {
      firstOptions: first ? first.options.length : 0,
      secondOptions: second ? second.options.length : 0,
      summary: summary ? summary.textContent.trim() : '',
      rows: rows.length,
      painted,
      evidence: (document.getElementById('evidence')?.textContent ?? '').trim().length,
    };
  });

  console.log(`  варіантів першої системи:  ${initial.firstOptions}`);
  console.log(`  варіантів другої системи:  ${initial.secondOptions}`);
  console.log(`  рядків порівняння:         ${initial.rows}`);
  console.log(`  зафарбованих пікселів:     ${initial.painted}`);
  console.log(`  текст доказової бази:      ${initial.evidence} символів`);

  check(initial.firstOptions >= 2 && initial.secondOptions >= 2,
    'у виборі систем менше двох варіантів — корпус не підключився');
  check(initial.rows > 0, 'таблиця порівняння порожня');
  check(initial.painted > 0, 'коло інтервалів не намальоване');
  check(initial.summary !== '' && initial.summary !== '—', 'підсумок не пораховано');
  check(initial.evidence > 0, 'доказова база порожня');

  const interaction = await page.evaluate(() => {
    const first = document.getElementById('first');
    const second = document.getElementById('second');
    if (!first || !second || first.options.length < 2 || second.options.length < 2) {
      return { rows: 0, summary: '' };
    }
    first.selectedIndex = 0;
    second.selectedIndex = 1;
    first.dispatchEvent(new Event('change', { bubbles: true }));
    second.dispatchEvent(new Event('change', { bubbles: true }));
    return {
      rows: document.querySelectorAll('#pairs tbody tr').length,
      summary: document.getElementById('summary')?.textContent.trim() ?? '',
    };
  });
  console.log(`  після перемикання:         ${interaction.rows} рядків`);
  check(interaction.rows > 0 && interaction.summary !== '' && interaction.summary !== '—',
    'після перемикання систем порівняння не оновилося');

  check(failedResponses.length === 0,
    `HTTP-помилки ресурсів: ${failedResponses.slice(0, 3).join(' | ')}`);
  check(consoleErrors.length === 0,
    `помилки браузера: ${consoleErrors.slice(0, 3).join(' | ')}`);
} finally {
  await browser.close();
  server.close();
}

if (failures.length > 0) {
  console.error('\nПРОВАЛ:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('\nAtlas page smoke passed: сторінка працює за Pages-шляхом.');
