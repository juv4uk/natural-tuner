import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Кожен модуль у `src/core` мусить бути імпортований хоч одним тестом.
 *
 * Це не гарантія якості — тест може імпортувати модуль і перевіряти одну
 * функцію з десяти. Але він ловить інший, цілком реальний випадок: логіку
 * додали, підключили до інтерфейсу й не перевірили нічим, крім того, що
 * сторінка не падає.
 */
describe('Core modules are covered by tests', () => {
  const modules = readdirSync(`${root}/src/core`)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => name.replace(/\.ts$/, ''));

  const tests = readdirSync(`${root}/tests`)
    .filter((name) => name.endsWith('.test.ts'))
    .map((name) => readFileSync(`${root}/tests/${name}`, 'utf8'))
    .join('\n');

  it('has modules to check', () => {
    expect(modules.length).toBeGreaterThan(20);
  });

  it('imports every module from at least one test', () => {
    const uncovered = modules.filter(
      (name) => !new RegExp(`core/${name}['"]`).test(tests),
    );
    expect(uncovered, `Без тестів: ${uncovered.join(', ')}`).toEqual([]);
  });
});
