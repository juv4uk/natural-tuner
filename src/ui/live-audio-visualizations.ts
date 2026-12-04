import type { Spectrum } from '../audio/spectrum';
import {
  normalisePeak,
  phaseLockedWaveform,
  phasePortrait,
  polarWaveform,
  quarterPeriodDelay,
  removeDc,
  type Point,
  type Sample,
} from '../prototypes/circular-waveform';

export type OscillogramMode = 'polar' | 'phase-locked' | 'portrait';

export interface SpectrogramOptions {
  rows?: number;
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  floorDb?: number;
}

const PALETTE: readonly (readonly [number, number, number])[] = [
  [5, 10, 22],
  [20, 49, 91],
  [23, 112, 143],
  [54, 177, 145],
  [220, 188, 83],
  [255, 246, 211],
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Map one FFT frame to logarithmically spaced dBFS rows (row 0 is the lowest frequency). */
export function spectrumToLogDbColumn(
  spectrum: Spectrum,
  options: SpectrogramOptions = {},
): Float32Array {
  const rows = options.rows ?? 128;
  const minFrequencyHz = options.minFrequencyHz ?? 65;
  const requestedMaxHz = options.maxFrequencyHz ?? 2_000;
  const floorDb = options.floorDb ?? -100;

  if (!Number.isInteger(rows) || rows < 16 || rows > 512) {
    throw new RangeError('Кількість рядків спектрограми має бути від 16 до 512.');
  }
  if (!Number.isFinite(spectrum.binHz) || spectrum.binHz <= 0 || spectrum.magnitudes.length < 2) {
    throw new RangeError('FFT-кадр має містити щонайменше два коректні біни.');
  }
  if (!Number.isFinite(minFrequencyHz) || minFrequencyHz <= 0 ||
      !Number.isFinite(requestedMaxHz) || requestedMaxHz <= minFrequencyHz) {
    throw new RangeError('Діапазон частот спектрограми некоректний.');
  }
  if (!Number.isFinite(floorDb) || floorDb >= 0) {
    throw new RangeError('Нижня межа dBFS має бути скінченною та меншою за 0.');
  }

  const lastBin = spectrum.magnitudes.length - 1;
  const nyquist = lastBin * spectrum.binHz;
  const maxFrequencyHz = Math.min(requestedMaxHz, nyquist);
  const column = new Float32Array(rows);
  column.fill(floorDb);
  if (maxFrequencyHz <= minFrequencyHz) return column;

  const logSpan = Math.log(maxFrequencyHz / minFrequencyHz);
  for (let row = 0; row < rows; row += 1) {
    const fraction = row / (rows - 1);
    const frequencyHz = minFrequencyHz * Math.exp(logSpan * fraction);
    const bin = clamp(Math.round(frequencyHz / spectrum.binHz), 0, lastBin);
    const magnitude = spectrum.magnitudes[bin] ?? 0;
    const db = 20 * Math.log10(Math.max(Number.isFinite(magnitude) ? magnitude : 0, 1e-9));
    column[row] = Math.max(floorDb, db);
  }
  return column;
}

/** Bounded chronological history. Each stored column owns its small Float32Array. */
export class SpectrogramHistory {
  readonly rows: number;
  readonly minFrequencyHz: number;
  readonly maxFrequencyHz: number;
  private readonly capacity: number;
  private readonly floorDb: number;
  private readonly columns: Array<Float32Array | null>;
  private nextIndex = 0;
  private count = 0;

  constructor(
    maxColumns = 144,
    options: SpectrogramOptions = {},
  ) {
    if (!Number.isInteger(maxColumns) || maxColumns < 1 || maxColumns > 2_000) {
      throw new RangeError('Історія спектрограми має містити від 1 до 2000 колонок.');
    }
    this.capacity = maxColumns;
    this.rows = options.rows ?? 128;
    this.minFrequencyHz = options.minFrequencyHz ?? 65;
    this.maxFrequencyHz = options.maxFrequencyHz ?? 2_000;
    this.floorDb = options.floorDb ?? -100;
    // Validate configuration before accepting any audio frames.
    spectrumToLogDbColumn(
      { binHz: 1, fftSize: 2, magnitudes: new Float64Array(3) },
      { rows: this.rows, minFrequencyHz: this.minFrequencyHz, maxFrequencyHz: this.maxFrequencyHz, floorDb: this.floorDb },
    );
    this.columns = Array.from({ length: maxColumns }, () => null);
  }

  get size(): number {
    return this.count;
  }

  push(spectrum: Spectrum): void {
    const column = spectrumToLogDbColumn(spectrum, {
      rows: this.rows,
      minFrequencyHz: this.minFrequencyHz,
      maxFrequencyHz: this.maxFrequencyHz,
      floorDb: this.floorDb,
    });
    this.columns[this.nextIndex] = column;
    this.nextIndex = (this.nextIndex + 1) % this.capacity;
    this.count = Math.min(this.capacity, this.count + 1);
  }

  /** Returns oldest-to-newest columns; the newest frame is always last. */
  snapshot(): readonly Float32Array[] {
    const result: Float32Array[] = [];
    const firstIndex = (this.nextIndex - this.count + this.capacity) % this.capacity;
    for (let index = 0; index < this.count; index += 1) {
      const column = this.columns[(firstIndex + index) % this.capacity];
      if (column) result.push(column);
    }
    return result;
  }

  clear(): void {
    this.columns.fill(null);
    this.nextIndex = 0;
    this.count = 0;
  }
}

function canvasContext(
  canvas: HTMLCanvasElement,
  fallbackWidth: number,
  fallbackHeight: number,
): { context: CanvasRenderingContext2D; width: number; height: number; dpr: number } | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width || fallbackWidth);
  const height = Math.max(1, rect.height || fallbackHeight);
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  return { context, width, height, dpr };
}

function colourAt(intensity: number): readonly [number, number, number] {
  const position = clamp(intensity, 0, 1) * (PALETTE.length - 1);
  const start = Math.floor(position);
  const end = Math.min(PALETTE.length - 1, start + 1);
  const fraction = position - start;
  const a = PALETTE[start]!;
  const b = PALETTE[end]!;
  return [
    Math.round(a[0] + (b[0] - a[0]) * fraction),
    Math.round(a[1] + (b[1] - a[1]) * fraction),
    Math.round(a[2] + (b[2] - a[2]) * fraction),
  ];
}

/** Paint the rolling log-frequency waterfall. Newest frames appear on the right. */
export function drawSpectrogram(canvas: HTMLCanvasElement, history: SpectrogramHistory): void {
  const metrics = canvasContext(canvas, 900, 240);
  if (!metrics) return;
  const { context, width, height } = metrics;
  const pixelWidth = canvas.width;
  const pixelHeight = canvas.height;
  const columns = history.snapshot();
  const image = context.createImageData(pixelWidth, pixelHeight);

  for (let x = 0; x < pixelWidth; x += 1) {
    const column = columns.length === 0
      ? null
      : columns[Math.min(columns.length - 1, Math.floor((x / pixelWidth) * columns.length))]!;
    for (let y = 0; y < pixelHeight; y += 1) {
      const row = Math.round((1 - y / Math.max(1, pixelHeight - 1)) * (history.rows - 1));
      const db = column?.[row] ?? -100;
      const colour = colourAt((db + 100) / 100);
      const offset = (y * pixelWidth + x) * 4;
      image.data[offset] = colour[0];
      image.data[offset + 1] = colour[1];
      image.data[offset + 2] = colour[2];
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  context.save();
  context.strokeStyle = 'rgba(230, 240, 246, 0.22)';
  context.fillStyle = 'rgba(240, 247, 250, 0.78)';
  context.lineWidth = 1;
  context.font = '10px system-ui, sans-serif';
  context.textBaseline = 'bottom';
  const logSpan = Math.log(history.maxFrequencyHz / history.minFrequencyHz);
  for (const frequencyHz of [100, 200, 400, 800, 1_600]) {
    if (frequencyHz < history.minFrequencyHz || frequencyHz > history.maxFrequencyHz) continue;
    const y = (Math.log(history.maxFrequencyHz / frequencyHz) / logSpan) * height;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
    context.fillText(String(frequencyHz) + ' Hz', 7, Math.max(11, y - 3));
  }
  context.restore();
}

/** Build a bounded PCM sample list with a monotonic capture-time origin. */
export function timedSamplesFromPcm(
  pcm: Float32Array,
  sampleRateHz: number,
  frameStartTimeSeconds = 0,
): Sample[] {
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0 ||
      !Number.isFinite(frameStartTimeSeconds) || frameStartTimeSeconds < 0) {
    throw new RangeError('Частота дискретизації та час початку кадру мають бути коректними.');
  }
  const step = Math.max(1, Math.floor(pcm.length / 1_024));
  const samples: Sample[] = [];
  for (let index = 0; index < pcm.length; index += step) {
    const value = Number.isFinite(pcm[index]) ? pcm[index]! : 0;
    samples.push({ t: frameStartTimeSeconds + index / sampleRateHz, value });
  }
  return samples;
}

/** Remove the PCM frame's mean before FFT so DC does not leak into the spectrum. */
export function removePcmDcOffset(pcm: Float32Array): Float32Array {
  if (pcm.length === 0) return pcm.slice();
  let mean = 0;
  for (let index = 0; index < pcm.length; index += 1) {
    const value = pcm[index]!;
    if (!Number.isFinite(value)) throw new RangeError('PCM містить нечисловий семпл.');
    mean += value;
  }
  mean /= pcm.length;
  const centred = new Float32Array(pcm.length);
  for (let index = 0; index < pcm.length; index += 1) {
    centred[index] = pcm[index]! - mean;
  }
  return centred;
}

/**
 * Draw one of the canonical circular PCM views. Display-only DC removal and peak
 * normalisation keep the shape legible; they do not alter pitch or amplitude readouts.
 */
export function drawCircularOscillogram(
  canvas: HTMLCanvasElement,
  pcm: Float32Array,
  sampleRateHz: number,
  fundamentalHz: number | null,
  mode: OscillogramMode,
  frameStartTimeSeconds = 0,
): boolean {
  const metrics = canvasContext(canvas, 640, 280);
  if (!metrics) return false;
  const { context, width, height } = metrics;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(16, Math.min(width, height) * 0.38);

  context.strokeStyle = 'rgba(225, 238, 244, 0.16)';
  context.lineWidth = 1;
  for (const factor of [1, 0.75]) {
    context.beginPath();
    context.arc(cx, cy, radius * factor, 0, Math.PI * 2);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(cx - radius, cy);
  context.lineTo(cx + radius, cy);
  context.moveTo(cx, cy - radius);
  context.lineTo(cx, cy + radius);
  context.stroke();

  if (pcm.length < 32 || !Number.isFinite(sampleRateHz) || sampleRateHz <= 0) return false;
  const raw = timedSamplesFromPcm(pcm, sampleRateHz, frameStartTimeSeconds);
  let peak = 0;
  for (const sample of raw) peak = Math.max(peak, Math.abs(sample.value));
  if (peak < 0.0002 || raw.length < 16) return false;
  const step = Math.max(1, Math.floor(pcm.length / 1_024));

  const samples = normalisePeak(removeDc(raw));
  let points: Point[];
  if (mode === 'phase-locked') {
    if (fundamentalHz === null || !Number.isFinite(fundamentalHz) || fundamentalHz <= 0) return false;
    points = phaseLockedWaveform(samples, fundamentalHz);
  } else if (mode === 'portrait') {
    if (fundamentalHz === null || !Number.isFinite(fundamentalHz) || fundamentalHz <= 0) return false;
    const effectiveSampleRate = sampleRateHz / step;
    const delay = quarterPeriodDelay(fundamentalHz, effectiveSampleRate);
    points = phasePortrait(samples, delay);
  } else {
    points = polarWaveform(samples);
  }
  if (points.length < 2) return false;

  context.beginPath();
  points.forEach((point, index) => {
    const x = cx + point.x * radius;
    const y = cy + point.y * radius;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  context.strokeStyle = '#7dd3c7';
  context.lineWidth = 1.7;
  context.lineJoin = 'round';
  context.stroke();
  return true;
}
