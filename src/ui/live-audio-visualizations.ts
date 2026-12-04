import type { Spectrum } from '../audio/spectrum';
import {
  createSpectrogramBuffer,
  pushSpectrum,
  renderSpectrogram,
  type SpectrogramBuffer,
} from '../core/spectrogram';
import {
  normalisePeak,
  phaseLockedWaveform,
  phasePortrait,
  polarWaveform,
  quarterPeriodDelay,
  removeDc,
  type Point,
  type Sample,
} from '../core/circular-waveform';

export type OscillogramMode = 'polar' | 'phase-locked' | 'portrait';

export interface SpectrogramOptions {
  rows?: number;
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  floorDb?: number;
}

/** One adapter around the canonical bounded spectrogram buffer from src/core. */
export class SpectrogramHistory {
  readonly buffer: SpectrogramBuffer;
  readonly rows: number;
  readonly minFrequencyHz: number;
  readonly maxFrequencyHz: number;

  constructor(
    maxColumns = 144,
    options: SpectrogramOptions = {},
  ) {
    this.rows = options.rows ?? 128;
    this.minFrequencyHz = options.minFrequencyHz ?? 65;
    this.maxFrequencyHz = options.maxFrequencyHz ?? 2_000;
    const floorDb = options.floorDb ?? -80;
    this.buffer = createSpectrogramBuffer({
      width: maxColumns,
      height: this.rows,
      minHz: this.minFrequencyHz,
      maxHz: this.maxFrequencyHz,
      minDb: floorDb,
      maxDb: 0,
      logFrequency: true,
    });
  }

  get size(): number {
    return this.buffer.filled;
  }

  push(spectrum: Spectrum | null): void {
    pushSpectrum(this.buffer, spectrum);
  }

  clear(): void {
    this.buffer.data.fill(this.buffer.minDb);
    this.buffer.cursor = 0;
    this.buffer.filled = 0;
    this.buffer.overwritten = 0;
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

const spectrogramRasterCanvases = new WeakMap<SpectrogramHistory, HTMLCanvasElement>();

/** Paint the canonical rolling log-frequency waterfall. Newest frames appear on the right. */
export function drawSpectrogram(canvas: HTMLCanvasElement, history: SpectrogramHistory): void {
  const metrics = canvasContext(canvas, 900, 240);
  if (!metrics) return;
  const { context, width, height } = metrics;
  const buffer = history.buffer;
  canvas.dataset.frameCount = String(buffer.filled);
  canvas.dataset.historyCapacity = String(buffer.width);
  canvas.dataset.historyOverwritten = String(buffer.overwritten);

  // Keep the spectral image at its small data resolution; scale it once for the
  // display instead of allocating and recomputing a full-DPR ImageData each frame.
  let raster = spectrogramRasterCanvases.get(history);
  if (!raster) {
    raster = document.createElement('canvas');
    spectrogramRasterCanvases.set(history, raster);
  }
  if (raster.width !== buffer.width || raster.height !== buffer.height) {
    raster.width = buffer.width;
    raster.height = buffer.height;
  }
  const rasterContext = raster.getContext('2d', { alpha: false });
  if (!rasterContext) return;
  const pixels = renderSpectrogram(buffer);
  rasterContext.putImageData(new ImageData(pixels, buffer.width, buffer.height), 0, 0);
  context.imageSmoothingEnabled = true;
  context.drawImage(raster, 0, 0, width, height);

  context.save();
  context.strokeStyle = 'rgba(230, 240, 246, 0.22)';
  context.fillStyle = 'rgba(240, 247, 250, 0.78)';
  context.lineWidth = 1;
  context.font = '10px system-ui, sans-serif';
  context.textBaseline = 'bottom';
  const logSpan = Math.log(history.maxFrequencyHz / history.minFrequencyHz);
  for (const frequencyHz of [100, 200, 400, 800, 1_600]) {
    if (frequencyHz < history.minFrequencyHz || frequencyHz > history.maxFrequencyHz) continue;
    const fraction = Math.log(frequencyHz / history.minFrequencyHz) / logSpan;
    const y = (1 - fraction) * height;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
    context.fillText(String(frequencyHz) + ' Hz', 7, Math.max(11, y - 3));
  }
  context.restore();
}

/** Maximum PCM geometry samples retained before canvas polyline thinning. */
export const MAX_PCM_GEOMETRY_SAMPLES = 8_192;

/** Spacing between retained PCM samples, expressed in original input samples. */
export function pcmSamplingStride(sampleCount: number): number {
  if (!Number.isSafeInteger(sampleCount) || sampleCount < 0) {
    throw new RangeError('Кількість PCM-семплів має бути невід’ємним цілим числом.');
  }
  return Math.max(1, Math.ceil(sampleCount / MAX_PCM_GEOMETRY_SAMPLES));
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
  const step = pcmSamplingStride(pcm.length);
  const samples: Sample[] = [];
  for (let index = 0; index < pcm.length; index += step) {
    const value = Number.isFinite(pcm[index]) ? pcm[index]! : 0;
    // Timestamps remain on the original capture clock after bounded decimation.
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
  // The retained samples are regularly decimated but keep their original timestamps.
  // The phase-portrait lag is measured in that retained sequence, so use its effective rate.
  const effectiveSampleRateHz = sampleRateHz / pcmSamplingStride(pcm.length);
  const samples = normalisePeak(removeDc(raw));
  let points: Point[];
  if (mode === 'phase-locked') {
    if (fundamentalHz === null || !Number.isFinite(fundamentalHz) || fundamentalHz <= 0) return false;
    points = phaseLockedWaveform(samples, fundamentalHz);
  } else if (mode === 'portrait') {
    if (fundamentalHz === null || !Number.isFinite(fundamentalHz) || fundamentalHz <= 0) return false;
    const delay = quarterPeriodDelay(fundamentalHz, effectiveSampleRateHz);
    points = phasePortrait(samples, delay);
  } else {
    points = polarWaveform(samples);
  }
  if (points.length < 2) return false;

  // Bound canvas work independently of the signal's analyser FFT size. The geometry
  // above is still calculated from the original samples and true sample rate; this stride
  // only thins the polyline sent to the canvas and cannot alter the phase delay.
  const drawStride = Math.max(1, Math.ceil(points.length / 4_096));
  context.beginPath();
  let firstPoint = true;
  for (let index = 0; index < points.length; index += drawStride) {
    const point = points[index]!;
    const x = cx + point.x * radius;
    const y = cy + point.y * radius;
    if (firstPoint) {
      context.moveTo(x, y);
      firstPoint = false;
    } else {
      context.lineTo(x, y);
    }
  }
  context.closePath();
  context.strokeStyle = '#7dd3c7';
  context.lineWidth = 1.7;
  context.lineJoin = 'round';
  context.stroke();
  return true;
}
