/**
 * Спектрограма: частота по вертикалі, час по горизонталі, рівень — кольором.
 *
 * Навіщо окреме ядро. Спектр показує «що звучить зараз», спектрограма — «що
 * змінювалося». Для тюнера це різні питання: атака, биття між двома нотами й
 * зсув гармонік під час глісандо видно лише в часі.
 *
 * Модуль не робить FFT сам: він бере готові спектри з `src/audio/spectrum.ts`,
 * бо той уже перевірений і використовується лабораторією. Тут — лише те, що
 * перетворює послідовність спектрів на матрицю, придатну для малювання.
 */

export interface SpectrumFrame {
  /** Момент часу, мс. */
  tMs: number;
  /** Ширина одного біна, Гц. */
  binHz: number;
  /** Амплітуди бінів 0…N/2−1. */
  magnitudes: readonly number[];
}

export interface SpectrogramOptions {
  /** Скільки кадрів тримати. Старі витісняються. */
  maxFrames?: number;
  /** Нижня межа частоти, Гц. */
  minHz?: number;
  /** Верхня межа частоти, Гц. */
  maxHz?: number;
  /** Скільки стовпців віддати на малювання. */
  columns?: number;
  /** Скільки рядків (частотних смуг) віддати. */
  rows?: number;
  /** Динамічний діапазон нижче піка, дБ. */
  rangeDb?: number;
}

export interface SpectrogramCell {
  /** Стовпець, 0 — найстаріший кадр. */
  column: number;
  /** Рядок, 0 — найнижча частота. */
  row: number;
  /** Рівень 0…1 після нормалізації на пік. */
  level: number;
}

export interface Spectrogram {
  cells: SpectrogramCell[];
  columns: number;
  rows: number;
  minHz: number;
  maxHz: number;
  /** Найвищий рівень у матриці, дБ відносно 1.0 (може бути від'ємним). */
  peakDb: number;
}

const DEFAULT_MAX_FRAMES = 120;
const DEFAULT_COLUMNS = 96;
const DEFAULT_ROWS = 48;
const DEFAULT_RANGE_DB = 60;

function toDb(magnitude: number): number {
  // −Infinity для нуля — це нормально для рівня, але не для малювання:
  // обмежуємо знизу, щоб клітинка мала скінченне значення.
  return magnitude > 0 ? 20 * Math.log10(magnitude) : -200;
}

/**
 * Тримати ковзне вікно кадрів.
 *
 * Обмеження довжини — не оптимізація, а вимога: без нього масив росте
 * необмежено, і вкладка з'їдає пам'ять за кілька хвилин.
 */
export class SpectrogramBuffer {
  private frames: SpectrumFrame[] = [];
  private readonly maxFrames: number;

  constructor(options: { maxFrames?: number } = {}) {
    const maxFrames = options.maxFrames ?? DEFAULT_MAX_FRAMES;
    if (!Number.isInteger(maxFrames) || maxFrames < 2 || maxFrames > 2000) {
      throw new RangeError('maxFrames має бути цілим числом 2…2000.');
    }
    this.maxFrames = maxFrames;
  }

  get length(): number {
    return this.frames.length;
  }

  /** Додати кадр; найстаріший витісняється, коли вікно повне. */
  push(frame: SpectrumFrame): void {
    if (!Number.isFinite(frame.tMs) || !Number.isFinite(frame.binHz) || frame.binHz <= 0) {
      throw new TypeError('Кадр спектра має скінченний час і додатну ширину біна.');
    }
    if (frame.magnitudes.length === 0) return;
    this.frames.push(frame);
    if (this.frames.length > this.maxFrames) this.frames.shift();
  }

  clear(): void {
    this.frames = [];
  }

  snapshot(): SpectrumFrame[] {
    return [...this.frames];
  }

  /**
   * Згорнути вікно кадрів у матрицю для малювання.
   *
   * Кадрів може бути більше, ніж стовпців: тоді кілька кадрів згортаються в
   * один стовпець за максимумом, а не за середнім. Інакше коротка атака між
   * кадрами розчиняється, і спектрограма показує рівний фон там, де був удар.
   */
  render(options: SpectrogramOptions = {}): Spectrogram {
    const columns = options.columns ?? DEFAULT_COLUMNS;
    const rows = options.rows ?? DEFAULT_ROWS;
    const rangeDb = options.rangeDb ?? DEFAULT_RANGE_DB;
    if (!Number.isInteger(columns) || columns < 2 || columns > 512) {
      throw new RangeError('columns має бути цілим числом 2…512.');
    }
    if (!Number.isInteger(rows) || rows < 2 || rows > 256) {
      throw new RangeError('rows має бути цілим числом 2…256.');
    }
    if (!Number.isFinite(rangeDb) || rangeDb <= 0) {
      throw new RangeError('rangeDb має бути додатним.');
    }

    const frames = this.frames;
    if (frames.length === 0) {
      return { cells: [], columns: 0, rows: 0, minHz: 0, maxHz: 0, peakDb: 0 };
    }

    const binHz = frames[0]!.binHz;
    const bins = Math.min(...frames.map((frame) => frame.magnitudes.length));
    const minHz = options.minHz ?? 0;
    const maxHz = options.maxHz ?? (bins * binHz);
    if (!(maxHz > minHz)) {
      throw new RangeError('Верхня межа частоти має бути більшою за нижню.');
    }

    // Пік шукаємо по всьому вікну, щоб кольори не стрибали від кадру до кадру.
    let peakDb = -200;
    for (const frame of frames) {
      for (let bin = 0; bin < bins; bin += 1) {
        const db = toDb(frame.magnitudes[bin] ?? 0);
        if (db > peakDb) peakDb = db;
      }
    }

    const cells: SpectrogramCell[] = [];
    const perColumn = frames.length / columns;

    for (let column = 0; column < columns; column += 1) {
      const from = Math.floor(column * perColumn);
      const to = Math.max(from + 1, Math.floor((column + 1) * perColumn));

      for (let row = 0; row < rows; row += 1) {
        const lowHz = minHz + ((maxHz - minHz) * row) / rows;
        const highHz = minHz + ((maxHz - minHz) * (row + 1)) / rows;
        const lowBin = Math.max(0, Math.floor(lowHz / binHz));
        const highBin = Math.min(bins - 1, Math.max(lowBin, Math.ceil(highHz / binHz) - 1));

        // Максимум, а не середнє: атака триває кілька мілісекунд, і середнє
        // по стовпцю її просто розчиняє. Спектрограма існує заради того, щоб
        // короткі події було видно.
        let cellDb = -200;
        let seen = false;
        for (let index = from; index < to; index += 1) {
          const frame = frames[index];
          if (!frame) continue;
          seen = true;
          for (let bin = lowBin; bin <= highBin; bin += 1) {
            const db = toDb(frame.magnitudes[bin] ?? 0);
            if (db > cellDb) cellDb = db;
          }
        }
        if (!seen) continue;

        const meanDb = cellDb;
        // Рівень 0…1: пік — білий, rangeDb нижче — чорний.
        const level = Math.max(0, Math.min(1, 1 - (peakDb - meanDb) / rangeDb));
        cells.push({ column, row, level });
      }
    }

    return { cells, columns, rows, minHz, maxHz, peakDb };
  }
}
