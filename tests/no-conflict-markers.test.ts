import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * У репозиторії не має бути маркерів конфлікту злиття.
 *
 * 2026-12-02 `main` поїхав у червоне саме так: у `src/main.ts` потрапили три
 * маркери, і `npm run build` упав із `TS1185: Merge conflict marker encountered`.
 * Ніщо в наборі тестів цього не ловило — тести компілюють те, що встигло
 * скомпілюватися, а зламаний файл просто не доходить до них.
 *
 * Маркери тут збираються з частин, щоб цей файл не знаходив сам себе.
 */

const root = fileURLToPath(new URL('..', import.meta.url));

const MARKER_START = '<'.repeat(7);
const MARKER_MIDDLE = '='.repeat(7);
const MARKER_END = '>'.repeat(7);

const SCANNED_EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs', '.json', '.md', '.html', '.css', '.yml', '.yaml'];

function collect(directory: string, found: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
    const full = `${directory}/${entry}`;
    if (statSync(full).isDirectory()) {
      collect(full, found);
    } else if (SCANNED_EXTENSIONS.some((extension) => entry.endsWith(extension))) {
      found.push(full);
    }
  }
  return found;
}

describe('чистота робочого дерева', () => {
  const files = [...collect(`${root}/src`), ...collect(`${root}/tests`), ...collect(`${root}/docs`)];

  it('перевіряє достатньо файлів, щоб перевірка мала сенс', () => {
    expect(files.length).toBeGreaterThan(40);
  });

  it('не містить маркерів конфлікту злиття', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        const trimmed = line.trimStart();
        const isStart = trimmed.startsWith(MARKER_START);
        const isEnd = trimmed.startsWith(MARKER_END);
        const isMiddle = trimmed === MARKER_MIDDLE;
        if (isStart || isEnd || isMiddle) {
          offenders.push(`${file.replace(root, '')}:${index + 1}: ${trimmed.slice(0, 40)}`);
        }
      });
    }
    expect(offenders, `маркери конфлікту:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('не містить маркерів і в кореневих файлах', () => {
    for (const name of ['package.json', 'index.html', 'README.md', 'tsconfig.json']) {
      const text = readFileSync(`${root}/${name}`, 'utf8');
      expect(text.includes(MARKER_START), name).toBe(false);
      expect(text.includes(MARKER_END), name).toBe(false);
    }
  });
});
