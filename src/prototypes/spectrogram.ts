/**
 * Spectrogram: frequency against time, magnitude as brightness.
 *
 * The oscillogram answers "what shape is one period" and the pitch history answers "where
 * am I". Neither shows *why* two instruments sound different at the same pitch. A
 * spectrogram does, because it keeps every harmonic and shows how each one moves.
 *
 * Pure functions only: samples in, numbers out. Drawing belongs to the page.
 */

export interface SpectrogramFrame {
  /** Magnitude per frequency bin, in dB, already floored at the display range. */
  magnitudesDb: Float32Array;
  /** Centre of the frame in seconds from the start of the buffer. */
  timeSeconds: number;
}

export interface Spectrogram {
  frames: SpectrogramFrame[];
  /** Hz per bin. */
  binWidthHz: number;
  /** Lowest and highest frequency actually kept, Hz. */
  minFrequencyHz: number;
  maxFrequencyHz: number;
  /** Display floor and ceiling, dB. Values outside are clamped. */
  floorDb: number;
  ceilingDb: number;
  sampleRateHz: number;
}

export interface SpectrogramOptions {
  /** Samples per analysis window. Power of two. Default 1024. */
  windowSize?: number;
  /** Samples between successive windows. Default windowSize / 4. */
  hopSize?: number;
  /** Lowest frequency to keep, Hz. Default 80. */
  minFrequencyHz?: number;
  /** Highest frequency to keep, Hz. Default 6000. */
  maxFrequencyHz?: number;
  /** Magnitude floor for display, dB. Default -90. */
  floorDb?: number;
  /** Magnitude ceiling for display, dB. Default 0, i.e. full scale. */
  ceilingDb?: number;
}

const DEFAULT_OPTIONS: Required<SpectrogramOptions> = {
  windowSize: 1024,
  hopSize: 256,
  minFrequencyHz: 80,
  maxFrequencyHz: 6_000,
  floorDb: -90,
  // Full scale, not -10: a ceiling below the level of ordinary signals flattens every
  // peak to the same value, and then the order of the harmonics means nothing.
  ceilingDb: 0,
};

/** Hann window, so a tone in the middle of a bin does not smear into its neighbours. */
function hannWindow(size: number): Float32Array {
  const window = new Float32Array(size);
  for (let index = 0; index < size; index += 1) {
    window[index] = 0.5 * (1 - Math.cos((2 * Math.PI * index) / (size - 1)));
  }
  return window;
}

/**
 * In-place iterative radix-2 FFT. Real input is placed in the real part with the
 * imaginary part zeroed; the caller reads the first half of the result.
 */
function fft(real: Float32Array, imaginary: Float32Array): void {
  const size = real.length;
  if (size !== imaginary.length || (size & (size - 1)) !== 0) {
    throw new RangeError('Розмір вікна мусить бути степенем двійки.');
  }

  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j]!, real[i]!];
      [imaginary[i], imaginary[j]] = [imaginary[j]!, imaginary[i]!];
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);
    for (let start = 0; start < size; start += length) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < length / 2; k += 1) {
        const even = start + k;
        const odd = even + length / 2;
        const oddReal = real[odd]! * wr - imaginary[odd]! * wi;
        const oddImaginary = real[odd]! * wi + imaginary[odd]! * wr;
        real[odd] = real[even]! - oddReal;
        imaginary[odd] = imaginary[even]! - oddImaginary;
        real[even] = real[even]! + oddReal;
        imaginary[even] = imaginary[even]! + oddImaginary;
        const nextReal = wr * stepReal - wi * stepImaginary;
        wi = wr * stepImaginary + wi * stepReal;
        wr = nextReal;
      }
    }
  }
}

/**
 * Build a spectrogram from a block of samples.
 *
 * Returns an empty frame list for a buffer shorter than one window rather than a
 * half-filled picture: a spectrogram of nothing looks exactly like a silent note.
 */
export function computeSpectrogram(
  samples: Float32Array,
  sampleRateHz: number,
  options: SpectrogramOptions = {},
): Spectrogram {
  const settings = { ...DEFAULT_OPTIONS, ...options };
  const { windowSize, hopSize, minFrequencyHz, maxFrequencyHz, floorDb, ceilingDb } = settings;

  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new RangeError('Частота дискретизації мусить бути додатною.');
  }
  if (hopSize <= 0 || hopSize > windowSize) {
    throw new RangeError('Крок мусить бути додатним і не більшим за вікно.');
  }

  const binWidthHz = sampleRateHz / windowSize;
  const firstBin = Math.max(1, Math.floor(minFrequencyHz / binWidthHz));
  const lastBin = Math.min(windowSize / 2 - 1, Math.ceil(maxFrequencyHz / binWidthHz));
  const bins = Math.max(0, lastBin - firstBin + 1);

  const result: Spectrogram = {
    frames: [],
    binWidthHz,
    minFrequencyHz: firstBin * binWidthHz,
    maxFrequencyHz: lastBin * binWidthHz,
    floorDb,
    ceilingDb,
    sampleRateHz,
  };

  if (bins === 0 || samples.length < windowSize) return result;

  const window = hannWindow(windowSize);
  const real = new Float32Array(windowSize);
  const imaginary = new Float32Array(windowSize);
  // Full scale of the window, so a unit sine reads 0 dB rather than an arbitrary number.
  const reference = (windowSize / 2) * 0.5;

  for (let start = 0; start + windowSize <= samples.length; start += hopSize) {
    for (let index = 0; index < windowSize; index += 1) {
      real[index] = samples[start + index]! * window[index]!;
      imaginary[index] = 0;
    }
    fft(real, imaginary);

    const magnitudesDb = new Float32Array(bins);
    for (let bin = 0; bin < bins; bin += 1) {
      const source = firstBin + bin;
      const magnitude = Math.hypot(real[source]!, imaginary[source]!) / reference;
      const db = 20 * Math.log10(magnitude + 1e-12);
      magnitudesDb[bin] = Math.min(ceilingDb, Math.max(floorDb, db));
    }

    result.frames.push({
      magnitudesDb,
      timeSeconds: (start + windowSize / 2) / sampleRateHz,
    });
  }

  return result;
}

export interface SpectrogramPixel {
  /** Column index, 0 = earliest frame. */
  column: number;
  /** Row index, 0 = lowest frequency. */
  row: number;
  /** 0..1 brightness after the dB range has been mapped. */
  brightness: number;
}

/**
 * Flatten a spectrogram into pixels for a canvas.
 *
 * Frequency runs bottom-to-top because that is how musicians read a pitch axis; the
 * caller draws row 0 at the bottom of its rectangle.
 */
export function spectrogramPixels(spectrogram: Spectrogram): SpectrogramPixel[] {
  const { frames, floorDb, ceilingDb } = spectrogram;
  if (frames.length === 0) return [];
  const bins = frames[0]!.magnitudesDb.length;
  const span = Math.max(1e-9, ceilingDb - floorDb);
  const pixels: SpectrogramPixel[] = [];

  for (let column = 0; column < frames.length; column += 1) {
    const magnitudes = frames[column]!.magnitudesDb;
    for (let row = 0; row < bins; row += 1) {
      const brightness = (magnitudes[row]! - floorDb) / span;
      pixels.push({
        column,
        row,
        brightness: Math.min(1, Math.max(0, brightness)),
      });
    }
  }

  return pixels;
}

/** Frequency of a row, so the caller can label the axis without re-deriving it. */
export function rowFrequencyHz(spectrogram: Spectrogram, row: number): number {
  return spectrogram.minFrequencyHz + row * spectrogram.binWidthHz;
}

/**
 * Which harmonic rows carry the most energy. Useful to tell "one strong fundamental"
 * from "rich in harmonics" without the reader counting pixels.
 */
export function dominantHarmonics(spectrogram: Spectrogram, count = 5): number[] {
  if (spectrogram.frames.length === 0) return [];
  const bins = spectrogram.frames[0]!.magnitudesDb.length;
  const total = new Float64Array(bins);
  for (const frame of spectrogram.frames) {
    for (let row = 0; row < bins; row += 1) total[row] += frame.magnitudesDb[row]!;
  }

  // Only local maxima count. Sorting raw bins by energy returns the window's sidelobes as
  // if they were harmonics — the rows either side of a strong peak are loud by leakage,
  // not because the instrument produces them.
  const candidates: number[] = [];
  for (let row = 1; row < bins - 1; row += 1) {
    if (total[row]! >= total[row - 1]! && total[row]! >= total[row + 1]!) candidates.push(row);
  }
  candidates.sort((a, b) => total[b]! - total[a]!);

  // A harmonic is at least two bins from its neighbour here; closer than that is leakage.
  const separationBins = 2;
  const chosen: number[] = [];
  for (const row of candidates) {
    if (chosen.some((other) => Math.abs(other - row) < separationBins)) continue;
    chosen.push(row);
    if (chosen.length === count) break;
  }

  return chosen.map((row) => rowFrequencyHz(spectrogram, row));
}
