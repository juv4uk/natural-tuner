/**
 * Виміряні строї: окремі спостереження та порівняльні межі (напрям E + D).
 *
 * Це дослідницькі дані/аналіз, не runtime-модель тюнера.
 */

export interface MeasuredRange {
  /** Мінімум у центах у явно вказаній вибірці. */
  minCents: number;
  /** Максимум у центах у явно вказаній вибірці. */
  maxCents: number;
  /** Кількість шкал/об'єктів, з яких узято межі, якщо відомо. */
  sampleCount: number;
  /** Одиниця вибірки, наприклад окрема sléndro scale. */
  sampleUnit: string;
  /** Що саме виміряно. */
  what: string;
  source: string;
}

export interface AboveReferenceObservation {
  /** Порівняльний еталон, не мінімум виміряної вибірки. */
  referenceCents: number;
  /** Кількість шкал, що перевищують еталон. */
  countAboveReference: number;
  /** Загальна кількість шкал у джерельному рисунку. */
  sampleCount: number;
  /** Найбільше наведене значення. */
  maxCents: number;
  /** Ідентифікатор шкали з максимальним значенням. */
  maxSampleId: string;
  what: string;
  source: string;
}

/**
 * Межі кроків у десяти шкалах G.1–G.10, показаних у Figure 1 Li (2006).
 *
 * Li відтворює вимірювання Surjodiningrat et al. (1993, pp. 50–51).
 * Це не повна вибірка з 76 ансамблів і не сирі Hz-дані.
 */
export const SLENDRO_STEP: MeasuredRange = {
  minCents: 214,
  maxCents: 275,
  sampleCount: 10,
  sampleUnit: 'sléndro scales G.1–G.10 у Figure 1',
  what: 'крок між сусідніми тонами sléndro',
  source: 'Li 2006, Figure 1, після Surjodiningrat et al. 1993, pp. 50–51',
};

/**
 * Октавні спостереження з тих самих десяти рядків Figure 1.
 *
 * У джерелі сказано, що сім із десяти масштабів мають октаву понад 1200 ¢;
 * найбільше значення — G.9 = 1231 ¢. 1200 ¢ тут лише еталон порівняння,
 * а не заявлений мінімум вибірки.
 */
export const GAMELAN_OCTAVE: AboveReferenceObservation = {
  referenceCents: 1200,
  countAboveReference: 7,
  sampleCount: 10,
  maxCents: 1231,
  maxSampleId: 'G.9',
  what: 'октавна відстань у десяти sléndro scales G.1–G.10',
  source: 'Li 2006, Figure 1, після Surjodiningrat et al. 1993, pp. 50–51',
};

/**
 * Pélog і дев'ятиступеневий поділ.
 *
 * Braun (2002) аналізує окремий корпус pélog scales; це гіпотеза про модель,
 * а не вимірювання тієї самої десятиелементної sléndro-вибірки Figure 1.
 */
export const PELOG_NINE_EDO = {
  singleStepCents: 133,
  doubleStepCents: 267,
  theoreticalSingleStep: 1200 / 9,
  source: 'Braun 2002, гіпотеза 9-EDO для окремого корпусу pélog',
} as const;

/** Відхилення виміряного кроку від рівномірно-п'ятиступеневого ідеалу (240 ¢). */
export function slendroDeviation(stepCents: number): number {
  return stepCents - 240;
}

/**
 * Порівняльний тест із явно заданим порогом.
 * Поріг — параметр аналітика, не властивість даних і не універсальний JND.
 */
export function octaveWithinTolerance(octaveCents: number, toleranceCents: number): boolean {
  if (!Number.isFinite(octaveCents) || !Number.isFinite(toleranceCents) || toleranceCents < 0) {
    throw new RangeError('Значення октави має бути скінченним, поріг — невід' + "'" + 'ємним і скінченним.');
  }
  return Math.abs(octaveCents - 1200) <= toleranceCents;
}
