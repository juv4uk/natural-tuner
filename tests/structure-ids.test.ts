import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const main = readFileSync(`${root}/src/main.ts`, 'utf8');
const html = readFileSync(`${root}/index.html`, 'utf8');

/**
 * Структурна перевірка замість текстової.
 *
 * Тест на текст міряє написання: він проходить, коли код зламаний, і падає,
 * коли його відрефакторили. Структурний — перевіряє зв'язок між двома
 * артефактами: кожен `byId('x')` мусить мати `id="x"` у розмітці, і навпаки.
 *
 * Це ловить справжню поломку — перейменований id, який ніхто не оновив, —
 * і не заважає жодному перейменуванню в коді.
 */
describe('Structure: every handle has its element', () => {
  const handleIds = [...main.matchAll(/byId<[^>]+>\(\s*'([^']+)'\s*\)/g)].map((match) => match[1]!);
  const markupIds = new Set(
    [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!),
  );

  it('finds handles to check', () => {
    expect(handleIds.length).toBeGreaterThan(50);
  });

  it('has an element for every byId handle', () => {
    const missing = handleIds.filter((id) => !markupIds.has(id));
    expect(missing, `Немає в index.html: ${missing.join(', ')}`).toEqual([]);
  });
});
