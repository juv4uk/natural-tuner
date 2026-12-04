import type { Spectrum } from '../audio/spectrum';

export interface SpectrogramOptions {
  /** Lowest displayed frequency. */
  minFrequencyHz?: number;
  /** Highest displayed frequency; must not exceed Nyquist. */
  maxFrequencyHz?: number;
  /** Number of logarithmically spaced rows. */
  height?: number;
  /** Magnitudes at or below this dB level map to black. */
  floorDb?: number;
  /** Magnitudes at or above this dB level map to full intensity. */
  ceilingDb?: number;
}

export interface ResolvedSpectrogramOptions {
  minFrequencyHz: number;
  maxFrequencyHz: number;
  height: number;
  floorDb: number;
  ceilingDb: number;
}

export const DEFAULT_SPECTROGRAM_OPTIONS: Readonly<ResolvedSpectrogramOptions> = Object.freeze({
  minFrequencyHz: 55,
  maxFrequencyHz: 6000,
  height: 256,
  floorDb: -90,
  ceilingDb: -12,
});

function resolveOptions(
  sampleRateHz: number,
  options: SpectrogramOptions,
  maxRepresentableHz: number,
): ResolvedSpectrogramOptions {
  const resolved = { ...DEFAULT_SPECTROGRAM_OPTIONS, ...options };
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new RangeError('Частота дискретизації має бути додатною.');
  }
  if (!Number.isInteger(resolved.height) || resolved.height < 2 || resolved.height > 4096) {
    throw new RangeError('Висота спектрограми має бути цілим числом у межах 2…4096.');
  }
  if (!Number.isFinite(resolved.minFrequencyHz) || resolved.minFrequencyHz <= 0 ||
      !Number.isFinite(resolved.maxFrequencyHz) ||
      resolved.maxFrequencyHz <= resolved.minFrequencyHz) {
    throw new RangeError('Діапазон частот має бути додатним і зростати.');
  }
  if (resolved.maxFrequencyHz > sampleRateHz / 2 ||
      resolved.maxFrequencyHz > maxRepresentableHz + 1e-9) {
    throw new RangeError('Верхня частота перевищує межу Найквіста або спектра.');
  }
  if (!Number.isFinite(resolved.floorDb) || !Number.isFinite(resolved.ceilingDb) ||
      resolved.ceilingDb <= resolved.floorDb) {
    throw new RangeError('Рівні dB мають бути скінченними, а верхній — більшим за нижній.');
  }
  return resolved;
}

/** Row index for a logarithmic frequency axis: 0 is the highest row, height-1 the lowest. */
export function logFrequencyRowIndex(
  frequencyHz: number,
  options: Pick<ResolvedSpectrogramOptions, 'minFrequencyHz' | 'maxFrequencyHz' | 'height'> =
    DEFAULT_SPECTROGRAM_OPTIONS,
): number {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0 ||
      frequencyHz < options.minFrequencyHz || frequencyHz > options.maxFrequencyHz) {
    throw new RangeError('Частота лежить поза діапазоном спектрограми.');
  }
  const fraction = Math.log(options.maxFrequencyHz / frequencyHz) /
    Math.log(options.maxFrequencyHz / options.minFrequencyHz);
  return fraction * (options.height - 1);
}

/**
 * Convert one FFT magnitude spectrum to a logarithmic-frequency display column.
 * Returned bytes are linear display intensity (0…255), ordered top-to-bottom
 * from maxFrequencyHz to minFrequencyHz. This is presentation data, not a pitch estimate.
 */
export function spectrumToLogColumn(
  spectrum: Spectrum,
  sampleRateHz: number,
  options: SpectrogramOptions = {},
): Uint8Array {
  if (!Number.isFinite(spectrum.binHz) || spectrum.binHz <= 0 ||
      spectrum.magnitudes.length < 2) {
    throw new RangeError('FFT-спектр має некоректну геометрію.');
  }
  const maxRepresentableHz = spectrum.binHz * (spectrum.magnitudes.length - 1);
  const resolved = resolveOptions(sampleRateHz, options, maxRepresentableHz);
  const output = new Uint8Array(resolved.height);
  const logSpan = Math.log(resolved.maxFrequencyHz / resolved.minFrequencyHz);
  const lastBin = spectrum.magnitudes.length - 1;
  const dbRange = resolved.ceilingDb - resolved.floorDb;

  for (let row = 0; row < resolved.height; row += 1) {
    const fraction = row / (resolved.height - 1);
    const frequencyHz = resolved.maxFrequencyHz * Math.exp(-logSpan * fraction);
    const binPosition = Math.min(lastBin, frequencyHz / spectrum.binHz);
    const lowerBin = Math.floor(binPosition);
    const upperBin = Math.min(lastBin, lowerBin + 1);
    const interpolation = binPosition - lowerBin;
    const lower = Math.max(0, spectrum.magnitudes[lowerBin] ?? 0);
    const upper = Math.max(0, spectrum.magnitudes[upperBin] ?? 0);
    const magnitude = lower + (upper - lower) * interpolation;
    const db = magnitude > 0 ? 20 * Math.log10(magnitude) : -Infinity;
    const intensity = Math.max(0, Math.min(255, ((db - resolved.floorDb) / dbRange) * 255));
    output[row] = Math.round(intensity);
  }
  return output;
}

/** A bounded scrolling history. snapshot() is row-major and oldest-to-newest (left-to-right). */
export class SpectrogramHistory {
  private readonly columns: Uint8Array;
  private writeIndex = 0;
  private count = 0;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    if (!Number.isInteger(width) || width < 1 || width > 8192 ||
        !Number.isInteger(height) || height < 2 || height > 4096) {
      throw new RangeError('Розмір буфера спектрограми некоректний.');
    }
    this.columns = new Uint8Array(width * height);
  }

  get length(): number {
    return this.count;
  }

  push(column: ArrayLike<number>): void {
    if (column.length !== this.height) {
      throw new RangeError('Висота стовпця не відповідає буферу спектрограми.');
    }
    const offset = this.writeIndex * this.height;
    for (let row = 0; row < this.height; row += 1) {
      const value = Number(column[row]);
      this.columns[offset + row] = Number.isFinite(value)
        ? Math.max(0, Math.min(255, Math.round(value)))
        : 0;
    }
    this.writeIndex = (this.writeIndex + 1) % this.width;
    this.count = Math.min(this.width, this.count + 1);
  }

  /** Copies the visible raster to a row-major Uint8Array, left-padding unused history with zero. */
  snapshot(target: Uint8Array = new Uint8Array(this.width * this.height)): Uint8Array {
    const size = this.width * this.height;
    if (target.length < size) {
      throw new RangeError('Цільовий растр замалий для спектрограми.');
    }
    target.fill(0, 0, size);
    const padding = this.width - this.count;
    const oldest = (this.writeIndex - this.count + this.width) % this.width;
    for (let column = 0; column < this.count; column += 1) {
      const sourceColumn = (oldest + column) % this.width;
      const destinationX = padding + column;
      for (let row = 0; row < this.height; row += 1) {
        target[row * this.width + destinationX] =
          this.columns[sourceColumn * this.height + row]!;
      }
    }
    return target.subarray(0, size);
  }

  clear(): void {
    this.columns.fill(0);
    this.writeIndex = 0;
    this.count = 0;
  }
}
