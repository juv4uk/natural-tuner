#!/usr/bin/env node
/**
 * Чи працює застосунок без мережі?
 *
 * Це PWA, і нею користуються на репетиції або на сцені, де інтернету може не
 * бути взагалі. Але «є service worker» і «працює офлайн» — різні твердження:
 * збірка розбиває код на чанки, і якщо хоч один не потрапив у кеш, сторінка
 * відкриється порожньою саме тоді, коли мережі немає.
 *
 * Перевірка справжня: сторінка завантажується онлайн, service worker
 * встановлюється, потім браузер переводиться в офлайн і сторінка
 * перезавантажується. Якщо в кеші чогось бракує — це видно тут, а не на сцені.
 *
 * Використання: npm run offline:smoke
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

const OUT = '.offline-smoke';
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

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const report = { pages: [], cachedScripts: [], errors: [] };

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  page.on('pageerror', (error) => report.errors.push(String(error)));

  await page.goto(origin, { waitUntil: 'networkidle0', timeout: 60_000 });
  // Дочекатися, поки service worker справді стане активним: інакше офлайн
  // перевірка покаже порожню сторінку з вини тесту, а не застосунку.
  const registered = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.ready;
    return Boolean(registration.active);
  });
  check(registered, 'service worker не зареєструвався — офлайн перевіряти нема сенсу');

  await new Promise((resolve) => setTimeout(resolve, 1500));
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls = [];
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) urls.push(new URL(request.url).pathname);
    }
    return urls;
  });
  report.cachedScripts = cached.filter((path) => path.endsWith('.js')).sort();
  check(report.cachedScripts.length > 0, 'у кеші немає жодного скрипта');

  // Тепер — офлайн.
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'networkidle0', timeout: 30_000 }).catch(() => {
    check(false, 'офлайн-перезавантаження не завершилося');
  });

  const state = await page.evaluate(() => ({
    title: document.title,
    profiles: document.querySelectorAll('#profile-select option').length,
    dots: document.querySelectorAll('.dial-note-dot').length,
  }));
  check(state.profiles > 0, `офлайн: список профілів порожній (${state.profiles})`);
  check(state.dots > 0, 'офлайн: циферблат не намальовано — бракує чанка в кеші');
  check(state.title.length > 0, 'офлайн: заголовок сторінки порожній');
  check(report.errors.length === 0, `помилки сторінки: ${report.errors.slice(0, 2).join(' | ')}`);

  // Кожна сторінка застосунку теж мусить відкриватися офлайн.
  for (const path of ['raga-practice.html', 'bansax-lab.html', 'bansax-analysis.html', 'prototypes/atlas.html']) {
    const opened = await page.goto(origin + path, { waitUntil: 'networkidle0', timeout: 30_000 })
      .then(() => true)
      .catch(() => false);
    const rendered = opened
      ? await page.evaluate(() => document.querySelectorAll('button, input, select').length > 0)
      : false;
    report.pages.push({ path, opened, rendered });
    check(opened, `офлайн: ${path} не відкрилася`);
    check(rendered, `офлайн: ${path} відкрилася порожньою`);
  }

  await page.screenshot({ path: join(OUT, 'offline.png') });
  await writeFile(join(OUT, 'result.json'), JSON.stringify({ ...report, failures }, null, 2));
} finally {
  await browser.close();
  server.close();
}

console.log(`Скриптів у кеші: ${report.cachedScripts.length}`);
for (const entry of report.pages) {
  console.log(`${entry.path.padEnd(24)} ${entry.opened ? 'відкрилась' : 'НЕ відкрилась'}${entry.rendered ? ', є елементи' : ', порожня'}`);
}

if (failures.length) {
  console.error('\nOffline smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nOffline smoke passed: застосунок відкривається без мережі на всіх сторінках.');
