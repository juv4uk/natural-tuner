#!/usr/bin/env node
/**
 * Перевірка **зібраного** сайту перед релізом.
 *
 * ## Навіщо окремо від тестів
 *
 * Тести перевіряють джерела. Але два дефекти, знайдені перед релізом 0.5.5,
 * жили саме в зібраному виводі й не ламали ні тести, ні збірку:
 *
 * 1. `experiments/sound-views` імпортував функцію, якої вже немає — у бандл
 *    потрапив `undefined`, сторінка падала в браузері;
 * 2. два посилання на `docs/*.md` вели на 404, бо каталог `docs/` у сайт не
 *    потрапляє.
 *
 * Обидва — клас «збирається, отже працює». Цей скрипт дивиться на те, що
 * насправді поїде користувачеві.
 *
 * Запуск: `npm run release:check` (спершу збирає обидві цілі).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = 'dist';
const BASE = '/natural-tuner/';
const problems = [];
const notes = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

// ── 1. Посилання всередині зібраного сайту ────────────────────────────────
function checkLinks() {
  let checked = 0;
  for (const file of walk(DIST).filter((path) => path.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const ref = match[1];
      if (/^(https?:|mailto:|#|data:)/.test(ref)) continue;

      if (!ref.startsWith(BASE)) {
        // Відносний шлях теж припустимий, якщо ціль справді існує поруч.
        const target = join(file, '..', ref);
        if (!existsSync(target)) {
          problems.push(`${relative(DIST, file)} → ${ref}: немає ні за базовим префіксом, ні поруч`);
        }
        continue;
      }

      checked += 1;
      const tail = ref.slice(BASE.length).split(/[?#]/)[0];
      const target = tail ? join(DIST, tail) : join(DIST, 'index.html');
      if (!existsSync(target)) problems.push(`${relative(DIST, file)} → ${ref}: цілі немає в збірці`);
    }
  }
  notes.push(`посилань перевірено: ${checked}`);
}

// ── 2. Файли, які обіцяє service worker і manifest ────────────────────────
function checkOfflineShell() {
  const sw = readFileSync(join(DIST, 'service-worker.js'), 'utf8');
  const refs = [...sw.matchAll(/new URL\('([^']+)', APP_ROOT\)/g)].map((match) => match[1]);
  for (const ref of refs) {
    if (!existsSync(join(DIST, ref))) problems.push(`service worker обіцяє ${ref}, а його немає`);
  }

  const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'));
  for (const icon of manifest.icons ?? []) {
    const path = join(DIST, icon.src.replace(/^\.?\//, ''));
    if (!existsSync(path)) problems.push(`manifest обіцяє іконку ${icon.src}, а її немає`);
  }
  notes.push(`service worker: ${refs.length} файлів, іконок: ${(manifest.icons ?? []).length}`);
}

// ── 3. Секрети й локальні шляхи у відкритому виводі ───────────────────────
function checkNoLeaks() {
  const patterns = [
    ['приватний ключ', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['AWS-ключ', /AKIA[0-9A-Z]{16}/],
    ['GitHub-токен', /gh[pousr]_[A-Za-z0-9]{20,}/],
    ['локальний шлях', /(\/home\/[a-z0-9_-]+\/|\/Users\/[A-Za-z0-9_-]+\/|C:\\\\Users\\\\)/],
    ['пароль у відкритому вигляді', /[Pp][Aa][Ss][Ss][Ww][Oo][Rr][Dd]|(?:api[_-]?key)\s*[:=]\s*["'][^"']{8,}["']/],
  ];
  const text = walk(DIST)
    .filter((path) => /\.(js|html|css|json|webmanifest|svg)$/.test(path))
    .map((path) => readFileSync(path, 'utf8'))
    .join('\n');

  for (const [name, pattern] of patterns) {
    if (pattern.test(text)) problems.push(`у збірці знайдено: ${name}`);
  }
  notes.push('секретів і локальних шляхів не знайдено');
}

// ── 4. Розмір: мобільний користувач платить за кожен кілобайт ─────────────
function checkSize() {
  const total = walk(DIST).reduce((sum, path) => sum + statSync(path).size, 0);
  const megabytes = total / 1024 / 1024;
  notes.push(`розмір збірки: ${(total / 1024).toFixed(0)} КБ`);
  if (megabytes > 8) problems.push(`збірка ${megabytes.toFixed(1)} МБ — більше за бюджет 8 МБ`);
}

// ── 5. Порожні сторінки: збирається, але нічого не показує ────────────────
function checkPagesNotEmpty() {
  for (const file of walk(DIST).filter((path) => path.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').trim();
    if (text.length < 40) problems.push(`${relative(DIST, file)}: сторінка майже порожня`);
  }
}

// ── Запуск ────────────────────────────────────────────────────────────────
if (!existsSync(DIST)) {
  console.error('Немає dist/. Спершу: npm run build:pages');
  process.exit(1);
}

checkLinks();
checkOfflineShell();
checkNoLeaks();
checkSize();
checkPagesNotEmpty();

for (const note of notes) console.log('  ·', note);

if (problems.length > 0) {
  console.error('\nПроблеми:');
  for (const problem of problems) console.error('  ✗', problem);
  process.exit(1);
}
console.log('\nЗібраний сайт чистий.');
