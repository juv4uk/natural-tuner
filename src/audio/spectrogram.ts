import { computeSpectrum } from './spectrum';

export interface SpectrogramOptions {
  /** Power-of-two FFT window. Defaults to 4096 samples. */
  windowSize?: number;
  /** Distance between adjacent FFT windows. Defaults to windowSize / 4. */
  hopSize?: number;
  /** Lowest displayed frequency in hertz. Defaults to 0. */
  minFrequencyHz?: number;
  /** Highest displayed frequency in hertz. Defaults to Nyquist. */
  maxFrequencyHz?: number;
  /** Lowest magnitude shown by the renderer, in dBFS. Defaults to -96 dB. */
  floorDb?: number;
  /** Magnitude ceiling in dBFS. Defaults to 0 dB. */
  ceilingDb?: number;
  /** Hard cap on retained time columns. Defaults to 240. */
  maxFrames?: number;
}

export interface SpectrogramFrame {
  /** Time at the centre of this FFT window, relative to the input buffer. */
  timeSeconds: number;
  /** Magnitude of each frequency bin, in dBFS and clamped to the configured range. */
  magnitudesDb: Float32Array;
}

export interface SpectrogramData {
  sampleRateHz: number;
  windowSize: number;
  hopSize: number;
  binHz: number;
  firstBin: number;
  frequencyMinHz: number;
  frequencyMaxHz: number;
  floorDb: number;
  ceilingDb: number;
  frames: SpectrogramFrame[];
}

const DEFAULT_MAX_FRAMES = 240;
const MIN_WINDOW_SIZE = 512;
const MAX_WINDOW_SIZE = 32_768;

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value > 0 && (value & (value - 1)) === 0;
}

function assertFiniteSamples(samples: Float32Array): void {
  for (let index = 0; index < samples.length; index += 1) {
    if (!Number.isFinite(samples[index])) {
      throw new TypeError(`PCM sample ${index} must be finite.`);
    }
  }
}

/**
 * Build a bounded short-time Fourier transform from mono PCM samples.
 *
 * Each returned frame is one Hann-windowed FFT. The implementation delegates
 * the FFT itself to computeSpectrum(), so the spectrogram and the ordinary
 * spectrum view share the same normalization and frequency-bin convention.
 *
 * Returns null when the input cannot provide even one complete FFT window.
 */
export function buildSpectrogram(
  samples: Float32Array,
  sampleRateHz: number,
  options: SpectrogramOptions = {},
): SpectrogramData | null {
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) return null;

  const windowSize = options.windowSize ?? 4096;
  if (
    !isPowerOfTwo(windowSize) ||
    windowSize < MIN_WINDOW_SIZE ||
    windowSize > MAX_WINDOW_SIZE
  ) {
    throw new RangeError(`windowSize must be a power of two from ${MIN_WINDOW_SIZE} to ${MAX_WINDOW_SIZE}.`);
  }

  const hopSize = options.hopSize ?? Math.floor(windowSize / 4);
  if (!Number.isInteger(hopSize) || hopSize < 1 || hopSize > windowSize) {
    throw new RangeError('hopSize must be an integer from 1 to windowSize.');
  }

  const maxFrames = options.maxFrames ?? DEFAULT_MAX_FRAMES;
  if (!Number.isInteger(maxFrames) || maxFrames < 1 || maxFrames > 4096) {
    throw new RangeError('maxFrames must be an integer from 1 to 4096.');
  }

  const nyquistHz = sampleRateHz / 2;
  const requestedMinHz = options.minFrequencyHz ?? 0;
  const requestedMaxHz = options.maxFrequencyHz ?? nyquistHz;
  if (
    !Number.isFinite(requestedMinHz) ||
    !Number.isFinite(requestedMaxHz) ||
    requestedMinHz < 0 ||
    requestedMaxHz > nyquistHz ||
    requestedMaxHz <= requestedMinHz
  ) {
    throw new RangeError('Frequency range must be finite, ordered, and within the Nyquist limit.');
  }

  const floorDb = options.floorDb ?? -96;
  const ceilingDb = options.ceilingDb ?? 0;
  if (
    !Number.isFinite(floorDb) ||
    !Number.isFinite(ceilingDb) ||
    ceilingDb <= floorDb
  ) {
    throw new RangeError('ceilingDb must be finite and greater than floorDb.');
  }

  if (samples.length < windowSize) return null;
  assertFiniteSamples(samples);

  const frameCount = Math.floor((samples.length - windowSize) / hopSize) + 1;
  const firstFrameIndex = Math.max(0, frameCount - maxFrames);
  const amplitudeFloor = 10 ** (floorDb / 20);
  const frames: SpectrogramFrame[] = [];
  let binHz = 0;
  let firstBin = 0;
  let frequencyMinHz = 0;
  let frequencyMaxHz = 0;

  for (let frameIndex = firstFrameIndex; frameIndex < frameCount; frameIndex += 1) {
    const start = frameIndex * hopSize;
    const frameSamples = samples.subarray(start, start + windowSize);
    const spectrum = computeSpectrum(frameSamples, sampleRateHz, { maxSize: windowSize });
    if (!spectrum || spectrum.fftSize !== windowSize) continue;

    binHz = spectrum.binHz;
    firstBin = Math.max(0, Math.ceil(requestedMinHz / binHz));
    const lastBin = Math.min(
      spectrum.magnitudes.length - 1,
      Math.floor(requestedMaxHz / binHz),
    );
    if (lastBin < firstBin) {
      throw new RangeError('The selected frequency range contains no FFT bins.');
    }

    frequencyMinHz = firstBin * binHz;
    frequencyMaxHz = lastBin * binHz;
    const magnitudesDb = new Float32Array(lastBin - firstBin + 1);

    for (let bin = firstBin; bin <= lastBin; bin += 1) {
      const magnitude = spectrum.magnitudes[bin] ?? 0;
      const db = 20 * Math.log10(Math.max(magnitude, amplitudeFloor));
      magnitudesDb[bin - firstBin] = Math.max(floorDb, Math.min(ceilingDb, db));
    }

    frames.push({
      timeSeconds: (start + windowSize / 2) / sampleRateHz,
      magnitudesDb,
    });
  }

  if (frames.length === 0) return null;

  return {
    sampleRateHz,
    windowSize,
    hopSize,
    binHz,
    firstBin,
    frequencyMinHz,
    frequencyMaxHz,
    floorDb,
    ceilingDb,
    frames,
  };
}

/** Convert a dBFS value to a normalized 0..1 display intensity. */
export function spectrogramIntensity(
  magnitudeDb: number,
  floorDb = -96,
  ceilingDb = 0,
): number {
  if (!Number.isFinite(floorDb) || !Number.isFinite(ceilingDb) || ceilingDb <= floorDb) {
    throw new RangeError('ceilingDb must be finite and greater than floorDb.');
  }
  if (!Number.isFinite(magnitudeDb)) return 0;
  return Math.max(0, Math.min(1, (magnitudeDb - floorDb) / (ceilingDb - floorDb)));
}
