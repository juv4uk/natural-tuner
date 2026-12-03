import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * «Є service worker» і «працює офлайн» — різні твердження. Збірка розбиває код
 * на чанки; якщо хоч один не потрапив у кеш, сторінка відкриється порожньою
 * саме тоді, коли мережі немає. Тюнером користуються на сцені.
 */
const script = readFileSync(resolve(process.cwd(), 'scripts/offline-smoke.mjs'), 'utf8');

describe('offline smoke contract', () => {
  it('справді вимикає мережу, а не лише читає кеш', () => {
    expect(script).toContain('setOfflineMode(true)');
    expect(script).toContain('reload(');
  });

  it('чекає активації service worker перед перевіркою', () => {
    // Інакше офлайн-перевірка покаже порожню сторінку з вини тесту.
    expect(script).toContain('serviceWorker.ready');
  });

  it('перевіряє всі сторінки застосунку, а не лише головну', () => {
    for (const page of ['raga-practice.html', 'bansax-lab.html', 'bansax-analysis.html']) {
      expect(script, page).toContain(page);
    }
  });

  it('вимагає намальованого циферблата, а не просто завантаженого HTML', () => {
    expect(script).toContain('dial-note-dot');
    expect(script).toContain('process.exit(1)');
  });
});
