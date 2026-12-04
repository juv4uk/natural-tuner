import { computeSpectrum } from '../audio/spectrum';

export type SpectrogramScale = 'linear' | 'log';

export interface SpectrogramFrame {
  /** Sample index at the start of this FFT window. */
  startSample: number;
  /** Centre of the FFT window, measured from the start of the recording. */
  timeMs: number;
  /** Linear magnitudes, with the same normalisation as computeSpectrum(). */
  magnitudes: Float32Array;
}

export interface Spectrogram {
  sampleRateHz: number;
  fftSize: number;
  hopSize: number;
  binHz: number;
  durationMs: number;
  frames: SpectrogramFrame[];
}

export interface SpectrogramOptions {
  /** Power of two from 512 through 8192. */
  fftSize?: number;
  /** Distance between adjacent FFT windows, in samples. */
  hopSize?: number;
  /** Bound memory and rendering work for long recordings. */
  maxFrames?: number;
}

export interface SpectrogramRasterOptions {
  width?: number;
  height?: number;
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  minDb?: number;
  maxDb?: number;
  frequencyScale?: SpectrogramScale;
}

export interface SpectrogramRaster {
  width: number;
  height: number;
  /** Greyscale RGBA pixels; low energy is black and high energy is white. */
  data: Uint8ClampedArray;
  minFrequencyHz: number;
  maxFrequencyHz: number;
  minDb: number;
  maxDb: number;
  frequencyScale: SpectrogramScale;
}

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value >= 512 && value <= 8192 &&
    (value & (value - 1)) === 0;
}

function validateOptions(options: SpectrogramOptions): Required<SpectrogramOptions> {
  const fftSize = options.fftSize ?? 2048;
  const hopSize = options.hopSize ?? Math.floor(fftSize / 4);
  const maxFrames = options.maxFrames ?? 512;

  if (!isPowerOfTwo(fftSize)) {
    throw new RangeError('Розмір FFT має бути степенем двійки від 512 до 8192.');
  }
  if (!Number.isInteger(hopSize) || hopSize < 1 || hopSize > fftSize) {
    throw new RangeError('Крок спектрограми має бути цілим числом у межах 1…fftSize.');
  }
  if (!Number.isInteger(maxFrames) || maxFrames < 1 || maxFrames > 4096) {
    throw new RangeError('Кількість кадрів має бути цілим числом у межах 1…4096.');
  }
  return { fftSize, hopSize, maxFrames };
}

/**
 * Build a bounded time-frequency matrix from mono PCM.
 *
 * The FFT itself is deliberately delegated to the application's existing
 * computeSpectrum() implementation. This module owns only framing, time
 * coordinates and the display raster; it is not a pitch detector.
 */
export function computeSpectrogram(
  samples: Float32Array,
  sampleRateHz: number,
  options: SpectrogramOptions = {},
): Spectrogram | null {
  const settings = validateOptions(options);
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0 || samples.length < settings.fftSize) {
    return null;
  }

  const possibleFrames = Math.floor((samples.length - settings.fftSize) / settings.hopSize) + 1;
  const frameCount = Math.min(possibleFrames, settings.maxFrames);
  const frames: SpectrogramFrame[] = [];

  for (let frame = 0; frame < frameCount; frame += 1) {
    const frameIndex = frameCount === 1
      ? possibleFrames - 1
      : Math.round((frame * (possibleFrames - 1)) / (frameCount - 1));
    const startSample = frameIndex * settings.hopSize;
    const window = samples.subarray(startSample, startSample + settings.fftSize);
    const spectrum = computeSpectrum(window, sampleRateHz, { maxSize: settings.fftSize });
    if (!spectrum) continue;

    const magnitudes = Float32Array.from(spectrum.magnitudes);
    frames.push({
      startSample,
      timeMs: ((startSample + settings.fftSize / 2) / sampleRateHz) * 1000,
      magnitudes,
    });
  }

  if (frames.length === 0) return null;
  return {
    sampleRateHz,
    fftSize: settings.fftSize,
    hopSize: settings.hopSize,
    binHz: sampleRateHz / settings.fftSize,
    durationMs: (samples.length / sampleRateHz) * 1000,
    frames,
  };
}

/** Convert linear magnitude to dBFS-like display units with an explicit floor. */
export function magnitudeToDb(
  magnitude: number,
  floorDb = -100,
  referenceMagnitude = 1,
): number {
  if (!Number.isFinite(floorDb) || floorDb >= 0) {
    throw new RangeError('Нижня межа dB має бути скінченною та від’ємною.');
  }
  if (!Number.isFinite(referenceMagnitude) || referenceMagnitude <= 0) {
    throw new RangeError('Опорна амплітуда має бути додатною.');
  }
  if (!Number.isFinite(magnitude) || magnitude <= 0) return floorDb;
  return Math.max(floorDb, 20 * Math.log10(magnitude / referenceMagnitude));
}

function frequencyAtRow(
  row: number,
  height: number,
  minFrequencyHz: number,
  maxFrequencyHz: number,
  scale: SpectrogramScale,
): number {
  const position = height <= 1 ? 0 : row / (height - 1);
  if (scale === 'log') {
    return maxFrequencyHz * Math.pow(minFrequencyHz / maxFrequencyHz, position);
  }
  return maxFrequencyHz + (minFrequencyHz - maxFrequencyHz) * position;
}

/**
 * Resample the time-frequency matrix to a bounded RGBA image for Canvas/ImageData.
 * The highest frequency is at the top, time runs left to right.
 */
export function buildSpectrogramRaster(
  spectrogram: Spectrogram,
  options: SpectrogramRasterOptions = {},
): SpectrogramRaster {
  const width = options.width ?? spectrogram.frames.length;
  const height = options.height ?? 256;
  const nyquistHz = spectrogram.sampleRateHz / 2;
  const highestBinHz = spectrogram.binHz * (spectrogram.fftSize / 2 - 1);
  const minFrequencyHz = options.minFrequencyHz ?? Math.max(20, spectrogram.binHz);
  const maxFrequencyHz = options.maxFrequencyHz ?? Math.min(nyquistHz, highestBinHz);
  const minDb = options.minDb ?? -90;
  const maxDb = options.maxDb ?? 0;
  const frequencyScale = options.frequencyScale ?? 'log';

  if (!Number.isInteger(width) || width < 1 || width > 4096 ||
      !Number.isInteger(height) || height < 1 || height > 2048) {
    throw new RangeError('Розміри растра мають бути цілими: ширина 1…4096, висота 1…2048.');
  }
  if (!(minFrequencyHz > 0) || !(maxFrequencyHz > minFrequencyHz) ||
      maxFrequencyHz > nyquistHz || !Number.isFinite(maxFrequencyHz)) {
    throw new RangeError('Діапазон частот має бути додатним і не перевищувати частоту Найквіста.');
  }
  if (!Number.isFinite(minDb) || !Number.isFinite(maxDb) || maxDb <= minDb) {
    throw new RangeError('Діапазон dB має зростати від minDb до maxDb.');
  }
  if (frequencyScale !== 'linear' && frequencyScale !== 'log') {
    throw new RangeError('Невідома шкала частот.');
  }
  if (spectrogram.frames.length === 0) {
    throw new RangeError('Спектрограма не містить кадрів.');
  }

  const data = new Uint8ClampedArray(width * height * 4);
  const maxBin = spectrogram.fftSize / 2 - 1;

  for (let x = 0; x < width; x += 1) {
    const frameIndex = width === 1
      ? spectrogram.frames.length - 1
      : Math.round((x * (spectrogram.frames.length - 1)) / (width - 1));
    const magnitudes = spectrogram.frames[frameIndex]!.magnitudes;

    for (let y = 0; y < height; y += 1) {
      const frequencyHz = frequencyAtRow(y, height, minFrequencyHz, maxFrequencyHz, frequencyScale);
      const bin = Math.max(0, Math.min(maxBin, Math.round(frequencyHz / spectrogram.binHz)));
      const db = magnitudeToDb(magnitudes[bin] ?? 0, minDb);
      const level = Math.max(0, Math.min(1, (db - minDb) / (maxDb - minDb)));
      const intensity = Math.round(level * 255);
      const pixel = (y * width + x) * 4;
      data[pixel] = intensity;
      data[pixel + 1] = intensity;
      data[pixel + 2] = intensity;
      data[pixel + 3] = 255;
    }
  }

  return {
    width, height, data, minFrequencyHz, maxFrequencyHz, minDb, maxDb, frequencyScale,
  };
}
