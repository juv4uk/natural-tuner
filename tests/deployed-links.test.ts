import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Посилання, які працюють у репозиторії й ламаються на опублікованому сайті.
 *
 * Застосунок живе на `https://<user>.github.io/natural-tuner/`, а каталог `docs/`
 * у зібраний сайт **не потрапляє**. Тому посилання на `docs/*.md`:
 *
 * - відносне (`./docs/x.md`) веде на `/natural-tuner/docs/x.md` — 404;
 * - через `%BASE_URL%` веде туди ж — 404;
 * - абсолютний URL на GitHub працює завжди.
 *
 * Саме так і було: користувач натискав «докладніше» і отримував 404.
 */
describe('Links in the deployed app', () => {
  const pages = [
    'index.html',
    'bansax-lab.html',
    'raga-practice.html',
    ...readdirSync(`${root}/prototypes`)
      .filter((name) => name.endsWith('.html'))
      .map((name) => `prototypes/${name}`),
  ];

  it('never points at a docs file that is not shipped with the site', () => {
    const offenders: string[] = [];
    for (const page of pages) {
      const html = readFileSync(`${root}/${page}`, 'utf8');
      for (const match of html.matchAll(/href="([^"]*docs\/[^"]+\.md)"/g)) {
        const href = match[1]!;
        if (!href.startsWith('https://github.com/')) {
          offenders.push(`${page}: ${href}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps at least one documentation link working, so the fix is not deletion', () => {
    // Видалити посилання — теж спосіб зробити тест зеленим, але тоді користувач
    // втрачає документацію. Тому перевіряємо, що вона лишилась і веде на GitHub.
    const html = readFileSync(`${root}/index.html`, 'utf8');
    const links = [...html.matchAll(/href="(https:\/\/github\.com\/[^"]*docs\/[^"]+\.md)"/g)];
    expect(links.length).toBeGreaterThan(0);
  });
});
