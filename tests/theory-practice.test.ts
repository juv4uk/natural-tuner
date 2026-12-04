import { describe, expect, it } from 'vitest';
import {
  THEORY_PRACTICE_CASES,
  summariseHypothesis,
  theoryKindMatchesSupport,
  verdictFor,
} from '../src/data/theory-practice-cases';

/**
 * Гіпотезу сформульовано після макаму. Тут вона перевіряється на трьох випадках —
 * і не витримує узагальнення.
 */
describe('гіпотеза «теорії розходяться сильніше за практику»', () => {
  it('у макамі підтверджується: 36 ¢ проти 25 ¢', () => {
    const maqam = THEORY_PRACTICE_CASES.find((entry) => entry.id === 'maqam-rast')!;
    expect(verdictFor(maqam)).toBe('theory-differs-more');
    expect(maqam.theorySpreadCents).toBeGreaterThan(maqam.practiceSpreadCents);
  });

  it('у дзвонах Цзен ЗАПЕРЕЧУЄТЬСЯ: практика гуляє на 280 ¢ проти 100 ¢ у написах', () => {
    const bells = THEORY_PRACTICE_CASES.find((entry) => entry.id === 'zeng-bells')!;
    expect(verdictFor(bells)).toBe('practice-differs-more');
    expect(bells.practiceSpreadCents).toBeGreaterThan(bells.theorySpreadCents);
  });

  it('у гамелані нема з чим порівнювати: числова теорія одна', () => {
    const gamelan = THEORY_PRACTICE_CASES.find((entry) => entry.id === 'gamelan-slendro')!;
    expect(verdictFor(gamelan)).toBe('no-theory-to-compare');
  });

  it('гіпотеза НЕ є універсальною', () => {
    const summary = summariseHypothesis();
    expect(summary.supported).toBe(1);
    expect(summary.refuted).toBe(1);
    expect(summary.notComparable).toBe(1);
    expect(summary.notQuantified).toBe(1);
    expect(summary.universal).toBe(false);
  });

  it('у шруті теорія розходиться на 43 ¢, але практику не подано одним числом', () => {
    const shruti = THEORY_PRACTICE_CASES.find((entry) => entry.id === 'shruti-22')!;
    expect(shruti.theorySpreadCents).toBeCloseTo(42.82, 2);
    expect(shruti.practiceSpreadCents).toBeUndefined();
    expect(verdictFor(shruti)).toBe('practice-not-quantified');
  });
});

describe('від чого залежить, чи спрацює гіпотеза', () => {
  it('спрацьовує там, де теорія — нотаційна конвенція', () => {
    const maqam = THEORY_PRACTICE_CASES.find((entry) => entry.id === 'maqam-rast')!;
    expect(theoryKindMatchesSupport(maqam)).toBe(true);
  });

  it('не спрацьовує там, де теорія висічена на інструменті', () => {
    const bells = THEORY_PRACTICE_CASES.find((entry) => entry.id === 'zeng-bells')!;
    expect(theoryKindMatchesSupport(bells)).toBe(false);
  });

  it('кожен випадок має джерело — інакше число нічим не тримається', () => {
    for (const entry of THEORY_PRACTICE_CASES) {
      expect(entry.source.length).toBeGreaterThan(10);
    }
  });

  it('жоден випадок не має від’ємного розкиду', () => {
    for (const entry of THEORY_PRACTICE_CASES) {
      expect(entry.theorySpreadCents).toBeGreaterThanOrEqual(0);
      if (entry.practiceSpreadCents !== undefined) {
        expect(entry.practiceSpreadCents).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('межі самого тесту', () => {
  it('чотири випадки — це все ще не вибірка', () => {
    expect(THEORY_PRACTICE_CASES).toHaveLength(4);
  });

  it('порожній список не дає «універсальної» гіпотези', () => {
    const summary = summariseHypothesis([]);
    expect(summary.universal).toBe(false);
  });
});
