import { readdirSync, readFileSync } from 'node:fs';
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
describe('Every document is reachable', () => {
  const documents = readdirSync(`${root}/docs`)
    .filter((name) => name.endsWith('.md'))
    .map((name) => name);

  const linked = readdirSync(`${root}/docs`)
    .filter((name) => name.endsWith('.md'))
    .map((name) => readFileSync(`${root}/docs/${name}`, 'utf8'))
    .join('\n') + readFileSync(`${root}/README.md`, 'utf8');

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
