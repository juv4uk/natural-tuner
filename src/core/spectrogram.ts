/**
 * Спектрограма: час по горизонталі, частота по вертикалі, яскравість — сила.
 *
 * ## Чим це відрізняється від панелі «Гармоніки»
 *
 * Панель показує **мить**: ось партіали цього звуку зараз. Спектрограма показує
 * **історію**: коли партіал з'явився, як довго тримався, коли поїхав.
 *
 * Для нашого інструмента це принципово: тростина дає шум на атаці, гармоніки
 * згасають нерівномірно, а «рипіння» видно саме як смугу, якої не має бути.
 * Усе це в одному кадрі не видно.
 *
 * ## Чому логарифмічна вісь частот
 *
 * Око чує логарифмічно: октава — це завжди однакова відстань. На лінійній осі
 * вся музика тулиться внизу, а верх — порожній. Тому рядки розподілені рівно по
 * октавах.
 *
 * ## Чому децибели, а не амплітуда
 *
 * Амплітуда падає на порядки: основна й двадцята гармоніка розрізняються в сто
 * разів. На лінійній шкалі видно тільки першу. У децибелах видно обидві.
 */

/** Кадр: одна вертикальна смуга спектрограми. */
export interface SpectrogramColumn {
  /** Час кадру від початку, мс. */
  timeMs: number;
  /** Рівні по частотних смугах, 0…1, де 1 — найгучніше в цьому кадрі. */
  levels: number[];
}

export interface SpectrogramOptions {
  /** Скільки частотних смуг у колонці. */
  bins?: number;
  /** Нижня межа, Гц. */
  minFrequencyHz?: number;
  /** Верхня межа, Гц. */
  maxFrequencyHz?: number;
  /** Динамічний діапазон, дБ. Усе, що тихіше, стає чорним. */
  dynamicRangeDb?: number;
}

const DEFAULTS = {
  bins: 96,
  minFrequencyHz: 55,
  maxFrequencyHz: 8000,
  dynamicRangeDb: 60,
} as const;

/**
 * Межі частотних смуг, рівномірні **по октавах**.
 *
 * Повертає масив із `bins` пар [низ, верх] у герцах. Рівномірність по октавах
 * означає, що кожна смуга — це сталий інтервал у центах.
 */
export function logBandEdges(
  bins: number,
  minFrequencyHz: number,
  maxFrequencyHz: number,
): Array<[number, number]> {
  if (!Number.isSafeInteger(bins) || bins < 1) {
    throw new RangeError('Кількість смуг мусить бути додатним цілим.');
  }
  if (!(minFrequencyHz > 0) || !(maxFrequencyHz > minFrequencyHz)) {
    throw new RangeError('Межі частот мусять бути додатними й зростати.');
  }
  const ratio = (maxFrequencyHz / minFrequencyHz) ** (1 / bins);
  const edges: Array<[number, number]> = [];
  let low = minFrequencyHz;
  for (let index = 0; index < bins; index += 1) {
    const high = low * ratio;
    edges.push([low, high]);
    low = high;
  }
  return edges;
}

/**
 * Перетворює один спектр у колонку рівнів.
 *
 * `magnitudes` — амплітуди по лінійних частотах від 0 до `sampleRate/2`.
 * Для кожної логарифмічної смуги береться **максимум** її бінів, а не середнє:
 * середнє розмазує вузький пік по сусідніх смугах, і гармоніка зникає.
 */
export function columnFromMagnitudes(
  magnitudes: Float32Array,
  sampleRate: number,
  options: SpectrogramOptions = {},
): number[] {
  const { bins, minFrequencyHz, dynamicRangeDb } = { ...DEFAULTS, ...options };
  const maxFrequencyHz = Math.min(options.maxFrequencyHz ?? DEFAULTS.maxFrequencyHz, sampleRate / 2);
  if (magnitudes.length === 0) return new Array<number>(bins).fill(0);
  if (!(sampleRate > 0)) throw new RangeError('Частота дискретизації мусить бути додатною.');

  const binHz = sampleRate / 2 / magnitudes.length;
  const levels = new Array<number>(bins).fill(0);

  // Кожен бін Фур'є належить **рівно одній** смузі — за своїм центром. Інакше
  // смуги, вужчі за бін, ділять його між собою, і тон розмазується на кілька
  // рядків замість однієї лінії.
  const logRatio = Math.log(maxFrequencyHz / minFrequencyHz);
  for (let index = 0; index < magnitudes.length; index += 1) {
    const frequency = index * binHz;
    if (frequency < minFrequencyHz) continue;
    const position = Math.log(frequency / minFrequencyHz) / logRatio;
    if (position < 0 || position >= 1) continue;
    const band = Math.min(bins - 1, Math.floor(position * bins));
    const value = magnitudes[index] ?? 0;
    if (value > levels[band]!) levels[band] = value;
  }

  let peak = 0;
  for (const level of levels) {
    if (level > peak) peak = level;
  }

  if (peak <= 0) return levels;
  const floor = peak * 10 ** (-dynamicRangeDb / 20);
  return levels.map((value) => {
    if (value <= floor) return 0;
    // У децибелах відносно піку, потім у 0…1.
    const db = 20 * Math.log10(value / peak);
    return Math.max(0, Math.min(1, 1 + db / dynamicRangeDb));
  });
}

/**
 * Колір для рівня 0…1.
 *
 * Темна палітра без червоного: на яскравому екрані червоне зливається з
 * попередженнями інтерфейсу, а нам потрібна шкала, яку читають як «сила звуку»,
 * а не як «помилка».
 */
export function levelColour(level: number): string {
  const clamped = Math.max(0, Math.min(1, level));
  if (clamped === 0) return '#0a0d12';
  // Від темно-синього через бірюзовий до білого.
  const hue = 210 - clamped * 60;
  const lightness = 8 + clamped * 62;
  return `hsl(${hue.toFixed(0)} 70% ${lightness.toFixed(0)}%)`;
}

/**
 * Скільки колонок тримати.
 *
 * Обмеження обов'язкове: без нього масив росте, поки вкладка відкрита, і
 * сторінка зрештою падає. Три секунди при 20 кадрах за секунду — шістдесят
 * колонок, цього досить, щоб побачити атаку й згасання.
 */
export function pushColumn(
  columns: SpectrogramColumn[],
  column: SpectrogramColumn,
  maximumColumns = 60,
): SpectrogramColumn[] {
  if (!Number.isSafeInteger(maximumColumns) || maximumColumns < 1) {
    throw new RangeError('Максимум колонок мусить бути додатним цілим.');
  }
  const next = [...columns, column];
  return next.length > maximumColumns ? next.slice(next.length - maximumColumns) : next;
}
