/**
 * Виміряні строї: те, що дає вимірювання, а не модель (напрям E + D).
 *
 * Попереднє порівняння (`docs/ATLAS-COMPARISON.md`) показало сім спільних висот у
 * чотирьох модельних системах. Тут — перевірка, чи переживає ця структура зустріч
 * із виміряними інструментами.
 *
 * Джерела чисел — у коментарях до кожного поля. Це не «приблизно так», це
 * конкретні публікації з конкретними сторінками.
 */

export interface MeasuredRange {
  /** Мінімум у центах. */
  minCents: number;
  /** Максимум у центах. */
  maxCents: number;
  /** Що саме виміряно. */
  what: string;
  source: string;
}

/**
 * Кроки яванського sléndro за вимірюваннями 76 гамеланів Центральної Яви.
 *
 * Первинне джерело: Surjodiningrat, Sudarjana & Susanto, *Tone Measurements of
 * Outstanding Javanese Gamelans in Yogyakarta and Surakarta*, Gadjah Mada
 * University Press, 1972 (2-ге вид. 1993), таблиці на с. 50–51.
 *
 * Діапазон 214–275 ¢ наведено за публікацією, що відтворює ці таблиці
 * (WSEAS 2006, «The Effect of Inharmonic and Harmonic Spectra in Javanese Gamelan
 * Tuning», рис. 1: «214c (найменший інтервал у sléndro G.3) … 275c (найбільший
 * у sléndro G.9)»).
 *
 * Теоретична рівноп'ятиступенева величина — 240 ¢.
 */
export const SLENDRO_STEP: MeasuredRange = {
  minCents: 214,
  maxCents: 275,
  what: 'крок між сусідніми тонами sléndro',
  source: 'Surjodiningrat et al. 1972/1993, с. 50–51; відтворено у WSEAS 2006, рис. 1',
};

/**
 * Розмір октави в яванських гамеланах: 1200 ¢ — «універсальна», виміряна — більша.
 *
 * Той самий рис. 1: «сім sléndro мають октави більші за звичайну (1200 ¢), а в
 * G.9 октава 1231 ¢ — більше третини півтону».
 */
export const GAMELAN_OCTAVE: MeasuredRange = {
  minCents: 1200,
  maxCents: 1231,
  what: 'розмір октави',
  source: 'Surjodiningrat et al. 1972/1993; WSEAS 2006, рис. 1',
};

/**
 * Pélog і дев'ятиступеневий поділ.
 *
 * Braun (2002) проаналізував 27 гамеланів pélog із тих самих таблиць: одинарний
 * крок ≈ 133 ¢, подвійний ≈ 267 ¢, тобто модель 9-EDO; зсув статистично
 * значущий на рівні 0,02, і чотири з 22 типів інтервалів кластеряться біля
 * теоретичних значень 9-EDO.
 *
 * Це **гіпотеза про модель**, а не доведений факт: сам Braun називає її
 * «однією з можливостей».
 */
export const PELOG_NINE_EDO = {
  singleStepCents: 133,
  doubleStepCents: 267,
  theoreticalSingleStep: 1200 / 9,
  source: 'Braun 2002, аналіз 27 гамеланів pélog за Surjodiningrat et al. 1972',
} as const;

/** Відхилення виміряного кроку від рівномірно-п'ятиступеневого ідеалу (240 ¢). */
export function slendroDeviation(stepCents: number): number {
  return stepCents - 240;
}

/** Чи вкладається виміряна октава в допуск, у якому «октава однакова скрізь». */
export function octaveWithinTolerance(octaveCents: number, toleranceCents = 25): boolean {
  return Math.abs(octaveCents - 1200) <= toleranceCents;
}
