import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Кожна сторінка, яку збирає застосунок, мусить відкриватися хоч однією перевіркою.
 *
 * Навіщо. Юніт-тести не завантажують сторінки. У цьому репозиторії вже було
 * двічі: `src/main.ts` перестав компілюватися, а понад 300 тестів лишалися
 * зеленими; і лабораторія кругової хвилі мала зламаний імпорт, який ніщо не
 * ловило. Сторінка без перевірки — це сторінка, яка ламається тихо.
 *
 * Список беремо з `vite.config.ts`, а не з файлової системи: там рівно ті
 * сторінки, які потрапляють у збірку. Прототипи й демо в `prototypes/` та
 * `docs/` не збираються, тому й вимагати для них smoke нечесно.
 *
 * Тест не вимагає конкретного скрипта: він лише питає, чи згадує хоч один
 * скрипт із `scripts/` цей шлях.
 */
const root = resolve(process.cwd());

function builtPages(): string[] {
  const config = readFileSync(resolve(root, 'vite.config.ts'), 'utf8');
  return [...config.matchAll(/resolve\(process\.cwd\(\),\s*'([^']+\.html)'\)/gu)].map(
    (match) => match[1]!,
  );
}

function smokeSources(): string {
  return readdirSync(resolve(root, 'scripts'))
    .filter((name) => name.endsWith('.mjs') || name.endsWith('.js'))
    .map((name) => readFileSync(resolve(root, 'scripts', name), 'utf8'))
    .join('\n');
}

describe('кожна сторінка збірки покрита перевіркою', () => {
  it('не лишає сторінки без згадки в scripts/', () => {
    const sources = smokeSources();
    const uncovered = builtPages().filter((page) => !sources.includes(page));
    expect(uncovered, `без smoke-перевірки: ${uncovered.join(', ')}`).toEqual([]);
  });

  it('бачить сторінки у вкладених теках, а не лише в корені', () => {
    // `experiments/sound-views/index.html` довго не було видно кореневому
    // обходу — саме так вона могла зламатися тихо.
    const pages = builtPages();
    expect(pages.length).toBeGreaterThanOrEqual(5);
    expect(pages.some((page) => page.includes('/'))).toBe(true);
  });

  it('згадує головну сторінку найчастіше', () => {
    // Контроль здорового глузду: якщо `index.html` перестав згадуватися в
    // більшості скриптів, щось зламалося в самих перевірках.
    const sources = smokeSources();
    const mentions = sources.split('index.html').length - 1;
    expect(mentions).toBeGreaterThanOrEqual(3);
  });
});
