import { computeSpectrum } from '../audio/spectrum';

export interface SpectrogramFrame {
  /** Centre of the analysis window, seconds from the source start. */
  timeSeconds: number;
  /** dBFS levels for bins 0 .. fftSize / 2 - 1. */
  levelsDb: Float32Array;
}

export interface Spectrogram {
  sampleRateHz: number;
  fftSize: number;
  hopSize: number;
  binHz: number;
  minDecibels: number;
  maxDecibels: number;
  frames: SpectrogramFrame[];
}

export interface SpectrogramOptions {
  /** Power-of-two STFT window, 512..16384 samples. Default 4096. */
  frameSize?: number;
  /** Distance between consecutive windows. Default frameSize / 4. */
  hopSize?: number;
  /** Display floor in dBFS. Default -90. */
  minDecibels?: number;
  /** Display ceiling in dBFS. Default 0. */
  maxDecibels?: number;
  /** Maximum number of newest columns retained. Default 512. */
  maxFrames?: number;
  /** Timestamp origin for streaming callers. Default 0. */
  startTimeSeconds?: number;
}

const DEFAULT_MIN_DB = -90;
const DEFAULT_MAX_DB = 0;

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && (value & (value - 1)) === 0;
}

function validateOptions(options: SpectrogramOptions): Required<SpectrogramOptions> {
  const frameSize = options.frameSize ?? 4096;
  const hopSize = options.hopSize ?? Math.floor(frameSize / 4);
  const minDecibels = options.minDecibels ?? DEFAULT_MIN_DB;
  const maxDecibels = options.maxDecibels ?? DEFAULT_MAX_DB;
  const maxFrames = options.maxFrames ?? 512;
  const startTimeSeconds = options.startTimeSeconds ?? 0;

  if (!isPowerOfTwo(frameSize) || frameSize < 512 || frameSize > 16_384) {
    throw new RangeError('Розмір STFT-вікна має бути степенем двійки від 512 до 16384.');
  }
  if (!Number.isInteger(hopSize) || hopSize < 1 || hopSize > frameSize) {
    throw new RangeError('Крок STFT має бути цілим числом у межах 1..frameSize.');
  }
  if (!Number.isFinite(minDecibels) || !Number.isFinite(maxDecibels) || minDecibels >= maxDecibels) {
    throw new RangeError('Межі dBFS мають бути скінченними числами, min < max.');
  }
  if (!Number.isInteger(maxFrames) || maxFrames < 1) {
    throw new RangeError('maxFrames має бути додатним цілим числом.');
  }
  if (!Number.isFinite(startTimeSeconds)) {
    throw new RangeError('Початковий час має бути скінченним числом.');
  }

  return { frameSize, hopSize, minDecibels, maxDecibels, maxFrames, startTimeSeconds };
}

/**
 * Short-time Fourier transform over a bounded PCM buffer.
 *
 * Every column reuses the app's canonical Hann-windowed FFT. Magnitudes are
 * converted to dBFS against digital full scale; frames are not independently
 * normalised, so a quieter note remains visibly quieter than a louder one.
 * Only complete windows are used, and the newest maxFrames columns are retained.
 *
 * This is spectral analysis only. It does not estimate a fundamental frequency,
 * assign note names, or modify the tuner's existing pitch-tracking pipeline.
 */
export function computeSpectrogram(
  samples: Float32Array,
  sampleRateHz: number,
  options: SpectrogramOptions = {},
): Spectrogram | null {
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) return null;

  const validated = validateOptions(options);
  const {
    frameSize,
    hopSize,
    minDecibels,
    maxDecibels,
    maxFrames,
    startTimeSeconds,
  } = validated;

  if (samples.length < frameSize) return null;

  const totalFrames = Math.floor((samples.length - frameSize) / hopSize) + 1;
  const firstFrame = Math.max(0, totalFrames - maxFrames);
  const frames: SpectrogramFrame[] = [];
  let binHz = sampleRateHz / frameSize;

  for (let frameIndex = firstFrame; frameIndex < totalFrames; frameIndex += 1) {
    const start = frameIndex * hopSize;
    const frameSamples = samples.subarray(start, start + frameSize);
    const spectrum = computeSpectrum(frameSamples, sampleRateHz, { maxSize: frameSize });
    if (!spectrum) continue;

    binHz = spectrum.binHz;
    const levelsDb = new Float32Array(spectrum.magnitudes.length);
    for (let bin = 0; bin < spectrum.magnitudes.length; bin += 1) {
      const magnitude = spectrum.magnitudes[bin]!;
      const db = magnitude > 0 ? 20 * Math.log10(magnitude) : minDecibels;
      levelsDb[bin] = Math.max(minDecibels, Math.min(maxDecibels, db));
    }

    frames.push({
      timeSeconds: startTimeSeconds + (start + frameSize / 2) / sampleRateHz,
      levelsDb,
    });
  }

  if (frames.length === 0) return null;

  return {
    sampleRateHz,
    fftSize: frameSize,
    hopSize,
    binHz,
    minDecibels,
    maxDecibels,
    frames,
  };
}
