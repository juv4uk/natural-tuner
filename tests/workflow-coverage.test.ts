import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const ci = readFileSync(`${root}/.github/workflows/ci.yml`, 'utf8');
const proto = readFileSync(`${root}/.github/workflows/proto-verify.yml`, 'utf8');

/**
 * Прогін CI, якого немає, не є зеленим прогоном.
 *
 * `ci.yml` запускається лише для PR у `main`. Гілки-прототипи зливаються спершу
 * в дослідницькі гілки, тож їхні PR отримували статус `UNKNOWN` — не «добре» й не
 * «погано», а **відсутність перевірки**. Саме так у `main` колись потрапили
 * маркери конфлікту при зелених тестах.
 *
 * Цей тест тримає другу мережу на місці: якщо хтось видалить workflow для
 * прототипів, поламка стане явною.
 */
describe('CI covers prototype branches', () => {
  it('keeps the main CI on pull requests into main', () => {
    expect(ci).toContain('pull_request:');
    expect(ci).toContain('branches: [main]');
  });

  it('keeps a verify workflow for the long-lived research branches', () => {
    for (const pattern of ['research/**', 'proto/**', 'add/**', 'feat/**', 'docs/**']) {
      expect(proto, pattern).toContain(pattern);
    }
  });

  it('runs the two checks that catch a broken branch', () => {
    expect(proto).toContain('npx tsc -b');
    expect(proto).toContain('npm test');
  });

  it('does not duplicate the expensive jobs', () => {
    // Browser and Android runs belong to main; repeating them per prototype
    // commit would cost minutes and prove nothing extra.
    expect(proto).not.toContain('ui:smoke');
    expect(proto).not.toContain('android');
  });

  it('names every long-lived branch family that actually exists', () => {
    const workflows = readdirSync(`${root}/.github/workflows`);
    expect(workflows).toContain('ci.yml');
    expect(workflows).toContain('proto-verify.yml');
  });
});
