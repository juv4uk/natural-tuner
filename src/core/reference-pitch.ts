/**
 * Що означає вибір опорної частоти A4.
 *
 * ## Головне, що варто сказати користувачеві
 *
 * Вибір A4 — це **калібрування, а не стрій**. Усі інтервали в застосунку —
 * відношення, і від опори вони не залежать: квінта 3/2 лишається 3/2 при 415,
 * 432, 440 і 442. Змінюється лише те, на якій абсолютній висоті ці інтервали
 * лежать.
 *
 * ## Єдине точне твердження про 432
 *
 * `432 = 2⁴ × 3³`, і `256 × 27/16 = 432` рівно. Тобто «C = 256 ⇒ A = 432» є
 * **тотожністю піфагорійського (3-граничного) строю**, а не властивістю
 * всесвіту: 27/16 — це піфагорійська велика секста, і вона дає 432 лише тому,
 * що в системі є тільки двійки й трійки.
 *
 * У рівномірній темперації при A4 = 432 нота C4 = 256.87 Гц, а в 5-граничному
 * строї з C4 = 256 нота A4 = 426.67 Гц. Обидва числа не збігаються з 432, і це
 * не похибка — це різні системи.
 *
 * Джерело: [FAAR-432-VS-440-SCIENCE.md](../docs/FAAR-432-VS-440-SCIENCE.md).
 */
import { formatCents } from './cents';

/** ISO 16: A4 = 440 Гц, допуск ±0,5 Гц. */
export const ISO_REFERENCE_A4_HZ = 440;

/** Піфагорійська велика секста: 27/16. Саме вона робить «C = 256 ⇒ A = 432». */
export const PYTHAGOREAN_MAJOR_SIXTH = { numerator: 27, denominator: 16 } as const;

export interface ReferencePitchFacts {
  a4Hz: number;
  /** C4 у рівномірній темперації для цієї опори. */
  c4EqualTemperamentHz: number;
  /** Наскільки ця опора відрізняється від ISO 440, у центах. */
  centsFromIso: number;
  /**
   * Чи дає ця опора точне піфагорійське співвідношення з C4 = 256 Гц.
   * Істинно лише для 432 і його октавних крат.
   */
  isPythagoreanFromC256: boolean;
  /** A4, яке дала б 5-гранична система з C4 = 256 Гц (256 × 5/3). */
  fiveLimitA4Hz: number;
  /** Одне речення, яке можна показати в інтерфейсі. */
  sentence: string;
}

const SEMITONES_FROM_C4_TO_A4 = 9;

function centsFrom(referenceHz: number, frequencyHz: number): number {
  return 1200 * Math.log2(frequencyHz / referenceHz);
}

export function describeReferencePitch(a4Hz: number): ReferencePitchFacts {
  if (!Number.isFinite(a4Hz) || a4Hz <= 0) {
    throw new RangeError('Опорна частота мусить бути додатною.');
  }

  const c4EqualTemperamentHz = a4Hz * 2 ** (-SEMITONES_FROM_C4_TO_A4 / 12);
  const centsFromIso = centsFrom(ISO_REFERENCE_A4_HZ, a4Hz);
  const fiveLimitA4Hz = 256 * (5 / 3);

  // «C = 256 ⇒ A = 432» виконується тоді, коли опора дорівнює 256 × 27/16.
  const pythagoreanA4 = 256 * (PYTHAGOREAN_MAJOR_SIXTH.numerator / PYTHAGOREAN_MAJOR_SIXTH.denominator);
  const isPythagoreanFromC256 = Math.abs(a4Hz - pythagoreanA4) < 1e-9;

  const sentence = isPythagoreanFromC256
    ? `A4 = ${a4Hz.toFixed(1)} Гц дає точне піфагорійське співвідношення з C4 = 256 Гц (256 × 27/16). ` +
      'Це властивість 3-граничного строю, а не фізична константа.'
    : `A4 = ${a4Hz.toFixed(1)} Гц — це ${formatCents(centsFromIso)} від ISO 440. ` +
      'Інтервали від цього не змінюються: змінюється лише абсолютна висота.';

  return {
    a4Hz,
    c4EqualTemperamentHz,
    centsFromIso,
    isPythagoreanFromC256,
    fiveLimitA4Hz,
    sentence,
  };
}
