/**
 * Порівняння діапазонів, а не ширин (напрям E, методологія атласу).
 *
 * Попередня метрика порівнювала **ширину** розкиду теорії з шириною розкиду
 * практики. Вона працювала лише там, де обидва опубліковані одним числом, і
 * ламалася на шруті, де практика подана діапазонами по ступенях.
 *
 * Ця метрика ставить інше питання, і воно краще:
 *
 *   **чи попадає твердження теорії всередину того, що робить практика?**
 *
 * Це не змагання ширин, а перевірка сумісності: теорія може бути «вужчою» за
 * практику і при цьому бути хибною — якщо вона стоїть поза виміряним діапазоном.
 */

export interface CentsRange {
  minCents: number;
  maxCents: number;
}

function assertRange(range: CentsRange, what: string): void {
  if (!Number.isFinite(range.minCents) || !Number.isFinite(range.maxCents)) {
    throw new RangeError(`${what}: межі мусять бути скінченними числами.`);
  }
  if (range.minCents > range.maxCents) {
    throw new RangeError(`${what}: мінімум не може бути більшим за максимум.`);
  }
}

/** Ширина діапазону в центах. */
export function rangeWidth(range: CentsRange): number {
  assertRange(range, 'діапазон');
  return range.maxCents - range.minCents;
}

/** Чи лежить точка всередині діапазону (включно з межами). */
export function pointInRange(cents: number, range: CentsRange): boolean {
  assertRange(range, 'діапазон');
  return cents >= range.minCents && cents <= range.maxCents;
}

/** Довжина спільної частини двох діапазонів; 0, якщо не перетинаються. */
export function rangeOverlap(a: CentsRange, b: CentsRange): number {
  assertRange(a, 'a');
  assertRange(b, 'b');
  const low = Math.max(a.minCents, b.minCents);
  const high = Math.min(a.maxCents, b.maxCents);
  return Math.max(0, high - low);
}

/**
 * Частка перекриття від об'єднання (0…1).
 *
 * 1 — діапазони збігаються, 0 — не перетинаються взагалі. Це міра Жаккара для
 * відрізків; вона не винагороджує широкий діапазон за саму ширину.
 */
export function rangeOverlapFraction(a: CentsRange, b: CentsRange): number {
  const overlap = rangeOverlap(a, b);
  const union = rangeWidth(a) + rangeWidth(b) - overlap;
  if (union <= 0) {
    // Обидва — точки: або збігаються, або ні.
    return a.minCents === b.minCents ? 1 : 0;
  }
  return overlap / union;
}

export interface CoverageResult {
  /** Твердження, що попадають у виміряний діапазон. */
  inside: number[];
  /** Твердження, що стоять поза ним. */
  outside: number[];
  /** Частка тих, що попадають, 0…1. */
  coveredFraction: number;
}

/**
 * Скільки записаних значень теорії попадає у виміряний діапазон.
 *
 * Саме це питання має сенс ставити до традиції: не «чия теорія ширша», а
 * «скільки з наших теорій взагалі описують те, що міряють».
 */
export function coverage(theories: number[], practice: CentsRange): CoverageResult {
  assertRange(practice, 'практика');
  if (theories.length === 0) {
    throw new RangeError('Немає жодного твердження для перевірки.');
  }
  const inside: number[] = [];
  const outside: number[] = [];
  for (const value of theories) {
    if (!Number.isFinite(value)) {
      throw new RangeError('Твердження теорії мусить бути скінченним числом.');
    }
    (pointInRange(value, practice) ? inside : outside).push(value);
  }
  return { inside, outside, coveredFraction: inside.length / theories.length };
}

/**
 * Найближче до виміряного діапазону твердження теорії.
 *
 * Корисно, коли жодне не попадає: показує, наскільки теорія схибила.
 */
export function nearestTheoryDistance(theories: number[], practice: CentsRange): number {
  assertRange(practice, 'практика');
  if (theories.length === 0) {
    throw new RangeError('Немає жодного твердження для перевірки.');
  }
  let best = Number.POSITIVE_INFINITY;
  for (const value of theories) {
    const distance = value < practice.minCents
      ? practice.minCents - value
      : value > practice.maxCents
        ? value - practice.maxCents
        : 0;
    if (distance < best) best = distance;
  }
  return best;
}
