/**
 * Кроки між сусідніми нотами профілю.
 *
 * Навіщо окремо від циферблата. Циферблат показує, **де** стоїть нота, але не
 * показує, **наскільки нерівні** проміжки між нотами. У 5-граничному строї вони
 * різняться майже вдвічі: від 70,7 цента (хроматичний півтон 25/24) до 133,2
 * (вузький цілий тон 27/25). Музикант бачить «купки» на колі, але не бачить,
 * наскільки вони купчасті.
 *
 * Це не нова інформація про стрій: усі числа вже є в профілі. Це інший
 * **погляд** на ті самі числа — різниця між абсолютними висотами, а не між
 * нотою і основою.
 */

import type { TuningNote } from './scale';

export interface ScaleStep {
  fromId: string;
  toId: string;
  fromLabel: string;
  toLabel: string;
  /** Ширина кроку в центах. Додатна, якщо профіль упорядкований за висотою. */
  cents: number;
}

export interface ScaleStepSummary {
  steps: ScaleStep[];
  /** Найвужчий крок, центи. */
  narrowestCents: number;
  /** Найширший крок, центи. */
  widestCents: number;
  /** У скільки разів найширший крок більший за найвужчий. */
  ratio: number;
  /**
   * Чи профіль справді нерівномірний.
   *
   * Поріг у 5 центів: рівномірний стрій дає рівно 100,0 на кожному кроці, і
   * коливання в межах п'яти центів — це вже округлення, а не стрій.
   */
  uneven: boolean;
}

export interface StepOptions {
  /**
   * Чи включати альтернативні позиції.
   *
   * За замовчуванням ні: альтернатива — це друга інтонація того самого
   * ступеня, а не окрема нота гами. Якщо її включити, крок між двома
   * інтонаціями однієї ноти виглядатиме як крок гами, і таблиця збреше.
   */
  includeAlternatives?: boolean;
}

const EVEN_THRESHOLD_CENTS = 5;

/**
 * Порахувати кроки між сусідніми нотами за висотою.
 *
 * Останній крок замикає коло до октави, якщо профіль вкладається в одну
 * октаву: тоді сума кроків дорівнює рівно 1200. Профілі, що сягають далі
 * (наприклад, непарні гармоніки на 4440 центів), не замикаються — для них
 * «крок до октави» був би вигаданим.
 */
export function adjacentSteps(
  notes: readonly TuningNote[],
  options: StepOptions = {},
): ScaleStepSummary {
  if (!Array.isArray(notes)) {
    throw new TypeError('Потрібен масив нот профілю.');
  }
  const usable = notes.filter((note) => {
    if (!Number.isFinite(note.centsFromTonic)) {
      throw new TypeError('Нота профілю має скінченне положення в центах.');
    }
    if (options.includeAlternatives) return true;
    return !note.isAlternative;
  });

  if (usable.length < 2) {
    return { steps: [], narrowestCents: 0, widestCents: 0, ratio: 1, uneven: false };
  }

  const ordered = [...usable].sort((a, b) => a.centsFromTonic - b.centsFromTonic);

  // Замикаємо коло лише для профілю, що вкладається в одну октаву. Профіль
  // передування сягає 4440 центів — там «замикання» на 1200 було б вигаданим
  // кроком назад, а не кроком гами.
  const last = ordered[ordered.length - 1]!;
  const spansOneOctave = last.centsFromTonic <= 1200;
  const closingCents = 1200;
  const steps: ScaleStep[] = [];

  for (let index = 1; index < ordered.length; index += 1) {
    const from = ordered[index - 1]!;
    const to = ordered[index]!;
    steps.push({
      fromId: from.id,
      toId: to.id,
      fromLabel: from.label,
      toLabel: to.label,
      cents: to.centsFromTonic - from.centsFromTonic,
    });
  }

  const closing = closingCents - last.centsFromTonic;
  if (spansOneOctave && closing > 0.5) {
    steps.push({
      fromId: last.id,
      toId: `${last.id}-octave`,
      fromLabel: last.label,
      toLabel: `${last.label} + октава`,
      cents: closing,
    });
  }

  const widths = steps.map((step) => step.cents);
  const narrowestCents = Math.min(...widths);
  const widestCents = Math.max(...widths);

  return {
    steps,
    narrowestCents,
    widestCents,
    ratio: narrowestCents > 0 ? widestCents / narrowestCents : 1,
    uneven: widestCents - narrowestCents > EVEN_THRESHOLD_CENTS,
  };
}
