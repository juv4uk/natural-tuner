import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Кожна сторінка застосунку мусить відкриватися хоч однією перевіркою.
 *
 * Навіщо. Юніт-тести не завантажують сторінки. У цьому репозиторії вже було
 * двічі: `src/main.ts` перестав компілюватися, а понад 300 тестів лишалися
 * зеленими; і лабораторія кругової хвилі мала зламаний імпорт, який ніщо не
 * ловило. Сторінка без перевірки — це сторінка, яка ламається тихо.
 *
 * Тест не вимагає конкретного скрипта: він лише питає, чи згадує хоч один
 * скрипт із `scripts/` цей файл. Хто саме його відкриває — справа автора.
 */
const root = resolve(process.cwd());

function pages(): string[] {
  // Tracked pages only. A stray local artifact — a screenshot snapshot, a scratch export —
  // is not a page of the application, and one lying around at the repository root must not
  // turn the suite red for everybody else.
  const tracked = new Set(
    execFileSync('git', ['ls-files', '--', '*.html'], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter((name) => name.length > 0),
  );
  return readdirSync(root)
    .filter((name) => name.endsWith('.html') && tracked.has(name))
    .sort();
}

function smokeSources(): string {
  return readdirSync(resolve(root, 'scripts'))
    .filter((name) => name.endsWith('.mjs') || name.endsWith('.js'))
    .map((name) => readFileSync(resolve(root, 'scripts', name), 'utf8'))
    .join('\n');
}

describe('кожна сторінка покрита перевіркою', () => {
  it('не лишає сторінки без згадки в scripts/', () => {
    const sources = smokeSources();
    const uncovered = pages().filter((page) => !sources.includes(page));
    expect(uncovered, `без smoke-перевірки: ${uncovered.join(', ')}`).toEqual([]);
  });

  it('перевіряє не порожній список', () => {
    // Якби `readdirSync` нічого не знайшов, попередній тест пройшов би
    // марно. Сторінок у застосунку чотири, і їхня кількість не має падати.
    expect(pages().length).toBeGreaterThanOrEqual(4);
  });

  it('згадує головну сторінку найчастіше', () => {
    // Контроль здорового глузду: якщо `index.html` перестав згадуватися в
    // більшості скриптів, щось зламалося в самих перевірках.
    const sources = smokeSources();
    const mentions = sources.split('index.html').length - 1;
    expect(mentions).toBeGreaterThanOrEqual(3);
  });
});
