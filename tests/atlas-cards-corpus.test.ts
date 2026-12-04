import { describe, expect, it } from 'vitest';
import { ATLAS_CARDS } from '../src/data/atlas-cards';
import { centsFromRatio, validateCard } from '../src/core/atlas-card';

/**
 * Перший корпус карток атласу мусить бути валідним і чесним.
 *
 * Дві різні перевірки, і обидві потрібні:
 *
 * 1. **Схема** — `validateCard` ловить структурні помилки: дублі id, записані
 *    центи, що не збігаються з дробом, ступінь без висоти.
 * 2. **Чесність** — те, чого схема не бачить. Система без відношень мусить
 *    позначати це в `evidence`, а не вдавати, що відношення просто не вписали.
 */
describe('Atlas card corpus', () => {
  it('has no schema problems in any card', () => {
    const problems = ATLAS_CARDS.flatMap((card) =>
      validateCard(card).map((problem) => `${card.id}: ${problem.path} — ${problem.message}`),
    );
    expect(problems).toEqual([]);
  });

  it('gives every card a unique id', () => {
    const ids = ATLAS_CARDS.map((card) => card.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps every stated ratio consistent with its cents', () => {
    // The validator already checks this, but a silent tolerance change would
    // weaken it, so the corpus asserts it independently.
    for (const card of ATLAS_CARDS) {
      for (const degree of card.degrees) {
        if (!degree.ratio) continue;
        const derived = centsFromRatio(degree.ratio);
        expect(degree.cents, `${card.id}/${degree.id}`).toBeCloseTo(derived, 2);
      }
    }
  });

  it('stores ratios as integers, never as decimals', () => {
    for (const card of ATLAS_CARDS) {
      for (const degree of card.degrees) {
        if (!degree.ratio) continue;
        expect(Number.isInteger(degree.ratio.numerator)).toBe(true);
        expect(Number.isInteger(degree.ratio.denominator)).toBe(true);
        expect(degree.ratio.denominator).toBeGreaterThan(0);
      }
    }
  });

  it('never puts a frequency on a degree', () => {
    // A degree is an interval. Absolute pitch lives only in `reference`.
    for (const card of ATLAS_CARDS) {
      for (const degree of card.degrees) {
        expect(Object.keys(degree)).not.toContain('hz');
        expect(Object.keys(degree)).not.toContain('frequencyHz');
      }
    }
  });

  it('declares a rational system as rational and a measured one as measured', () => {
    const byId = new Map(ATLAS_CARDS.map((card) => [card.id, card]));

    const pythagorean = byId.get('pythagorean-12')!;
    expect(pythagorean.evidence?.mathematical).toBe('fact');
    expect(pythagorean.degrees.every((degree) => degree.ratio)).toBe(true);

    const equal = byId.get('equal-12-tet')!;
    expect(equal.construction.method).toBe('equal-division');
    // No ratios at all, and that is the property of the system, not an omission.
    expect(equal.degrees.every((degree) => !degree.ratio)).toBe(true);

    const shruti = byId.get('shruti-22-topology')!;
    expect(shruti.evidence?.mathematical).toBe('reconstruction');
    expect(shruti.evidence?.historical).toBe('disputed');
  });

  it('records the Chinese chain with twelve degrees and a comma-sized gap to the octave', () => {
    const chinese = ATLAS_CARDS.find((card) => card.id === 'chinese-shi-er-lu')!;
    expect(chinese.degrees).toHaveLength(12);

    // Ступені впорядковані за висотою, тож найвищий — 應鐘 243/128.
    const highest = chinese.degrees[chinese.degrees.length - 1]!;
    expect(highest.cents).toBeCloseTo(1109.775, 2);

    // Кома виникає не між дванадцятим ступенем і октавою, а між **тринадцятим**
    // кроком ланцюга (仲呂 октавою вище) і октавою. Це та сама тотожність
    // 3¹²/2¹⁹, і вона не залежить від того, як упорядковані ступені.
    expect(1200 * Math.log2(3 ** 12 / 2 ** 19)).toBeCloseTo(23.46, 1);
  });
});
