import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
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

describe('the thumb-hole decision is recorded, not remembered', () => {
  it('keeps a document that answers whether to drill', () => {
    const doc = readFileSync(resolve(process.cwd(), 'docs/BANSAX_THUMB_HOLES_RESEARCH.md'), 'utf8');
    // The owner's rule: a hole must buy simplicity. The document exists so the
    // answer can be re-checked rather than re-argued from memory.
    expect(doc).toContain('не свердлити');
    expect(doc).toContain('Ксафун');
    expect(doc).toContain('Ксафун');
    expect(doc).toContain('19,02');
  });

  it('does not repeat the flute claim that half the length gives the octave', () => {
    // That claim was in the passport and is false for a stopped pipe: at L/2 the
    // first and second modes carry equal pressure, so the hole spoils both.
    const doc = readFileSync(resolve(process.cwd(), 'docs/BANSAX_THUMB_HOLES_RESEARCH.md'), 'utf8');
    expect(doc).toContain('флейтовий факт');
    expect(doc).toContain('0,707');
  });

  it('links the passport to the decision', () => {
    const passport = readFileSync(resolve(process.cwd(), 'docs/BANSAX.md'), 'utf8');
    expect(passport).toContain('BANSAX_THUMB_HOLES_RESEARCH.md');
  });
});

describe('one question, one canonical answer', () => {
  /**
   * Three agents independently wrote about rear thumb holes on the same day and
   * each wrote its own document. All three agreed, so nothing was wrong — but a
   * reader had three places to look and no way to know which one counted.
   *
   * This guard does not forbid sources; it forbids a *fourth* unmarked document
   * on the same question. A new document must either point at the canonical one
   * or become it deliberately.
   */
  const CANONICAL = 'docs/BANSAX_THUMB_HOLES_RESEARCH.md';

  it('has exactly one unmarked document about rear thumb holes', () => {
    const docs = readdirSync(resolve(process.cwd(), 'docs')).filter((name) => name.endsWith('.md'));
    const about = docs.filter((name) => /thumb|пальц/i.test(name));
    expect(about.length).toBeGreaterThan(0);

    const unmarked = about.filter((name) => {
      const body = readFileSync(resolve(process.cwd(), 'docs', name), 'utf8');
      return !body.includes('Канонічне рішення') && `docs/${name}` !== CANONICAL;
    });
    expect(unmarked, `mark these as sources or point them at ${CANONICAL}`).toEqual([]);
  });

  it('sends every source document to the canonical one', () => {
    for (const name of readdirSync(resolve(process.cwd(), 'docs'))) {
      if (!/thumb|пальц/i.test(name) || !name.endsWith('.md')) continue;
      const body = readFileSync(resolve(process.cwd(), 'docs', name), 'utf8');
      if (`docs/${name}` === CANONICAL) continue;
      expect(body, name).toContain('BANSAX_THUMB_HOLES_RESEARCH.md');
    }
  });

  it('keeps the same verdict in every one of them', () => {
    for (const name of readdirSync(resolve(process.cwd(), 'docs'))) {
      if (!/thumb|пальц/i.test(name) || !name.endsWith('.md')) continue;
      const body = readFileSync(resolve(process.cwd(), 'docs', name), 'utf8');
      expect(/не свердлити|нуль задніх отворів|не свердлимо/i.test(body), name).toBe(true);
    }
  });
});
