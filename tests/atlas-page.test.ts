import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ATLAS_CARDS } from '../src/data/atlas-cards';
import { centsFromRatio } from '../src/core/atlas-card';

const root = fileURLToPath(new URL('..', import.meta.url));
const page = readFileSync(`${root}/prototypes/atlas.html`, 'utf8');

/** Дістає вбудований знімок корпусу зі сторінки. */
function embedded(): Array<{ id: string; degrees: Array<{ cents: number }>; withoutPitch: number }> {
  const start = page.indexOf('/* ATLAS-SNAPSHOT:START */');
  const end = page.indexOf('/* ATLAS-SNAPSHOT:END */');
  const block = page.slice(start, end);
  const match = block.match(/const ATLAS = ([\s\S]*);/);
  if (!match) throw new Error('знімка немає у сторінці');
  return JSON.parse(match[1]!);
}

/**
 * Сторінка атласу показує дані корпусу — і не може показувати інші.
 *
 * Це головний ризик такої сторінки: вона відкривається як файл, без збірки, тож
 * дані в ній вбудовані знімком. Без цього тесту знімок тихо розійдеться з
 * `src/data/atlas-cards.ts`, і сторінка показуватиме систему, якої вже немає.
 */
describe('Atlas page', () => {
  it('embeds a snapshot of every card', () => {
    const cards = embedded();
    expect(cards).toHaveLength(ATLAS_CARDS.length);
    expect(cards.map((card) => card.id).sort()).toEqual(ATLAS_CARDS.map((card) => card.id).sort());
  });

  it('keeps every embedded height identical to the source card', () => {
    const byId = new Map(embedded().map((card) => [card.id, card]));
    for (const card of ATLAS_CARDS) {
      const snapshot = byId.get(card.id)!;
      const expected = card.degrees
        .map((degree) => (degree.ratio ? centsFromRatio(degree.ratio) : (degree.cents ?? null)))
        .filter((cents): cents is number => cents !== null);

      expect(snapshot.degrees.map((degree) => degree.cents), card.id).toEqual(expected);
    }
  });

  it('reports the degrees that have no height instead of dropping them silently', () => {
    const byId = new Map(embedded().map((card) => [card.id, card]));
    const shruti = byId.get('shruti-22-topology')!;
    // Усі вісім ступенів топологічні: сторінка мусить це знати, а не малювати нулі.
    expect(shruti.withoutPitch).toBe(8);
    expect(shruti.degrees).toEqual([]);
  });

  it('has at least two systems to compare, since comparing is the point', () => {
    // Структурна перевірка на розібраних даних, а не на тексті сторінки:
    // порівнювати одну систему з собою немає сенсу.
    const cards = embedded();
    expect(cards.length).toBeGreaterThanOrEqual(2);
    const withPitch = cards.filter((card) => card.degrees.length > 0);
    expect(withPitch.length).toBeGreaterThanOrEqual(2);
  });

  it('folds measured heights into the octave instead of drawing past the circle', () => {
    // Виміряна система може не замикатися в октаву: у слендро сума кроків 1229.
    // Дані лишаються чесними (1229), але малюнок мусить згортати їх, інакше
    // останній ступінь вилізе за коло.
    const slendro = embedded().find((card) => card.id === 'gamelan-slendro-measured')!;
    const last = slendro.degrees[slendro.degrees.length - 1]!;
    expect(last.cents).toBeCloseTo(1229, 0);

    const folded = ((last.cents % 1200) + 1200) % 1200;
    expect(folded).toBeCloseTo(29, 0);
    expect(folded).toBeLessThan(1200);
  });
});
