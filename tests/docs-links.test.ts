import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Посилання в документації мають вести на файли, які існують.
 *
 * `docs/INDIAN_ORNAMENT_LAB.md` посилався на
 * `docs/INDIAN_BANSURI_HYBRID_RESEARCH.md`, якого не було: документ цитував
 * твердження про виконавську практику, а джерела, на яке спирався, не існувало.
 * Читач не міг ні перевірити цитату, ні зрозуміти, що її треба перевіряти.
 *
 * Тест перевіряє лише локальні посилання: зовнішні адреси не перевіряються,
 * бо мережа в CI не є частиною збірки, а «посилання живе» — це не те саме, що
 * «файл існує».
 */

const root = fileURLToPath(new URL('..', import.meta.url));

function markdownFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = `${directory}/${entry}`;
    if (statSync(full).isDirectory()) {
      found.push(...markdownFiles(full));
    } else if (entry.endsWith('.md')) {
      found.push(full);
    }
  }
  return found;
}

function localLinks(text: string): string[] {
  const links: string[] = [];
  for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = match[1]!.trim();
    if (target.startsWith('http://') || target.startsWith('https://') || target.startsWith('#') || target.startsWith('mailto:')) {
      continue;
    }
    links.push(target.split('#')[0]!);
  }
  return links;
}

describe('посилання в документації', () => {
  const files = markdownFiles(`${root}/docs`);

  it('знаходить документи для перевірки', () => {
    expect(files.length).toBeGreaterThan(8);
  });

  it('не має локальних посилань на неіснуючі файли', () => {
    const broken: string[] = [];
    for (const file of files) {
      const directory = file.slice(0, file.lastIndexOf('/'));
      for (const target of localLinks(readFileSync(file, 'utf8'))) {
        if (target.length === 0) continue;
        try {
          statSync(`${directory}/${target}`);
        } catch {
          broken.push(`${file.replace(root, '')} → ${target}`);
        }
      }
    }
    expect(broken, `биті посилання:\n${broken.join('\n')}`).toEqual([]);
  });

  it('не має посилань на файли поза репозиторієм', () => {
    // Абсолютний шлях у документації неможливо відкрити в чужому клоні.
    const absolute: string[] = [];
    for (const file of files) {
      for (const target of localLinks(readFileSync(file, 'utf8'))) {
        if (target.startsWith('/')) absolute.push(`${file.replace(root, '')} → ${target}`);
      }
    }
    expect(absolute).toEqual([]);
  });
});
