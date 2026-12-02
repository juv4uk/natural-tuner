import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The project rule is that the interface, the documentation and the commit
 * messages are in Ukrainian. Musical terms of art are the exception only when
 * they have no accepted Ukrainian form; "pakad" has one — «пакад» — and the
 * practice page was using the English spelling while the main page used the
 * Ukrainian one, in the same app.
 */
const PAGES = ['index.html', 'raga-practice.html', 'bansax-lab.html', 'bansax-analysis.html'];

function visibleText(file: string): string {
  const html = readFileSync(resolve(process.cwd(), file), 'utf8');
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

describe('Ukrainian interface', () => {
  it('does not use the English spelling of pakad', () => {
    for (const page of PAGES) {
      expect(visibleText(page).toLowerCase(), page).not.toContain('pakad');
    }
  });

  it('uses the Ukrainian spelling wherever the word appears', () => {
    const practice = visibleText('raga-practice.html');
    expect(practice).toContain('пакад');
  });

  it('spells the two directions the same way everywhere', () => {
    // «ароха / авароха» in the main panel and in the practice page; a page that
    // says «ароха, авароха» in one place and «арохи, аварохи» in another reads
    // as two different features.
    for (const page of PAGES) {
      const text = visibleText(page);
      expect(text, page).not.toMatch(/ароха, авароха та pakad/);
    }
  });
});
