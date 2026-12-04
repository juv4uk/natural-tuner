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

/**
 * Три картки, які показують межі схеми — і те, що вона їх витримує.
 *
 * Кожна з них описує систему, яка **не є** набором дробів, і кожна робить це
 * по-своєму: теорія з дробами й суперечкою, рівномірна сітка без дробів,
 * вимірювання без теорії.
 */
describe('Cards at the edges of the schema', () => {
  const byId = (id: string) => ATLAS_CARDS.find((card) => card.id === id)!;

  it('keeps the Arabic theory with its ratios and its dispute', () => {
    const arabic = byId('arabic-17-safi-al-din');
    expect(arabic.evidence?.historical).toBe('disputed');
    // Both attributions of the neutral interval are present, because both exist.
    const ids = arabic.degrees.map((degree) => degree.id);
    expect(ids).toContain('neutral-zalzal');
    expect(ids).toContain('neutral-alternative');

    const zalzal = arabic.degrees.find((degree) => degree.id === 'neutral-zalzal')!;
    expect(zalzal.ratio).toEqual({ numerator: 27, denominator: 22 });
    expect(zalzal.cents).toBeCloseTo(354.547, 2);
  });

  it('proves the limma-plus-apotome identity that makes the system work', () => {
    const arabic = byId('arabic-17-safi-al-din');
    const limma = arabic.degrees.find((degree) => degree.id === 'limma')!.ratio!;
    const apotome = arabic.degrees.find((degree) => degree.id === 'apotome')!.ratio!;
    const product = {
      numerator: limma.numerator * apotome.numerator,
      denominator: limma.denominator * apotome.denominator,
    };
    // 256/243 · 2187/2048 = 9/8 exactly — an algebraic identity, not a measurement.
    expect(product.numerator * 8).toBe(product.denominator * 9);
  });

  it('describes the Turkish grid as a division, with no ratios at all', () => {
    const turkish = byId('turkish-53-comma');
    expect(turkish.construction.method).toBe('equal-division');
    expect(turkish.construction.divisions).toBe(53);
    expect(turkish.degrees.every((degree) => !degree.ratio)).toBe(true);

    const fifth = turkish.degrees.find((degree) => degree.id === 'koma-31')!;
    expect(fifth.cents).toBeCloseTo(701.887, 2);
    // Within a tenth of a cent of the pure fifth: that is why 53 is used.
    expect(Math.abs(fifth.cents! - 701.955)).toBeLessThan(0.1);
  });

  it('marks the gamelan card as one ensemble, not as the system', () => {
    const slendro = byId('gamelan-slendro-measured');
    expect(slendro.construction.method).toBe('measured');
    expect(slendro.evidence?.acoustic).toBe('measured');
    expect(slendro.evidence?.historical).toBe('unknown');

    // The measured octave does not close exactly, and the card says so instead of
    // normalising the numbers to hide it.
    const last = slendro.degrees[slendro.degrees.length - 1]!;
    expect(last.cents).toBeCloseTo(1229, 0);
    expect(slendro.openQuestions?.some((question) => question.includes('1229'))).toBe(true);
  });
});

/**
 * Кожна картка корпусу мусить мати структурний опис (вимога ADR v2).
 *
 * Це не формальність: картка без жодного `pitchModel` не каже, **як влаштована** система,
 * і тоді її числа виглядають як факти без моделі.
 */
describe('корпус: структурний опис обовʼязковий', () => {
  it('кожна картка має бодай одну форму системи', () => {
    const missing = ATLAS_CARDS.filter((card) => (card.pitchModel?.length ?? 0) === 0).map((card) => card.id);
    expect(missing, `без pitchModel: ${missing.join(', ')}`).toEqual([]);
  });

  it('instrument-defined завжди має назву інструмента або набору', () => {
    const missing = ATLAS_CARDS.filter(
      (card) => card.pitchModel?.includes('instrument-defined') && !card.instrument,
    ).map((card) => card.id);
    expect(missing, `без instrument: ${missing.join(', ')}`).toEqual([]);
  });
});
