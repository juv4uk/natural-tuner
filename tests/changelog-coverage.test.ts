import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const changelog = readFileSync(`${root}/CHANGELOG.md`, 'utf8');

/**
 * Релізні нотатки мусять згадувати те, що справді змінилось для користувача.
 *
 * Це не «перевірка на текст»: вона читає **історію комітів** і зіставляє її з
 * тим, що записано в CHANGELOG. Саме так знайшлося, що три виправлення —
 * падіння на старих Android WebView, посилання на 404 і сторінка з `undefined` —
 * у нотатках були відсутні.
 *
 * Перевірка навмисно м'яка: вона не вимагає згадати **кожен** коміт (дослідницькі
 * й рефакторингові в нотатки не входять), але вимагає, щоб кожне виправлення
 * з префіксом `fix(android)`, `fix(pages)` або `fix(experiments)` було
 * представлене хоч одним ключовим словом.
 */
function recentFixes(): string[] {
  try {
    const output = execFileSync('git', ['log', '--format=%s', '-60'], {
      cwd: root,
      encoding: 'utf8',
    });
    return output.split('\n').filter((line) => line.startsWith('fix('));
  } catch {
    return [];
  }
}

describe('Changelog coverage', () => {
  it('has a section for the version in package.json', () => {
    const version = JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).version as string;
    expect(changelog).toContain(`## ${version} —`);
  });

  /** Нотатки поточної версії, а не весь файл: старі секції не рахуються. */
  function currentSection(): string {
    const version = JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).version as string;
    const start = changelog.indexOf(`## ${version} —`);
    if (start === -1) return '';
    const next = changelog.indexOf('\n## ', start + 1);
    return next === -1 ? changelog.slice(start) : changelog.slice(start, next);
  }

  it('mentions the Android compatibility fix, which users hit on old devices', () => {
    // Без цього застосунок падає на старті, і користувач не знатиме, чому.
    expect(currentSection().toLowerCase()).toContain('array.prototype.at');
  });

  it('mentions the broken documentation links, which users clicked', () => {
    expect(currentSection()).toContain('404');
  });

  it('mentions the release check, which is how those defects were found', () => {
    expect(currentSection()).toContain('release:check');
  });

  it('names every fix that touches what a user sees', () => {
    const fixes = recentFixes();
    const userFacing = fixes.filter((subject) =>
      /^fix\((android|pages|experiments)\)/.test(subject),
    );
    if (userFacing.length === 0) return; // історію може не бути в архіві збірки

    // Кожна така гілка мусить лишити слід у нотатках — не дослівно, а по суті.
    const keywords: Record<string, string[]> = {
      android: ['android', 'webview', 'сумісність'],
      pages: ['404', 'посилання'],
      experiments: ['імпорт', 'досліджень'],
    };
    const missing = userFacing.filter((subject) => {
      const scope = subject.match(/^fix\((\w+)\)/)?.[1] ?? '';
      const words = keywords[scope] ?? [];
      return !words.some((word) => currentSection().toLowerCase().includes(word.toLowerCase()));
    });
    expect(missing).toEqual([]);
  });
});
