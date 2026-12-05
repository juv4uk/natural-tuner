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

export interface SpectrogramProfilePitch {
  id: string;
  label: string;
  frequencyHz: number;
}

export interface SpectrogramProfileGuide extends SpectrogramProfilePitch {
  /** Octave transposition applied to the selected profile pitch. */
  octaveShift: number;
}

const spectrogramRasterCanvases = new WeakMap<SpectrogramHistory, HTMLCanvasElement>();

/** Map a frequency to canvas Y: the lowest value is at the bottom, the highest at the top. */
export function spectrogramYForFrequency(
  frequencyHz: number,
  minFrequencyHz: number,
  maxFrequencyHz: number,
  height: number,
): number {
  if (!Number.isFinite(minFrequencyHz) || minFrequencyHz <= 0 ||
      !Number.isFinite(maxFrequencyHz) || maxFrequencyHz <= minFrequencyHz ||
      !Number.isFinite(height) || height < 2) {
    throw new RangeError('Вісь спектрограми потребує додатного діапазону та висоти щонайменше 2 px.');
  }
  const clamped = Math.min(maxFrequencyHz, Math.max(minFrequencyHz, frequencyHz));
  const fraction = Math.log(clamped / minFrequencyHz) / Math.log(maxFrequencyHz / minFrequencyHz);
  return (1 - fraction) * (height - 1);
}

/**
 * Repeat the active profile's note frequencies through visible octaves.
 * Their unequal vertical gaps are the profile's actual interval structure on a
 * logarithmic (cents-proportional) frequency axis.
 */
export function profileFrequencyGuides(
  pitches: readonly SpectrogramProfilePitch[],
  minFrequencyHz: number,
  maxFrequencyHz: number,
): SpectrogramProfileGuide[] {
  if (!Number.isFinite(minFrequencyHz) || minFrequencyHz <= 0 ||
      !Number.isFinite(maxFrequencyHz) || maxFrequencyHz <= minFrequencyHz) {
    throw new RangeError('Діапазон підказок профілю має бути додатним.');
  }

  const guides: SpectrogramProfileGuide[] = [];
  for (const pitch of pitches) {
    if (!pitch.id.trim() || !pitch.label.trim() ||
        !Number.isFinite(pitch.frequencyHz) || pitch.frequencyHz <= 0) continue;

    const firstOctave = Math.ceil(Math.log2(minFrequencyHz / pitch.frequencyHz) - 1e-12);
    const lastOctave = Math.floor(Math.log2(maxFrequencyHz / pitch.frequencyHz) + 1e-12);
    for (let octaveShift = firstOctave; octaveShift <= lastOctave; octaveShift += 1) {
      const frequencyHz = pitch.frequencyHz * Math.pow(2, octaveShift);
      if (frequencyHz < minFrequencyHz * (1 - 1e-12) ||
          frequencyHz > maxFrequencyHz * (1 + 1e-12)) continue;
      guides.push({ ...pitch, frequencyHz, octaveShift });
    }
  }

  return guides.sort((a, b) => a.frequencyHz - b.frequencyHz || a.id.localeCompare(b.id));
}

function formatSpectrogramFrequency(frequencyHz: number): string {
  if (frequencyHz >= 1_000) {
    const khz = frequencyHz / 1_000;
    return `${Number(khz.toFixed(khz < 2 ? 1 : 0))} kHz`;
  }
  return `${Math.round(frequencyHz)} Hz`;
}

/** Map a frequency to a horizontal position on a logarithmic spectrum axis. */
export function spectrumAnalyzerXForFrequency(
  frequencyHz: number,
  minFrequencyHz: number,
  maxFrequencyHz: number,
  width: number,
): number {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0 ||
      !Number.isFinite(minFrequencyHz) || minFrequencyHz <= 0 ||
      !Number.isFinite(maxFrequencyHz) || maxFrequencyHz <= minFrequencyHz ||
      !Number.isFinite(width) || width < 0) {
    throw new RangeError('Логарифмічна вісь спектра потребує додатних частот і невід’ємної ширини.');
  }
  const clamped = Math.min(maxFrequencyHz, Math.max(minFrequencyHz, frequencyHz));
  return Math.log(clamped / minFrequencyHz) / Math.log(maxFrequencyHz / minFrequencyHz) * width;
}

/** Map dBFS to a vertical canvas position: 0 dBFS is at the top. */
export function spectrumAnalyzerYForDb(
  levelDb: number,
  minDb: number,
  maxDb: number,
  height: number,
): number {
  if (!Number.isFinite(levelDb) || !Number.isFinite(minDb) ||
      !Number.isFinite(maxDb) || maxDb <= minDb ||
      !Number.isFinite(height) || height < 0) {
    throw new RangeError('Вісь рівня спектра потребує скінченних меж і невід’ємної висоти.');
  }
  const clamped = Math.min(maxDb, Math.max(minDb, levelDb));
  return (maxDb - clamped) / (maxDb - minDb) * height;
}

/** Convert a linear amplitude magnitude to dBFS with a finite visual floor. */
export function spectrumMagnitudeToDb(magnitude: number, floorDb = -100): number {
  if (!Number.isFinite(magnitude) || magnitude < 0 || !Number.isFinite(floorDb)) {
    throw new RangeError('Амплітуда спектра та нижня межа dBFS мають бути коректними.');
  }
  if (magnitude === 0) return floorDb;
  return Math.max(floorDb, 20 * Math.log10(magnitude));
}

function formatAnalyzerFrequency(frequencyHz: number): string {
  if (frequencyHz >= 1_000) {
    const khz = frequencyHz / 1_000;
    return String(Number(khz.toFixed(khz < 2 ? 1 : 0))) + 'k';
  }
  return String(Math.round(frequencyHz));
}

/**
 * Draw a live frequency-domain spectrum in the visual style of an audio analyser:
 * logarithmic 20 Hz–20 kHz axis, dBFS scale, a translucent filled trace and profile guides.
 * This consumes the existing shared FFT frame; it does not start another analyser.
 */
export function drawSpectrumAnalyzer(
  canvas: HTMLCanvasElement,
  spectrum: Spectrum | null,
  profilePitches: readonly SpectrogramProfilePitch[] = [],
  selectedProfilePitchId: string | null = null,
  fundamentalHz: number | null = null,
): void {
  const metrics = canvasContext(canvas, 960, 320);
  if (!metrics) return;
  const { context, width, height } = metrics;
  const minFrequencyHz = 20;
  const maxFrequencyHz = 20_000;
  const minDb = -100;
  const maxDb = 0;
  const left = 12;
  const top = 16;
  const right = 42;
  const bottom = 28;
  const plotWidth = Math.max(1, width - left - right);
  const plotHeight = Math.max(1, height - top - bottom);
  const plotBottom = top + plotHeight;
  const xFor = (frequencyHz: number) =>
    left + spectrumAnalyzerXForFrequency(frequencyHz, minFrequencyHz, maxFrequencyHz, plotWidth);
  const yFor = (levelDb: number) =>
    top + spectrumAnalyzerYForDb(levelDb, minDb, maxDb, plotHeight);

  canvas.dataset.frequencyAxisOrientation = 'low-left-high-right-log';
  canvas.dataset.frequencyRangeHz = '20-20000';
  canvas.dataset.levelScale = 'dBFS';
  canvas.dataset.levelRangeDb = '-100-0';
  canvas.dataset.profileGuideCount = '0';
  canvas.dataset.traceSegments = '0';
  canvas.dataset.frameCount = String(Number(canvas.dataset.frameCount ?? 0) + (spectrum ? 1 : 0));
  delete canvas.dataset.peakFrequencyHz;
  delete canvas.dataset.peakLevelDb;

  context.fillStyle = '#100d12';
  context.fillRect(0, 0, width, height);

  // A quiet, fine grid keeps the trace prominent, like a studio spectrum analyser.
  context.save();
  context.font = '10px system-ui, sans-serif';
  context.textBaseline = 'middle';
  context.lineWidth = 1;
  context.strokeStyle = 'rgba(220, 224, 232, 0.11)';
  context.fillStyle = 'rgba(220, 224, 232, 0.66)';
  context.textAlign = 'right';

  for (let level = 0; level >= minDb; level -= 10) {
    const y = yFor(level);
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(left + plotWidth, y);
    context.stroke();
    context.fillText(String(level), width - 7, y);
  }

  const frequencyTicks = width < 460
    ? [20, 50, 100, 200, 500, 1_000, 2_000, 5_000, 10_000, 20_000]
    : [20, 30, 50, 70, 100, 200, 300, 500, 700, 1_000, 2_000, 3_000, 5_000, 7_000, 10_000, 20_000];
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (const frequencyHz of frequencyTicks) {
    const x = xFor(frequencyHz);
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, plotBottom);
    context.stroke();
    context.fillText(formatAnalyzerFrequency(frequencyHz), x, plotBottom + 7);
  }

  // The gold zero line is a full-scale reference, not a loudness or SPL calibration.
  context.strokeStyle = 'rgba(225, 177, 58, 0.82)';
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(left, yFor(0));
  context.lineTo(left + plotWidth, yFor(0));
  context.stroke();
  context.textAlign = 'right';
  context.textBaseline = 'top';
  context.fillStyle = 'rgba(225, 177, 58, 0.9)';
  context.fillText('dBFS', width - 7, 4);
  context.restore();

  // Active-profile pitches stay as discreet vertical references, not a second frequency scale.
  const guides = profileFrequencyGuides(profilePitches, minFrequencyHz, maxFrequencyHz);
  canvas.dataset.profileGuideCount = String(guides.length);
  context.save();
  for (const guide of guides) {
    const x = xFor(guide.frequencyHz);
    const selected = guide.id === selectedProfilePitchId;
    context.beginPath();
    context.setLineDash(selected ? [3, 4] : [1, 5]);
    context.strokeStyle = selected
      ? 'rgba(125, 211, 199, 0.36)'
      : 'rgba(225, 238, 244, 0.075)';
    context.lineWidth = selected ? 1.1 : 0.7;
    context.moveTo(x, top);
    context.lineTo(x, plotBottom);
    context.stroke();
  }
  context.restore();

  if (!spectrum || spectrum.magnitudes.length < 2 ||
      !Number.isFinite(spectrum.binHz) || spectrum.binHz <= 0) {
    return;
  }

  const maxBin = Math.min(
    spectrum.magnitudes.length - 1,
    Math.floor(maxFrequencyHz / spectrum.binHz),
  );
  const columns = Math.max(1, Math.floor(plotWidth));
  const points: Array<{ x: number; y: number; frequencyHz: number; magnitude: number }> = [];
  let peakMagnitude = 0;
  let peakFrequencyHz = 0;

  // Peak-pick within each horizontal pixel bucket so narrow partials are not averaged away.
  for (let column = 0; column <= columns; column += 1) {
    const startFraction = column / columns;
    const endFraction = Math.min(1, (column + 1) / columns);
    const startHz = minFrequencyHz * Math.pow(maxFrequencyHz / minFrequencyHz, startFraction);
    const endHz = minFrequencyHz * Math.pow(maxFrequencyHz / minFrequencyHz, endFraction);
    const fromBin = Math.max(1, Math.floor(startHz / spectrum.binHz));
    const toBin = Math.min(maxBin, Math.max(fromBin, Math.ceil(endHz / spectrum.binHz)));
    let magnitude = 0;
    let strongestBin = fromBin;
    for (let bin = fromBin; bin <= toBin; bin += 1) {
      const candidate = spectrum.magnitudes[bin] ?? 0;
      if (Number.isFinite(candidate) && candidate > magnitude) {
        magnitude = candidate;
        strongestBin = bin;
      }
    }
    const frequencyHz = Math.max(startHz, Math.min(endHz, strongestBin * spectrum.binHz));
    const db = spectrumMagnitudeToDb(magnitude, minDb);
    const x = left + startFraction * plotWidth;
    points.push({ x, y: yFor(db), frequencyHz, magnitude });
    if (magnitude > peakMagnitude) {
      peakMagnitude = magnitude;
      peakFrequencyHz = strongestBin * spectrum.binHz;
    }
  }

  if (points.length < 2) return;
  canvas.dataset.traceSegments = String(points.length);
  const peakLevelDb = spectrumMagnitudeToDb(peakMagnitude, minDb);
  canvas.dataset.peakFrequencyHz = peakFrequencyHz.toFixed(2);
  canvas.dataset.peakLevelDb = peakLevelDb.toFixed(1);

  // Fill below the curve with a restrained vertical fade, then draw the bright trace.
  context.beginPath();
  context.moveTo(points[0]!.x, plotBottom);
  for (const point of points) context.lineTo(point.x, point.y);
  context.lineTo(points[points.length - 1]!.x, plotBottom);
  context.closePath();
  const gradient = context.createLinearGradient(0, top, 0, plotBottom);
  gradient.addColorStop(0, 'rgba(205, 211, 222, 0.28)');
  gradient.addColorStop(1, 'rgba(205, 211, 222, 0.025)');
  context.fillStyle = gradient;
  context.fill();

  context.beginPath();
  context.moveTo(points[0]!.x, points[0]!.y);
  for (let index = 1; index < points.length; index += 1) {
    context.lineTo(points[index]!.x, points[index]!.y);
  }
  context.strokeStyle = 'rgba(222, 226, 234, 0.9)';
  context.lineWidth = 1.35;
  context.lineJoin = 'round';
  context.stroke();

  // Show the measured fundamental and its first partials as restrained peak markers.
  if (fundamentalHz !== null && Number.isFinite(fundamentalHz) &&
      fundamentalHz >= minFrequencyHz && fundamentalHz <= maxFrequencyHz) {
    const markerXs: number[] = [];
    for (let partial = 1; partial <= 6; partial += 1) {
      const expectedHz = fundamentalHz * partial;
      if (expectedHz > maxFrequencyHz) break;
      const toleranceHz = Math.max(spectrum.binHz * 2, expectedHz * 0.03);
      const first = Math.max(1, Math.floor((expectedHz - toleranceHz) / spectrum.binHz));
      const last = Math.min(maxBin, Math.ceil((expectedHz + toleranceHz) / spectrum.binHz));
      let bestBin = first;
      let bestMagnitude = 0;
      for (let bin = first; bin <= last; bin += 1) {
        const magnitude = spectrum.magnitudes[bin] ?? 0;
        if (magnitude > bestMagnitude) {
          bestMagnitude = magnitude;
          bestBin = bin;
        }
      }
      const db = spectrumMagnitudeToDb(bestMagnitude, minDb);
      if (db < -72) continue;
      const actualHz = bestBin * spectrum.binHz;
      const x = xFor(actualHz);
      if (markerXs.some((previous) => Math.abs(previous - x) < 18)) continue;
      markerXs.push(x);
      const pointDb = db;
      const y = yFor(pointDb);
      context.save();
      context.strokeStyle = partial === 1
        ? 'rgba(255, 255, 255, 0.72)'
        : 'rgba(255, 255, 255, 0.38)';
      context.fillStyle = 'rgba(245, 247, 250, 0.9)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(x, top + 16);
      context.lineTo(x, Math.max(top + 24, y - 7));
      context.stroke();
      context.beginPath();
      context.moveTo(x - 4, Math.max(top + 24, y - 7));
      context.lineTo(x, Math.max(top + 24, y - 1));
      context.lineTo(x + 4, Math.max(top + 24, y - 7));
      context.closePath();
      context.fill();
      if (partial === 1) {
        context.font = '12px system-ui, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'top';
        context.fillStyle = '#f5f7fa';
        context.fillText(Math.round(fundamentalHz) + ' Hz', x, top + 1);
      }
      context.restore();
    }
  }
}

/** Paint the rolling waterfall with low frequencies at the bottom and active-profile guides. */
export function drawSpectrogram(
  canvas: HTMLCanvasElement,
  history: SpectrogramHistory,
  profilePitches: readonly SpectrogramProfilePitch[] = [],
  selectedProfilePitchId: string | null = null,
): void {
  const metrics = canvasContext(canvas, 900, 240);
  if (!metrics) return;
  const { context, width, height } = metrics;
  const buffer = history.buffer;
  canvas.dataset.frameCount = String(buffer.filled);
  canvas.dataset.historyCapacity = String(buffer.width);
  canvas.dataset.historyOverwritten = String(buffer.overwritten);
  canvas.dataset.frequencyAxisOrientation = 'low-bottom-high-top-log';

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
  context.strokeStyle = 'rgba(230, 240, 246, 0.24)';
  context.fillStyle = 'rgba(240, 247, 250, 0.86)';
  context.lineWidth = 1;
  context.font = '10px system-ui, sans-serif';
  context.textBaseline = 'middle';
  context.textAlign = 'left';

  // Anchor ticks make the orientation unmistakable: low Hz at the bottom,
  // high Hz at the top. Tick positions use the exact same logarithmic mapping
  // as the spectral rows, including the visible range boundaries.
  const ticks = [...new Set([
    history.minFrequencyHz, 100, 200, 400, 800, 1_600, history.maxFrequencyHz,
  ].filter((frequencyHz) =>
    frequencyHz >= history.minFrequencyHz && frequencyHz <= history.maxFrequencyHz,
  ))].sort((a, b) => a - b);
  for (const frequencyHz of ticks) {
    const y = spectrogramYForFrequency(
      frequencyHz, history.minFrequencyHz, history.maxFrequencyHz, height,
    );
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
    const labelY = Math.min(height - 7, Math.max(7, y));
    // Keep the top boundary label on the opposite side so it cannot collide
    // with the nearest interior octave tick (e.g. 2 kHz vs 1.6 kHz).
    const isTopBoundary = frequencyHz === history.maxFrequencyHz;
    context.textAlign = isTopBoundary ? 'right' : 'left';
    context.fillText(
      formatSpectrogramFrequency(frequencyHz),
      isTopBoundary ? width - 7 : 7,
      labelY,
    );
    context.textAlign = 'left';
  }

  // Profile guides are repeated by octave, preserving each profile's real
  // rational/logarithmic spacing instead of imposing equal-tempered semitones.
  const guides = profileFrequencyGuides(
    profilePitches, history.minFrequencyHz, history.maxFrequencyHz,
  );
  canvas.dataset.profileGuideCount = String(guides.length);
  for (const guide of guides) {
    const y = spectrogramYForFrequency(
      guide.frequencyHz, history.minFrequencyHz, history.maxFrequencyHz, height,
    );
    const selected = guide.id === selectedProfilePitchId;
    context.beginPath();
    context.setLineDash(selected ? [] : [2, 4]);
    context.strokeStyle = selected
      ? 'rgba(125, 211, 199, 0.82)'
      : 'rgba(225, 238, 244, 0.22)';
    context.lineWidth = selected ? 1.25 : 0.7;
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  // Label one octave copy of the selected note near the centre of the visible range.
  const selectedGuides = guides.filter((guide) => guide.id === selectedProfilePitchId);
  if (selectedGuides.length > 0) {
    const centreHz = Math.sqrt(history.minFrequencyHz * history.maxFrequencyHz);
    const labelGuide = selectedGuides.reduce((best, candidate) =>
      Math.abs(Math.log(candidate.frequencyHz / centreHz)) <
      Math.abs(Math.log(best.frequencyHz / centreHz)) ? candidate : best,
    );
    const y = spectrogramYForFrequency(
      labelGuide.frequencyHz, history.minFrequencyHz, history.maxFrequencyHz, height,
    );
    const label = `${labelGuide.label} · ${formatSpectrogramFrequency(labelGuide.frequencyHz)}`;
    context.font = '10px system-ui, sans-serif';
    context.textAlign = 'right';
    context.fillStyle = 'rgba(125, 211, 199, 0.96)';
    context.fillText(label, width - 7, Math.min(height - 9, Math.max(9, y)));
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
