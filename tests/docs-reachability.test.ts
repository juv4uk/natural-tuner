import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Кожен документ мусить бути досяжним із іншого документа.
 *
 * Файл без посилання — це той самий чат, тільки в git: він існує, але ніхто
 * його не знайде. Це вже траплялося двічі — з дослідженням шруті й із кадрами
 * FaaR, які лежали в репозиторії, але не були пов'язані ні з чим.
 */
/**
 * Збирає всі документи **рекурсивно**.
 *
 * Перша версія дивилася лише в `docs/*.md` — і пропустила цілу підтеку
 * `docs/research/`, яка з'явилася пізніше. Документ у підтеці не стає
 * досяжним лише тому, що він лежить на рівень глибше.
 */
function collectMarkdown(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      found.push(...collectMarkdown(full));
    } else if (entry.endsWith('.md')) {
      found.push(full);
    }
  }
  return found;
}

describe('Every document is reachable', () => {
  // `docs/superpowers/plans/` — робочі плани агентів, а не документація: вони
  // описують, що збиралися зробити, і навмисно старіють. Тримати їх у покажчику
  // означало б обіцяти читачеві актуальність, якої вони не мають.
  const paths = collectMarkdown(`${root}/docs`)
    .filter((path) => !path.split(sep).includes('superpowers'));
  // basename, а не lastIndexOf('/'): на Windows роздільник — «\\».
  const documents = paths.map((path) => basename(path));
  const linked = paths.map((path) => readFileSync(path, 'utf8')).join('\n') +
    readFileSync(`${root}/README.md`, 'utf8');

  it('has a documents index', () => {
    expect(documents).toContain('README.md');
  });

  it('leaves no document without a link to it', () => {
    const orphans = documents.filter((name) => !linked.includes(name));
    expect(orphans, `Сиріт: ${orphans.join(', ')}`).toEqual([]);
  });

  it('links the index from the repository readme', () => {
    expect(readFileSync(`${root}/README.md`, 'utf8')).toContain('docs/README.md');
  });
});
