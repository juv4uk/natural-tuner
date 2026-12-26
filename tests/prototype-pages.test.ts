import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const pages = readdirSync(`${root}/prototypes`).filter((name) => name.endsWith('.html'));

/**
 * Сторінки-прототипи перевіряються перед релізом.
 *
 * Вони не входять до збірки, тож ні `tsc`, ні `vite` їх не бачать: сторінка
 * може роками лежати зверненою до елемента, якого вже немає, і ніхто цього не
 * помітить, поки хтось не відкриє її в браузері.
 *
 * Тут три перевірки, і кожна ловить свій клас поломки:
 *
 * 1. **Синтаксис** — сторінка взагалі розбирається як скрипт.
 * 2. **Ідентифікатори** — кожен `getElementById('x')` має `id="x"` у тій самій
 *    сторінці. У браузері відсутній елемент дає `null`, і сторінка падає на
 *    першому ж `addEventListener`.
 * 3. **Дані** — сторінка не посилається на файл, якого немає в репозиторії.
 */
describe('Prototype pages', () => {
  it('has pages to check at all', () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it('references only element ids that exist in the same page', () => {
    const offenders: string[] = [];
    for (const name of pages) {
      const html = readFileSync(`${root}/prototypes/${name}`, 'utf8');
      const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]!));
      const refs = [...html.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((match) => match[1]!);
      for (const ref of refs) {
        if (!ids.has(ref)) offenders.push(`${name}: #${ref}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('parses as a script, so a syntax error cannot ship', () => {
    const offenders: string[] = [];
    for (const name of pages) {
      const html = readFileSync(`${root}/prototypes/${name}`, 'utf8');
      const bodies = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
      for (const body of bodies) {
        try {
          // Розбір без виконання: досить, щоб синтаксис був валідним.
          new Function(body[1]!);
        } catch (error) {
          offenders.push(`${name}: ${(error as Error).message}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('does not point at files that are missing from the repository', () => {
    const offenders: string[] = [];
    for (const name of pages) {
      const html = readFileSync(`${root}/prototypes/${name}`, 'utf8');
      for (const match of html.matchAll(/(?:src|href)="(\.\.?\/[^"]+)"/g)) {
        const target = match[1]!;
        try {
          readFileSync(`${root}/prototypes/${target}`);
        } catch {
          offenders.push(`${name}: ${target}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

/**
 * Збірка не мусить попереджати про неіснуючі експорти.
 *
 * `vite build` у режимі pages збирає й сторінки з `experiments/`, і попередження
 * «X is not exported by Y» означає, що в бандл потрапив `undefined` замість
 * функції. Сторінка при цьому збирається успішно — і падає в браузері.
 *
 * Саме так і було: `experiments/sound-views/main.ts` імпортував
 * `analyzeOrnament`, якого вже немає після перейменування на
 * `analyzeOrnamentTrace`. Імпорт був зайвий — функція не викликалась, — але
 * попередження тонуло серед інших рядків збірки.
 */
describe('Build warnings', () => {
  it('has no import of a name that the module does not export', () => {
    const offenders: string[] = [];
    const files = readdirSync(`${root}/experiments`, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.ts'));

    for (const name of files) {
      const source = readFileSync(`${root}/experiments/${name}`, 'utf8');
      for (const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)) {
        const names = match[1]!
          .split(',')
          .map((part) => part.trim().replace(/^type\s+/, ''))
          .filter((part) => part.length > 0 && !part.startsWith('type '));
        const target = match[2]!;
        if (!target.startsWith('../../src/')) continue;

        const modulePath = `${root}/${target.replace('../../', '')}.ts`;
        let moduleSource: string;
        try {
          moduleSource = readFileSync(modulePath, 'utf8');
        } catch {
          offenders.push(`${name}: немає модуля ${target}`);
          continue;
        }

        // Модуль може бути лише шляхом сумісності: `export * from '...'`.
        // Тоді імена живуть у цілі, і перевіряти треба її.
        const reexport = moduleSource.match(/export \* from '([^']+)'/);
        if (reexport) {
          // resolve від dirname: на Windows file://${base}/ зі зворотними
          // косими рисами давав хибний шлях і хибне «не вдалося розгорнути».
          const resolved = resolve(dirname(modulePath), reexport[1]!);
          try {
            moduleSource = readFileSync(`${resolved}.ts`, 'utf8');
          } catch {
            offenders.push(`${name}: не вдалося розгорнути реекспорт ${target}`);
            continue;
          }
        }

        for (const imported of names) {
          const exported =
            new RegExp(`export\\s+(?:async\\s+)?(?:function|const|class|interface|type|enum)\\s+${imported}\\b`).test(
              moduleSource,
            ) || new RegExp(`export\\s*\\{[^}]*\\b${imported}\\b`).test(moduleSource);
          if (!exported) offenders.push(`${name}: ${imported} з ${target}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
