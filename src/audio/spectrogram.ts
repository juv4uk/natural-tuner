/**
 * Log-frequency spectrogram projection and bounded time history.
 *
 * The caller supplies frequency-domain dB frames (for example from
 * AnalyserNode.getFloatFrequencyData). This module does not run an FFT or
 * estimate pitch. Rows are ordered high-to-low; snapshot columns are
 * ordered oldest-to-newest.
 */

export interface SpectrogramProjectionOptions {
  rows?: number;
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  minDecibels?: number;
  maxDecibels?: number;
}

export interface SpectrogramProjectionConfig {
  rows: number;
  minFrequencyHz: number;
  maxFrequencyHz: number;
  minDecibels: number;
  maxDecibels: number;
}

export interface SpectrogramHistory {
  columns: number;
  rows: number;
  /** Column-major byte values, oldest slot first internally. */
  values: Uint8Array;
  timestampsMs: Float64Array;
  nextColumn: number;
  count: number;
}

export interface SpectrogramSnapshot {
  /** Fixed image width; empty history is padded on the left. */
  columns: number;
  rows: number;
  count: number;
  /** Row-major image values, oldest at the left and newest at the right. */
  pixels: Uint8Array;
  timestampsMs: number[];
}

const DEFAULT_PROJECTION: Required<SpectrogramProjectionOptions> = {
  rows: 112,
  minFrequencyHz: 45,
  maxFrequencyHz: 8_000,
  minDecibels: -100,
  maxDecibels: -24,
};

function resolveProjection(
  options: SpectrogramProjectionOptions = {},
): SpectrogramProjectionConfig {
  const config = { ...DEFAULT_PROJECTION, ...options };
  if (!Number.isSafeInteger(config.rows) || config.rows < 8 || config.rows > 1024) {
    throw new RangeError('Кількість рядків спектрограми має бути цілим числом від 8 до 1024.');
  }
  if (!Number.isFinite(config.minFrequencyHz) || config.minFrequencyHz <= 0 ||
      !Number.isFinite(config.maxFrequencyHz) ||
      config.maxFrequencyHz <= config.minFrequencyHz) {
    throw new RangeError('Діапазон частот спектрограми некоректний.');
  }
  if (!Number.isFinite(config.minDecibels) || !Number.isFinite(config.maxDecibels) ||
      config.maxDecibels <= config.minDecibels) {
    throw new RangeError('Діапазон децибелів спектрограми некоректний.');
  }
  return config;
}

/**
 * Return the image row for a frequency on a logarithmic scale.
 * Row 0 is the highest frequency; the last row is the lowest.
 */
export function frequencyToSpectrogramRow(
  frequencyHz: number,
  options: SpectrogramProjectionOptions = {},
): number | null {
  const config = resolveProjection(options);
  if (!Number.isFinite(frequencyHz) ||
      frequencyHz < config.minFrequencyHz ||
      frequencyHz > config.maxFrequencyHz) {
    return null;
  }
  const position = Math.log(config.maxFrequencyHz / frequencyHz) /
    Math.log(config.maxFrequencyHz / config.minFrequencyHz);
  return Math.min(config.rows - 1, Math.max(0, Math.floor(position * config.rows)));
}

/**
 * Collapse one FFT dB frame into a logarithmic frequency column.
 * Each display row takes the strongest FFT bin in its band, preserving narrow
 * partials better than averaging. Values are quantised to 0..255.
 */
export function projectSpectrumColumn(
  decibels: Float32Array,
  sampleRateHz: number,
  fftSize: number,
  options: SpectrogramProjectionOptions = {},
): Uint8Array {
  const config = resolveProjection(options);
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new RangeError('Частота дискретизації має бути додатною.');
  }
  if (!Number.isSafeInteger(fftSize) || fftSize < 32 ||
      (fftSize & (fftSize - 1)) !== 0) {
    throw new RangeError('FFT size має бути степенем двійки не менше 32.');
  }
  if (decibels.length !== fftSize / 2) {
    throw new RangeError('Кількість FFT-бінів не відповідає fftSize / 2.');
  }
  if (config.maxFrequencyHz > sampleRateHz / 2) {
    throw new RangeError('Максимальна частота спектрограми перевищує Найквістову межу.');
  }

  const binHz = sampleRateHz / fftSize;
  const lastBin = decibels.length - 1;
  const logRange = Math.log(config.maxFrequencyHz / config.minFrequencyHz);
  const column = new Uint8Array(config.rows);

  for (let row = 0; row < config.rows; row += 1) {
    const highHz = config.maxFrequencyHz *
      Math.exp(-logRange * (row / config.rows));
    const lowHz = config.maxFrequencyHz *
      Math.exp(-logRange * ((row + 1) / config.rows));
    const firstBin = Math.min(lastBin, Math.max(1, Math.floor(lowHz / binHz)));
    const lastBandBin = Math.min(lastBin, Math.max(firstBin, Math.ceil(highHz / binHz)));
    let peakDb = config.minDecibels;

    for (let bin = firstBin; bin <= lastBandBin; bin += 1) {
      const value = decibels[bin]!;
      const safeValue = Number.isNaN(value)
        ? config.minDecibels
        : Math.min(config.maxDecibels, Math.max(config.minDecibels, value));
      if (safeValue > peakDb) peakDb = safeValue;
    }

    const intensity = (peakDb - config.minDecibels) /
      (config.maxDecibels - config.minDecibels);
    column[row] = Math.round(Math.min(1, Math.max(0, intensity)) * 255);
  }

  return column;
}

/** Create a fixed-memory time history ring. */
export function createSpectrogramHistory(
  columns = 240,
  rows = 112,
): SpectrogramHistory {
  if (!Number.isSafeInteger(columns) || columns < 2 || columns > 4_096) {
    throw new RangeError('Ширина історії має бути цілим числом від 2 до 4096.');
  }
  if (!Number.isSafeInteger(rows) || rows < 8 || rows > 1024) {
    throw new RangeError('Висота історії має бути цілим числом від 8 до 1024.');
  }
  return {
    columns,
    rows,
    values: new Uint8Array(columns * rows),
    timestampsMs: new Float64Array(columns),
    nextColumn: 0,
    count: 0,
  };
}

/** Append one projected frame, overwriting the oldest column when full. */
export function appendSpectrogramColumn(
  history: SpectrogramHistory,
  column: Uint8Array,
  timestampMs: number,
): void {
  if (column.length !== history.rows) {
    throw new RangeError('Висота стовпчика не відповідає історії спектрограми.');
  }
  if (!Number.isFinite(timestampMs)) {
    throw new RangeError('Часовий штамп має бути скінченним числом.');
  }
  if (history.count > 0) {
    const previous = (history.nextColumn + history.columns - 1) % history.columns;
    if (timestampMs <= history.timestampsMs[previous]!) {
      throw new RangeError('Часові штампи спектрограми мають строго зростати.');
    }
  }

  const offset = history.nextColumn * history.rows;
  history.values.set(column, offset);
  history.timestampsMs[history.nextColumn] = timestampMs;
  history.nextColumn = (history.nextColumn + 1) % history.columns;
  history.count = Math.min(history.columns, history.count + 1);
}

/**
 * Copy the ring into a row-major image buffer. Until the ring fills,
 * unused columns remain black at the left.
 */
export function snapshotSpectrogram(history: SpectrogramHistory): SpectrogramSnapshot {
  const pixels = new Uint8Array(history.columns * history.rows);
  const timestampsMs: number[] = [];
  const oldestSlot = history.count === history.columns ? history.nextColumn : 0;
  const leftPadding = history.columns - history.count;

  for (let columnIndex = 0; columnIndex < history.count; columnIndex += 1) {
    const slot = (oldestSlot + columnIndex) % history.columns;
    timestampsMs.push(history.timestampsMs[slot]!);
    const targetColumn = leftPadding + columnIndex;
    for (let row = 0; row < history.rows; row += 1) {
      pixels[row * history.columns + targetColumn] =
        history.values[slot * history.rows + row]!;
    }
  }

  return {
    columns: history.columns,
    rows: history.rows,
    count: history.count,
    pixels,
    timestampsMs,
  };
}

/** Clear a history without reallocating its backing buffers. */
export function clearSpectrogramHistory(history: SpectrogramHistory): void {
  history.values.fill(0);
  history.timestampsMs.fill(0);
  history.nextColumn = 0;
  history.count = 0;
}
