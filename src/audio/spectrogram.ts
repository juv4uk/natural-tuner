import { computeSpectrum, type Spectrum } from './spectrum';

export interface SpectrogramFrame {
  /** Monotonic capture time in milliseconds. */
  atMs: number;
  sampleRateHz: number;
  fftSize: number;
  /** Frequency represented by one FFT bin. */
  binHz: number;
  /** First stored bin; bin zero (DC) is intentionally omitted. */
  firstBin: 1;
  /** Magnitude in dBFS, one value for every stored frequency bin. */
  magnitudesDb: Float32Array;
  floorDb: number;
}

export interface SpectrogramOptions {
  /** Largest power-of-two FFT size to use. Defaults to 8192. */
  maxSize?: number;
  /** Display floor in dBFS. Defaults to -96 dBFS. */
  floorDb?: number;
}

export interface SpectrogramHistoryOptions extends SpectrogramOptions {
  /** Number of time frames retained. Defaults to 240. */
  maxFrames?: number;
}

const DEFAULT_MAX_SIZE = 8192;
const DEFAULT_FLOOR_DB = -96;
const DEFAULT_MAX_FRAMES = 240;

function validateOptions(options: SpectrogramOptions): Required<SpectrogramOptions> {
  const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE;
  const floorDb = options.floorDb ?? DEFAULT_FLOOR_DB;

  if (!Number.isSafeInteger(maxSize) || maxSize < 512) {
    throw new RangeError('maxSize must be an integer of at least 512.');
  }
  if (!Number.isFinite(floorDb) || floorDb >= 0) {
    throw new RangeError('floorDb must be a finite negative number.');
  }

  return { maxSize, floorDb };
}

/**
 * Build one short-time magnitude spectrum from the newest PCM window.
 *
 * The existing Hann-windowed FFT is reused. A mean/DC estimate is removed
 * before windowing so a microphone offset cannot leak into the first visible
 * frequency bins. Values are absolute dBFS magnitudes (not normalised
 * independently per frame), so brightness can be compared over time.
 */
/**
 * Convert an already-computed FFT frame without running a second FFT.
 *
 * Use this when another audio analysis (for example the harmonic table) already
 * owns the current FFT result. The caller is responsible for centering PCM
 * before that FFT when its capture path can contain a DC offset.
 */
export function spectrogramFrameFromSpectrum(
  spectrum: Spectrum,
  sampleRateHz: number,
  atMs: number,
  options: SpectrogramOptions = {},
): SpectrogramFrame | null {
  if (!Number.isFinite(atMs) || atMs < 0) {
    throw new RangeError('atMs must be a finite non-negative timestamp.');
  }

  const validated = validateOptions(options);
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0 ||
      !Number.isFinite(spectrum.binHz) || spectrum.binHz <= 0 ||
      !Number.isSafeInteger(spectrum.fftSize) || spectrum.fftSize < 2 ||
      spectrum.magnitudes.length < 2) {
    return null;
  }

  const floorMagnitude = 10 ** (validated.floorDb / 20);
  const magnitudesDb = new Float32Array(spectrum.magnitudes.length - 1);
  for (let bin = 1; bin < spectrum.magnitudes.length; bin += 1) {
    const magnitude = spectrum.magnitudes[bin]!;
    if (!Number.isFinite(magnitude) || magnitude < 0) return null;
    magnitudesDb[bin - 1] = 20 * Math.log10(Math.max(magnitude, floorMagnitude));
  }

  return {
    atMs,
    sampleRateHz,
    fftSize: spectrum.fftSize,
    binHz: spectrum.binHz,
    firstBin: 1,
    magnitudesDb,
    floorDb: validated.floorDb,
  };
}

export function computeSpectrogramFrame(
  samples: Float32Array,
  sampleRateHz: number,
  atMs: number,
  options: SpectrogramOptions = {},
): SpectrogramFrame | null {
  if (!Number.isFinite(atMs) || atMs < 0) {
    throw new RangeError('atMs must be a finite non-negative timestamp.');
  }

  const validated = validateOptions(options);
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) return null;

  let mean = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index]!;
    if (!Number.isFinite(sample)) return null;
    mean += sample;
  }
  if (samples.length === 0) return null;
  mean /= samples.length;

  const centredSamples = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    centredSamples[index] = samples[index]! - mean;
  }

  const spectrum = computeSpectrum(centredSamples, sampleRateHz, { maxSize: validated.maxSize });
  return spectrum
    ? spectrogramFrameFromSpectrum(spectrum, sampleRateHz, atMs, validated)
    : null;
}

/**
 * A bounded, chronological ring buffer of spectral frames.
 *
 * If the audio sample rate or FFT size changes, old frames are discarded:
 * mixing unlike frequency-bin grids would make a spectrogram misleading.
 */
export class SpectrogramHistory {
  private readonly options: Required<SpectrogramHistoryOptions>;
  private readonly buffer: Array<SpectrogramFrame | undefined>;
  private start = 0;
  private size = 0;
  private lastAtMs: number | null = null;
  private configuration: string | null = null;

  constructor(options: SpectrogramHistoryOptions = {}) {
    const spectral = validateOptions(options);
    const maxFrames = options.maxFrames ?? DEFAULT_MAX_FRAMES;
    if (!Number.isSafeInteger(maxFrames) || maxFrames < 1 || maxFrames > 4096) {
      throw new RangeError('maxFrames must be an integer between 1 and 4096.');
    }

    this.options = { ...spectral, maxFrames };
    this.buffer = new Array<SpectrogramFrame | undefined>(maxFrames);
  }

  get frameCount(): number {
    return this.size;
  }

  push(samples: Float32Array, sampleRateHz: number, atMs: number): SpectrogramFrame | null {
    this.assertTimestamp(atMs);
    const frame = computeSpectrogramFrame(samples, sampleRateHz, atMs, this.options);
    return frame ? this.storeFrame(frame) : null;
  }

  /** Store a spectrum already computed by another analysis; no second FFT is run. */
  pushSpectrum(spectrum: Spectrum, sampleRateHz: number, atMs: number): SpectrogramFrame | null {
    this.assertTimestamp(atMs);
    const frame = spectrogramFrameFromSpectrum(spectrum, sampleRateHz, atMs, this.options);
    return frame ? this.storeFrame(frame) : null;
  }

  /** Oldest-to-newest frame references; treat the returned frames as read-only. */
  getFrames(): readonly SpectrogramFrame[] {
    const frames: SpectrogramFrame[] = [];
    for (let index = 0; index < this.size; index += 1) {
      const frame = this.buffer[(this.start + index) % this.options.maxFrames];
      if (frame) frames.push(frame);
    }
    return frames;
  }

  clear(): void {
    this.clearFrames();
    this.lastAtMs = null;
    this.configuration = null;
  }

  private assertTimestamp(atMs: number): void {
    if (!Number.isFinite(atMs) || atMs < 0) {
      throw new RangeError('atMs must be a finite non-negative timestamp.');
    }
    if (this.lastAtMs !== null && atMs <= this.lastAtMs) {
      throw new RangeError('Spectrogram timestamps must be strictly increasing.');
    }
  }

  private storeFrame(frame: SpectrogramFrame): SpectrogramFrame {
    const nextConfiguration = [
      frame.sampleRateHz,
      frame.fftSize,
      frame.floorDb,
    ].join(':');

    if (this.configuration !== null && this.configuration !== nextConfiguration) {
      this.clearFrames();
    }
    this.configuration = nextConfiguration;

    if (this.size < this.options.maxFrames) {
      const index = (this.start + this.size) % this.options.maxFrames;
      this.buffer[index] = frame;
      this.size += 1;
    } else {
      this.buffer[this.start] = frame;
      this.start = (this.start + 1) % this.options.maxFrames;
    }

    this.lastAtMs = frame.atMs;
    return frame;
  }

  private clearFrames(): void {
    this.buffer.fill(undefined);
    this.start = 0;
    this.size = 0;
  }
}
