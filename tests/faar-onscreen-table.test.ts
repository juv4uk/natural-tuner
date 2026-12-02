import { describe, expect, it } from 'vitest';
import { buildProfile } from '../src/core/scale';
import { profileDefinitions } from '../src/data/profiles';

/**
 * Таблиця, яку видно **на екрані** відео FaaR, і таблиця в цьому репозиторії.
 *
 * `docs/FAAR_VIDEO_ANALYSIS.md` довго тримав застереження: дванадцять відношень
 * відомі з усної транскрипції та з CSV, але **не з кадру**, тому не можна було
 * твердити, що саме це показано на екрані. Кадр отримано (публічний
 * `maxresdefault` відео `NFxDcsCMMnM`, збережений у
 * `docs/screenshots/faar/01-ratio-table-and-spectrum.jpg`), і цей тест фіксує
 * відповідність: усе, що видно в правій колонці кадру, збігається з профілем
 * `a-chromatic-5-limit` один до одного.
 *
 * Значення нижче — **транскрипція кадру**, а не витяг із коду. Якщо хтось
 * колись змінить профіль, тест скаже, що дані розійшлися з джерелом.
 */

/** Рядки, прочитані з кадру: назва ступеня і дріб. */
const ON_SCREEN: ReadonlyArray<{ label: string; numerator: number; denominator: number }> = [
  { label: 'Perfect unison', numerator: 1, denominator: 1 },
  { label: 'Minor second', numerator: 25, denominator: 24 },
  { label: 'Major second', numerator: 9, denominator: 8 },
  { label: 'Minor third', numerator: 6, denominator: 5 },
  { label: 'Major third', numerator: 5, denominator: 4 },
  { label: 'Perfect fourth', numerator: 4, denominator: 3 },
  { label: 'Augmented fourth', numerator: 45, denominator: 32 },
  { label: 'Perfect fifth', numerator: 3, denominator: 2 },
  { label: 'Minor sixth', numerator: 8, denominator: 5 },
  { label: 'Major sixth', numerator: 5, denominator: 3 },
  { label: 'Minor seventh', numerator: 9, denominator: 5 },
  { label: 'Major seventh', numerator: 15, denominator: 8 },
  { label: 'Perfect octave', numerator: 2, denominator: 1 },
];

/** Числа в нижньому рядку кадру під позначкою A: 27, 54, 108 … */
const ON_SCREEN_A_ROW_HZ = [27, 54, 108, 216, 432, 864, 1728, 3456];

/** Числа під позначкою A♯: 28.125, 56.25 … */
const ON_SCREEN_A_SHARP_ROW_HZ = [28.125, 56.25, 112.5, 225, 450, 900, 1800, 3600];

const profile = buildProfile(
  profileDefinitions.find((definition) => definition.id === 'a-chromatic-5-limit')!,
  432,
);

describe('таблиця з кадру відео', () => {
  it('має тринадцять рядків — дванадцять позицій плюс октава', () => {
    expect(ON_SCREEN).toHaveLength(13);
  });

  it('збігається з профілем репозиторію один до одного', () => {
    const repository = profile.notes.map((note) => note.ratio);
    expect(repository).toEqual(ON_SCREEN.map(({ numerator, denominator }) => ({ numerator, denominator })));
  });

  it('починається з 1/1 і закінчується 2/1', () => {
    expect(ON_SCREEN[0]).toMatchObject({ numerator: 1, denominator: 1 });
    expect(ON_SCREEN[ON_SCREEN.length - 1]).toMatchObject({ numerator: 2, denominator: 1 });
  });

  it('ряд A з кадру — це 27 Гц, помножене на степені двійки', () => {
    // 27 × 2⁴ = 432 — тобто опора A4 = 432 Гц видно прямо на екрані.
    expect(ON_SCREEN_A_ROW_HZ).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((power) => 27 * 2 ** power));
    expect(ON_SCREEN_A_ROW_HZ[4]).toBe(432);
  });

  it('ряд A♯ з кадру — це 27 × 25/24, помножене на степені двійки', () => {
    const expected = [0, 1, 2, 3, 4, 5, 6, 7].map((power) => 27 * (25 / 24) * 2 ** power);
    expected.forEach((value, index) => {
      expect(ON_SCREEN_A_SHARP_ROW_HZ[index]!).toBeCloseTo(value, 6);
    });
    // 450 Гц на екрані — це та сама величина, яку називає усна транскрипція:
    // 432 × 25/24 = 450.
    expect(ON_SCREEN_A_SHARP_ROW_HZ[4]).toBe(450);
  });

  it('кожен крок між сусідніми позиціями — один із чотирьох інтервалів', () => {
    // Кадр показує саме цей набір; кроки — похідна, і вона стала.
    const steps = new Set<number>();
    for (let index = 1; index < ON_SCREEN.length; index += 1) {
      const a = ON_SCREEN[index]!;
      const b = ON_SCREEN[index - 1]!;
      const cents = 1200 * Math.log2((a.numerator / a.denominator) / (b.numerator / b.denominator));
      steps.add(Math.round(cents * 10) / 10);
    }
    expect([...steps].sort((x, y) => x - y)).toEqual([70.7, 92.2, 111.7, 133.2]);
  });

  it('не є дванадцятьма рівними півтонами', () => {
    // Рівномірна гама дала б 100 ¢ на кожному кроці. Це головне, що варто
    // показати: набір із кадру — не 12-TET.
    const equal = ON_SCREEN.every((entry, index) => {
      if (index === 0) return true;
      const previous = ON_SCREEN[index - 1]!;
      const cents = 1200 * Math.log2((entry.numerator / entry.denominator) / (previous.numerator / previous.denominator));
      return Math.abs(cents - 100) < 0.5;
    });
    expect(equal).toBe(false);
  });
});
