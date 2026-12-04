/**
 * Spectrogram: frequency over time, as a scrolling image.
 *
 * A tuner's job is pitch; a spectrogram's job is everything the pitch reading hides -
 * the partials that make the tone, the breath noise between notes, the moment a note
 * starts, whether a harmonic is ringing while the fundamental has already stopped.
 *
 * The buffer is deliberately dumb: a fixed grid of columns (time) by rows
 * (frequency), each cell a level in dB. Rendering is a separate step so the same
 * data can be drawn to a canvas, exported, or tested without a DOM.
 */

import type { Spectrum } from '../audio/spectrum';

export interface SpectrogramOptions {
  /** Columns: how many past frames are kept. */
  width: number;
  /** Rows: frequency resolution of the picture. */
  height: number;
  /** Lowest frequency shown, Hz. */
  minHz: number;
  /** Highest frequency shown, Hz. */
  maxHz: number;
  /** Level mapped to black, dB. */
  minDb: number;
  /** Level mapped to full brightness, dB. */
  maxDb: number;
  /**
   * Place rows on a log scale so every octave gets the same height. Off by default:
   * a linear axis is easier to read when you care about one partial.
   */
  logFrequency?: boolean;
  /** Frame-relative partial balance or absolute digital full-scale level. */
  levelScale?: 'peak-relative' | 'dBFS';
}

export interface SpectrogramBuffer extends SpectrogramOptions {
  /** `width × height` levels in dB, row 0 = lowest frequency. */
  data: Float32Array;
  /** Column the next frame will be written to. */
  cursor: number;
  /** How many columns hold real data, up to `width`. */
  filled: number;
  /** Frames dropped because the buffer was full; the oldest are overwritten. */
  overwritten: number;
}

const MAX_SPECTROGRAM_CELLS = 1_000_000;

const DEFAULTS: Omit<SpectrogramOptions, 'minHz' | 'maxHz'> = {
  width: 220,
  height: 96,
  minDb: -80,
  maxDb: -10,
  logFrequency: true,
  levelScale: 'peak-relative',
};

export function createSpectrogramBuffer(
  options: Pick<SpectrogramOptions, 'minHz' | 'maxHz'> & Partial<SpectrogramOptions>,
): SpectrogramBuffer {
  const { minHz, maxHz } = options;
  if (!Number.isFinite(minHz) || minHz <= 0) {
    throw new RangeError('Нижня частота мусить бути додатною.');
  }
  if (!Number.isFinite(maxHz) || maxHz <= minHz) {
    throw new RangeError('Верхня частота мусить бути більшою за нижню.');
  }
  const merged = { ...DEFAULTS, ...options, minHz, maxHz };
  if (!Number.isInteger(merged.width) || merged.width < 2) {
    throw new RangeError('Ширина мусить бути цілим числом не менше 2.');
  }
  if (!Number.isInteger(merged.height) || merged.height < 2) {
    throw new RangeError('Висота мусить бути цілим числом не менше 2.');
  }
  const cellCount = merged.width * merged.height;
  if (!Number.isSafeInteger(cellCount) || cellCount > MAX_SPECTROGRAM_CELLS) {
    throw new RangeError('Розмір спектрограми перевищує ліміт памʼяті.');
  }
  if (!Number.isFinite(merged.minDb) || !Number.isFinite(merged.maxDb) || merged.maxDb <= merged.minDb) {
    throw new RangeError('Стеля рівня мусить бути вищою за підлогу.');
  }

  return {
    width: merged.width,
    height: merged.height,
    minHz: merged.minHz,
    maxHz: merged.maxHz,
    minDb: merged.minDb,
    maxDb: merged.maxDb,
    logFrequency: merged.logFrequency ?? true,
    levelScale: merged.levelScale ?? 'peak-relative',
    data: new Float32Array(merged.width * merged.height).fill(merged.minDb),
    cursor: 0,
    filled: 0,
    overwritten: 0,
  };
}

/** Which row a frequency belongs to, given the buffer's axis. */
export function rowForFrequency(buffer: SpectrogramBuffer, frequencyHz: number): number {
  const { minHz, maxHz, height, logFrequency } = buffer;
  if (!Number.isFinite(frequencyHz) || frequencyHz <= minHz) return 0;
  if (frequencyHz >= maxHz) return height - 1;

  const fraction = logFrequency
    ? Math.log(frequencyHz / minHz) / Math.log(maxHz / minHz)
    : (frequencyHz - minHz) / (maxHz - minHz);
  return Math.min(height - 1, Math.max(0, Math.round(fraction * (height - 1))));
}

/** Frequency at the centre of a row, the inverse of `rowForFrequency`. */
export function frequencyForRow(buffer: SpectrogramBuffer, row: number): number {
  const { minHz, maxHz, height, logFrequency } = buffer;
  const clamped = Math.min(height - 1, Math.max(0, row));
  const fraction = clamped / (height - 1);
  return logFrequency
    ? minHz * Math.pow(maxHz / minHz, fraction)
    : minHz + fraction * (maxHz - minHz);
}

/**
 * Write one spectrum as a column.
 *
 * Magnitudes are converted to dB relative to the strongest bin, so the picture does
 * not depend on how loud the room was: a quiet take and a loud one look the same.
 */
export function pushSpectrum(buffer: SpectrogramBuffer, spectrum: Spectrum | null): void {
  if (spectrum === null) {
    writeColumn(buffer, null);
    return;
  }

  const { magnitudes } = spectrum;
  if (!Number.isFinite(spectrum.binHz) || spectrum.binHz <= 0 || magnitudes.length < 2) {
    writeColumn(buffer, null);
    return;
  }

  // Only bins inside the visible frequency interval may affect this column.
  // Otherwise an out-of-range partial is clamped to an edge row and can also
  // become the normalisation peak, darkening every component the user can see.
  const firstBin = Math.max(1, Math.ceil(buffer.minHz / spectrum.binHz));
  const lastBin = Math.min(magnitudes.length - 1, Math.floor(buffer.maxHz / spectrum.binHz));
  if (lastBin < firstBin) {
    writeColumn(buffer, null);
    return;
  }

  let peak = 0;
  if (buffer.levelScale === 'peak-relative') {
    for (let bin = firstBin; bin <= lastBin; bin += 1) {
      const value = magnitudes[bin]!;
      if (Number.isFinite(value) && value > peak) peak = value;
    }
  }

  const column = new Float32Array(buffer.height).fill(buffer.minDb);
  for (let bin = firstBin; bin <= lastBin; bin += 1) {
    const magnitude = magnitudes[bin]!;
    if (!Number.isFinite(magnitude) || magnitude <= 0) continue;
    const row = rowForFrequency(buffer, bin * spectrum.binHz);
    // computeSpectrum normalizes its Hann window to peak amplitude: 1.0 is 0 dBFS.
    // Relative mode uses this frame's strongest visible component as 0 dB.
    const db = buffer.levelScale === 'dBFS'
      ? 20 * Math.log10(magnitude)
      : 20 * Math.log10(magnitude / peak);
    if (Number.isFinite(db) && db > column[row]!) column[row] = db;
  }
  writeColumn(buffer, column);
}

function writeColumn(buffer: SpectrogramBuffer, column: Float32Array | null): void {
  const offset = buffer.cursor * buffer.height;
  if (column === null) {
    buffer.data.fill(buffer.minDb, offset, offset + buffer.height);
  } else {
    buffer.data.set(column, offset);
  }
  buffer.cursor = (buffer.cursor + 1) % buffer.width;
  if (buffer.filled < buffer.width) {
    buffer.filled += 1;
  } else {
    buffer.overwritten += 1;
  }
}

/**
 * Colour for a level: a warm ramp from near-black through deep red and orange to
 * pale yellow. Chosen over a rainbow because it stays ordered when printed, when
 * read by a colour-blind eye, and in greyscale.
 */
export function levelToRgb(db: number, minDb: number, maxDb: number): [number, number, number] {
  const span = maxDb - minDb;
  const t = span <= 0 ? 0 : Math.min(1, Math.max(0, (db - minDb) / span));
  // Three stops: 0 -> (12, 12, 24), 0.55 -> (190, 60, 30), 1 -> (255, 236, 160).
  if (t < 0.55) {
    const k = t / 0.55;
    return [
      Math.round(12 + (190 - 12) * k),
      Math.round(12 + (60 - 12) * k),
      Math.round(24 + (30 - 24) * k),
    ];
  }
  const k = (t - 0.55) / 0.45;
  return [
    Math.round(190 + (255 - 190) * k),
    Math.round(60 + (236 - 60) * k),
    Math.round(30 + (160 - 30) * k),
  ];
}

/**
 * Render the buffer to RGBA pixels, oldest column on the left.
 *
 * Returns a `Uint8ClampedArray` ready for `ImageData`, so the same output works in a
 * browser, in a canvas in a test, and in an export.
 */
export function renderSpectrogram(buffer: SpectrogramBuffer): Uint8ClampedArray {
  const { width, height, data, minDb, maxDb } = buffer;
  const pixels = new Uint8ClampedArray(width * height * 4);

  for (let x = 0; x < width; x += 1) {
    // Oldest column first: the cursor points at the next write, which is the oldest.
    const column = (buffer.cursor + x) % width;
    for (let y = 0; y < height; y += 1) {
      // Row 0 is the lowest frequency; canvas rows grow downwards.
      const row = height - 1 - y;
      const db = data[column * height + row]!;
      const [r, g, b] = levelToRgb(db, minDb, maxDb);
      const index = (y * width + x) * 4;
      pixels[index] = r;
      pixels[index + 1] = g;
      pixels[index + 2] = b;
      pixels[index + 3] = 255;
    }
  }
  return pixels;
}
