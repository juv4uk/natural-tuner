import { describe, expect, it } from 'vitest';
import { ragaProfiles } from '../src/data/ragas';

/**
 * Три інваріанти, яких не перевіряв жоден наявний тест — і які ловлять саме ті
 * помилки, що їх легко внести, редагуючи таблицю раґи.
 *
 * 1. **Порядок.** Основні ступені мусять строго зростати від Sa до Sa′. Якщо
 *    хтось переплутає 27/16 і 5/3 місцями або вставить ступінь не туди, окремі
 *    дроби лишаться правильними, а гама — ні.
 * 2. **Альтернатива — це альтернативне читання тієї самої ноти**, а не інша
 *    нота. Тому вона мусить відстояти від основної на кому (≈21,5 ¢), а не на
 *    півтон.
 * 3. **Схема ступенів мусить відповідати тхату**, названому в описі раґи.
 *    Це ловить найгрубшу помилку: шуддга Ґа замість комал Ґа в Тоді.
 *
 * Жоден із цих тестів не вирішує, який стрій «правильний»: усі три —
 * властивості самих даних, а не музикологічне судження.
 */

const CENTS = (numerator: number, denominator: number): number => 1200 * Math.log2(numerator / denominator);

/** Схема ступенів кожного тхату, як її названо в `description` відповідної раґи. */
const THAT_DEGREES: Record<string, string[]> = {
  // «Калян-тгат: S R G M^ P D N. Єдина змінена нота — тівра Ма.»
  'raga-yaman-5lim': ['S', 'R', 'G', 'M^', 'P', 'D', 'N', "S'"],
  // «Бгайрав-тгат: S r G m P d N.»
  'raga-bhairav-5lim': ['S', 'r', 'G', 'm', 'P', 'd', 'N', "S'"],
  // «Тоді-тгат: S r g M^ P d N.»
  'raga-miyan-ki-todi-5lim': ['S', 'r', 'g', 'M^', 'P', 'd', 'N', "S'"],
};

describe('будова таблиць раґ', () => {
  it('основні ступені строго зростають від Sa до Sa′', () => {
    for (const raga of ragaProfiles) {
      const primary = raga.notes.filter((note) => note.isAlternative !== true);
      const cents = primary.map((note) => CENTS(note.ratio.numerator, note.ratio.denominator));
      expect(cents[0], raga.id).toBe(0);
      expect(cents[cents.length - 1], raga.id).toBeCloseTo(1200, 9);
      for (let index = 1; index < cents.length; index += 1) {
        expect(cents[index]!, `${raga.id}: ${primary[index - 1]!.label} → ${primary[index]!.label}`)
          .toBeGreaterThan(cents[index - 1]!);
      }
    }
  });

  it('кожна альтернатива відстоїть від основної ноти на кому, а не на півтон', () => {
    for (const raga of ragaProfiles) {
      const alternatives = raga.notes.filter((note) => note.isAlternative === true);
      for (const alternative of alternatives) {
        // Основна нота тієї самої позиції — перша з таким самим `degree`,
        // яка не є альтернативою.
        const primary = raga.notes.find(
          (note) => note.degree === alternative.degree && note.isAlternative !== true,
        );
        expect(primary, `${raga.id}/${alternative.id}: немає основної ноти`).toBeDefined();
        const distance = Math.abs(
          CENTS(alternative.ratio.numerator, alternative.ratio.denominator) -
            CENTS(primary!.ratio.numerator, primary!.ratio.denominator),
        );
        // Кома 81/80 ≈ 21,5 ¢. Допускаємо невеликий запас, але не півтон.
        expect(distance, `${raga.id}/${alternative.id}`).toBeGreaterThan(15);
        expect(distance, `${raga.id}/${alternative.id}`).toBeLessThan(30);
      }
    }
  });

  it('схема ступенів збігається з тхатом, названим в описі', () => {
    for (const raga of ragaProfiles) {
      const expected = THAT_DEGREES[raga.id];
      expect(expected, `${raga.id}: тхат не зафіксовано в тесті`).toBeDefined();
      const actual = raga.notes
        .filter((note) => note.isAlternative !== true)
        .map((note) => note.degree);
      expect(actual, raga.id).toEqual(expected);
    }
  });

  it('кожна раґа має рівно одну тоніку і рівно одну октаву', () => {
    for (const raga of ragaProfiles) {
      const primary = raga.notes.filter((note) => note.isAlternative !== true);
      expect(primary.filter((note) => note.degree === 'S').length, raga.id).toBe(1);
      expect(primary.filter((note) => note.degree === "S'").length, raga.id).toBe(1);
    }
  });
});
