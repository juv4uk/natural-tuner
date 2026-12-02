import { describe, expect, it } from 'vitest';
import { indianProfileDefinitions, type ProfileDefinition } from '../src/data/indian';

/**
 * Головне твердження реконструкції 22 шруті перевіряється не трьома прикладами,
 * а **всім набором**: якщо впорядкувати всі позиції за висотою, кожен проміжок
 * між сусідніми мусить бути одним із трьох кроків — 256/243 (90,2 ¢),
 * 25/24 (70,7 ¢) або 81/80 (21,5 ¢).
 *
 * Це і є зміст фрази «22 шруті — не 22 рівні щаблі»: рівні щаблі дали б
 * 1200/22 ≈ 54,5 ¢ кожен. Наявний тест перевіряв три конкретні пари; цей
 * перевіряє всі двадцять два проміжки, тому ловить і зайву позицію, і зниклу.
 *
 * Одна позиція — тринадцята — подана двома значеннями (729/512 і 64/45), бо
 * джерела розходяться. Різниця між ними — схизма, 1,95 ¢. Тому в наборі
 * двадцять три записи на двадцять дві позиції, і саме там один проміжок
 * розщеплений на 19,55 + 1,95. Тест вимагає, щоб таке розщеплення було **рівно
 * одне**: два означали б дві суперечливі позиції, а не одну.
 */

const SHRUTI = indianProfileDefinitions.find(
  (definition): definition is ProfileDefinition => definition.id === 'indian-22-shruti',
)!;

const centsOf = (ratio: { numerator: number; denominator: number }): number =>
  1200 * Math.log2(ratio.numerator / ratio.denominator);

const STEPS = {
  '256/243': 90.22,
  '25/24': 70.67,
  '81/80': 21.51,
} as const;

function sortedCents(): number[] {
  return SHRUTI.notes
    .filter((note) => note.id !== 'sa-octave')
    .map((note) => centsOf(note.ratio))
    .sort((a, b) => a - b);
}

function gaps(): number[] {
  const values = sortedCents();
  return values.slice(1).map((value, index) => value - values[index]!);
}

describe('реконструкція 22 шруті як набір', () => {
  it('має 22 позиції, з яких одна подана двома значеннями', () => {
    // 23 записи мінус октава = 22 позиції плюс одне альтернативне значення.
    expect(SHRUTI.notes.filter((note) => note.id !== 'sa-octave')).toHaveLength(23);
  });

  it('починається з Sa = 1/1 і закінчується перед октавою', () => {
    const values = sortedCents();
    expect(values[0]).toBeCloseTo(0, 9);
    expect(values[values.length - 1]).toBeLessThan(1200);
  });

  it('кожен проміжок між сусідніми позиціями — один із трьох кроків', () => {
    const allowed = Object.values(STEPS);
    const schisma = 1.95;
    const split = 19.55;
    let schismasSeen = 0;

    for (const [index, gap] of gaps().entries()) {
      if (Math.abs(gap - schisma) < 0.1) {
        schismasSeen += 1;
        continue;
      }
      if (Math.abs(gap - split) < 0.1) {
        // 19,55 ¢ — це кома мінус схизма: половина розщепленої позиції.
        continue;
      }
      const matched = allowed.some((step) => Math.abs(gap - step) < 0.1);
      expect(matched, `проміжок №${index + 1} = ${gap.toFixed(2)} ¢ не є кроком реконструкції`).toBe(true);
    }

    expect(schismasSeen, 'схизма мусить розщеплювати рівно одну позицію').toBe(1);
  });

  it('не має проміжку, більшого за найбільший крок', () => {
    // Проміжок понад 90,3 ¢ означав би пропущену позицію.
    for (const [index, gap] of gaps().entries()) {
      expect(gap, `проміжок №${index + 1}`).toBeLessThan(90.3);
    }
  });

  it('не має двох однакових позицій', () => {
    const values = sortedCents();
    for (let index = 1; index < values.length; index += 1) {
      // Дозволене єдине виключення — суперечлива позиція 13, де різниця 1,95 ¢.
      const distance = values[index]! - values[index - 1]!;
      expect(distance, `позиції ${index} і ${index + 1} збігаються`).toBeGreaterThan(1);
    }
  });

  it('жоден проміжок не дорівнює рівномірному 1200/22', () => {
    // Рівномірна двадцятидвохступенева гама дала б ≈54,5 ¢ на крок. Це саме те,
    // чим 22 шруті не є, — і тепер це перевірено числом, а не фразою в документі.
    const equal = 1200 / 22;
    for (const gap of gaps()) {
      expect(Math.abs(gap - equal)).toBeGreaterThan(5);
    }
  });
});
