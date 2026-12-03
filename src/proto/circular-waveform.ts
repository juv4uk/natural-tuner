export interface WaveformFrame {
  /** PCM samples from the microphone or a deterministic test signal. */
  samples: ArrayLike<number>;
  /** Actual AudioContext/sample-buffer rate; never assume 44.1 or 48 kHz. */
  sampleRateHz: number;
}

export interface WaveformPoint {
  /** Angle in radians, with zero at 12 o'clock and increasing clockwise. */
  angleRad: number;
  /** Signed, normalized sample in [-1, 1]. */
  normalizedSample: number;
  /** Sample value before display normalization. */
  sample: number;
  x: number;
  y: number;
}

export interface WaveformMetrics {
  sampleCount: number;
  sampleRateHz: number;
  windowDurationMs: number;
  mean: number;
  rms: number;
  peak: number;
  peakDbfs: number;
  rmsDbfs: number;
  isSilent: boolean;
}

export interface PolarWaveformOptions {
  centerX?: number;
  centerY?: number;
  baseRadius?: number;
  radialGain?: number;
  maxPoints?: number;
  silenceThreshold?: number;
}

export interface PolarWaveformGeometry {
  points: WaveformPoint[];
  metrics: WaveformMetrics;
  /** The display gain is based on this frame's peak; RMS/peak report real level. */
  normalizationPeak: number;
}

export type PhaseLockStatus =
  | 'ok'
  | 'silent'
  | 'missing-f0'
  | 'invalid-f0'
  | 'too-few-cycles'
  | 'weak-fundamental';

export interface PhaseLockedWaveformOptions {
  bins?: number;
  maxInputSamples?: number;
  minCycles?: number;
  centerX?: number;
  centerY?: number;
  baseRadius?: number;
  radialGain?: number;
  silenceThreshold?: number;
}

export interface PhaseLockedWaveformGeometry {
  status: PhaseLockStatus;
  points: WaveformPoint[];
  metrics: WaveformMetrics;
  fundamentalHz: number | null;
  cyclesInWindow: number;
  phaseOffsetRad: number | null;
  fundamentalToRms: number;
  /** 1 = repeatable across cycles; low values indicate phase smear/noise. */
  phaseCoherence: number;
  normalizationPeak: number;
  explanation: string;
}

export type PhasePortraitStatus = 'ok' | 'silent' | 'missing-f0' | 'invalid-f0' | 'too-few-pairs';

export interface PhasePortraitOptions {
  maxPoints?: number;
  maxInputSamples?: number;
  silenceThreshold?: number;
}

export interface PhasePortraitPoint {
  x: number;
  y: number;
  sampleIndex: number;
}

export interface PhasePortraitGeometry {
  status: PhasePortraitStatus;
  points: PhasePortraitPoint[];
  metrics: WaveformMetrics;
  fundamentalHz: number | null;
  delaySamples: number | null;
  delayMs: number | null;
  normalizationPeak: number;
  explanation: string;
}

const TWO_PI = Math.PI * 2;
const DEFAULT_SILENCE_THRESHOLD = 0.0005;

function finiteSample(samples: ArrayLike<number>, index: number): number {
  const value = samples[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function measure(frame: WaveformFrame, silenceThreshold: number): {
  metrics: WaveformMetrics;
  centered: Float64Array;
  normalizationPeak: number;
} {
  if (!Number.isFinite(frame.sampleRateHz) || frame.sampleRateHz <= 0) {
    throw new RangeError('Sample rate must be positive and finite.');
  }
  const length = frame.samples.length;
  if (!Number.isSafeInteger(length) || length < 16) {
    throw new RangeError('A waveform frame must contain at least 16 samples.');
  }
  if (!Number.isFinite(silenceThreshold) || silenceThreshold < 0) {
    throw new RangeError('Silence threshold must be non-negative and finite.');
  }

  const centered = new Float64Array(length);
  let sum = 0;
  let peak = 0;
  for (let index = 0; index < length; index += 1) {
    const sample = finiteSample(frame.samples, index);
    centered[index] = sample;
    sum += sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  const mean = sum / length;
  let squared = 0;
  let centeredPeak = 0;
  for (let index = 0; index < length; index += 1) {
    const value = centered[index]! - mean;
    centered[index] = value;
    squared += value * value;
    centeredPeak = Math.max(centeredPeak, Math.abs(value));
  }
  const rms = Math.sqrt(squared / length);
  const dbfs = (value: number): number => value > 0 ? 20 * Math.log10(value) : -120;
  return {
    centered,
    normalizationPeak: centeredPeak,
    metrics: {
      sampleCount: length,
      sampleRateHz: frame.sampleRateHz,
      windowDurationMs: (length / frame.sampleRateHz) * 1000,
      mean,
      rms,
      peak,
      peakDbfs: dbfs(peak),
      rmsDbfs: dbfs(rms),
      isSilent: rms < silenceThreshold,
    },
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function validF0(frequencyHz: number | null | undefined, sampleRateHz: number): frequencyHz is number {
  return typeof frequencyHz === 'number' && Number.isFinite(frequencyHz) &&
    frequencyHz > 0 && frequencyHz < sampleRateHz / 2;
}

function pointOnCircle(
  angleRad: number,
  normalizedSample: number,
  sample: number,
  centerX: number,
  centerY: number,
  baseRadius: number,
  radialGain: number,
): WaveformPoint {
  const radius = baseRadius + normalizedSample * radialGain;
  return {
    angleRad,
    normalizedSample,
    sample,
    x: centerX + Math.cos(angleRad) * radius,
    y: centerY + Math.sin(angleRad) * radius,
  };
}

/**
 * Polar waveform: angle is sample position across the captured time window;
 * radius is the signed instantaneous sample amplitude around a reference ring.
 * This does not use YIN/MPM or a pitch estimate.
 */
export function buildPolarWaveform(
  frame: WaveformFrame,
  options: PolarWaveformOptions = {},
): PolarWaveformGeometry {
  const centerX = options.centerX ?? 0;
  const centerY = options.centerY ?? 0;
  const baseRadius = options.baseRadius ?? 110;
  const radialGain = options.radialGain ?? 38;
  const maxPoints = options.maxPoints ?? 768;
  const silenceThreshold = options.silenceThreshold ?? DEFAULT_SILENCE_THRESHOLD;

  if (!Number.isFinite(centerX) || !Number.isFinite(centerY) ||
      !Number.isFinite(baseRadius) || baseRadius <= 0 ||
      !Number.isFinite(radialGain) || radialGain <= 0 ||
      !Number.isSafeInteger(maxPoints) || maxPoints < 16 || maxPoints > 4096) {
    throw new RangeError('Polar waveform geometry options are invalid.');
  }

  const measured = measure(frame, silenceThreshold);
  const { centered, metrics, normalizationPeak } = measured;
  const count = Math.min(maxPoints, centered.length);
  const points: WaveformPoint[] = [];
  for (let pointIndex = 0; pointIndex < count; pointIndex += 1) {
    const sampleIndex = Math.round(pointIndex * (centered.length - 1) / Math.max(1, count - 1));
    const sample = centered[sampleIndex]!;
    const normalized = normalizationPeak > 0
      ? clamp(sample / normalizationPeak, -1, 1)
      : 0;
    const angle = -Math.PI / 2 + (TWO_PI * pointIndex) / count;
    points.push(pointOnCircle(
      angle, normalized, sample, centerX, centerY, baseRadius, radialGain,
    ));
  }
  return { points, metrics, normalizationPeak };
}

/**
 * Phase-locked waveform: the caller supplies the current f0 estimate, while
 * the phase origin is fitted from the raw PCM fundamental projection. Samples
 * from multiple cycles are folded into one 360° template. No pitch detector is
 * implemented or modified here.
 */
export function buildPhaseLockedWaveform(
  frame: WaveformFrame,
  fundamentalHz: number | null | undefined,
  options: PhaseLockedWaveformOptions = {},
): PhaseLockedWaveformGeometry {
  const bins = options.bins ?? 256;
  const maxInputSamples = options.maxInputSamples ?? 8192;
  const minCycles = options.minCycles ?? 2.5;
  const centerX = options.centerX ?? 0;
  const centerY = options.centerY ?? 0;
  const baseRadius = options.baseRadius ?? 110;
  const radialGain = options.radialGain ?? 38;
  const silenceThreshold = options.silenceThreshold ?? DEFAULT_SILENCE_THRESHOLD;

  if (!Number.isSafeInteger(bins) || bins < 32 || bins > 2048 ||
      !Number.isSafeInteger(maxInputSamples) || maxInputSamples < 64 ||
      !Number.isFinite(minCycles) || minCycles <= 0 ||
      !Number.isFinite(centerX) || !Number.isFinite(centerY) ||
      !Number.isFinite(baseRadius) || baseRadius <= 0 ||
      !Number.isFinite(radialGain) || radialGain <= 0) {
    throw new RangeError('Phase-locked waveform options are invalid.');
  }

  const measured = measure(frame, silenceThreshold);
  const { metrics, normalizationPeak } = measured;
  const empty = (status: PhaseLockStatus, explanation: string): PhaseLockedWaveformGeometry => ({
    status, points: [], metrics, fundamentalHz: validF0(fundamentalHz, frame.sampleRateHz) ? fundamentalHz : null,
    cyclesInWindow: 0, phaseOffsetRad: null, fundamentalToRms: 0, phaseCoherence: 0,
    normalizationPeak, explanation,
  });

  if (metrics.isSilent || normalizationPeak <= 0) {
    return empty('silent', 'No usable waveform: the frame is silent or below the level threshold.');
  }
  if (fundamentalHz === null || fundamentalHz === undefined) {
    return empty('missing-f0', 'A phase reference is required. Supply f0 from the tuner; PCM remains the waveform source.');
  }
  if (!validF0(fundamentalHz, frame.sampleRateHz)) {
    return empty('invalid-f0', 'The supplied f0 must be positive and below the Nyquist frequency.');
  }

  const totalSamples = measured.centered.length;
  const step = Math.max(1, Math.ceil(totalSamples / maxInputSamples));
  const indices: number[] = [];
  for (let index = 0; index < totalSamples; index += step) indices.push(index);
  const sampledCount = indices.length;
  const omega = TWO_PI * fundamentalHz / frame.sampleRateHz;
  const cyclesInWindow = (totalSamples / frame.sampleRateHz) * fundamentalHz;
  if (cyclesInWindow < minCycles) {
    return {
      ...empty('too-few-cycles', 'Capture a longer window or use a lower minimum-cycle threshold.'),
      cyclesInWindow,
    };
  }

  let cosineSum = 0;
  let sineSum = 0;
  let sampledRmsSum = 0;
  for (const index of indices) {
    const value = measured.centered[index]!;
    const phase = omega * index;
    cosineSum += value * Math.cos(phase);
    sineSum += value * Math.sin(phase);
    sampledRmsSum += value * value;
  }
  const cosineCoefficient = (2 * cosineSum) / sampledCount;
  const sineCoefficient = (2 * sineSum) / sampledCount;
  const fundamentalAmplitude = Math.hypot(cosineCoefficient, sineCoefficient);
  const sampledRms = Math.sqrt(sampledRmsSum / sampledCount);
  const fundamentalToRms = sampledRms > 0 ? fundamentalAmplitude / (Math.SQRT2 * sampledRms) : 0;
  if (fundamentalAmplitude < Math.max(1e-6, sampledRms * 0.015)) {
    return {
      ...empty('weak-fundamental', 'The supplied f0 has no reliable fundamental phase in this PCM window.'),
      cyclesInWindow,
      fundamentalToRms,
    };
  }

  // x(t) = a cos(wt) + b sin(wt) = A sin(wt + phaseOffset).
  const phaseOffsetRad = Math.atan2(cosineCoefficient, sineCoefficient);
  const sums = new Float64Array(bins);
  const counts = new Uint32Array(bins);
  for (const index of indices) {
    const phase = ((omega * index + phaseOffsetRad) % TWO_PI + TWO_PI) % TWO_PI;
    const bin = Math.min(bins - 1, Math.floor((phase / TWO_PI) * bins));
    sums[bin] += measured.centered[index]!;
    counts[bin] += 1;
  }

  const template: number[] = [];
  let filled = 0;
  let templateSquared = 0;
  for (let bin = 0; bin < bins; bin += 1) {
    const value = counts[bin] ? sums[bin]! / counts[bin]! : 0;
    if (counts[bin]) filled += 1;
    template.push(value);
    templateSquared += value * value;
  }
  if (filled < bins * 0.75) {
    return {
      ...empty('too-few-cycles', 'Too few phase bins were sampled to form a reliable cycle.'),
      cyclesInWindow,
      phaseOffsetRad,
      fundamentalToRms,
    };
  }

  const templateRms = Math.sqrt(templateSquared / bins);
  const phaseCoherence = clamp(templateRms / Math.max(metrics.rms, 1e-12), 0, 1);
  const points = template.map((sample, bin) => {
    const normalized = clamp(sample / normalizationPeak, -1, 1);
    const angle = -Math.PI / 2 + (TWO_PI * bin) / bins;
    return pointOnCircle(
      angle, normalized, sample, centerX, centerY, baseRadius, radialGain,
    );
  });
  return {
    status: 'ok',
    points,
    metrics,
    fundamentalHz,
    cyclesInWindow,
    phaseOffsetRad,
    fundamentalToRms,
    phaseCoherence,
    normalizationPeak,
    explanation: 'Each cycle is aligned to the supplied f0 and the fitted PCM fundamental phase, then averaged into one template.',
  };
}

function interpolate(samples: Float64Array, position: number): number {
  const left = Math.floor(position);
  const fraction = position - left;
  const first = samples[left] ?? 0;
  const second = samples[Math.min(samples.length - 1, left + 1)] ?? first;
  return first + (second - first) * fraction;
}

/**
 * Delay phase portrait: x = current PCM sample, y = a quarter-f0-period
 * delayed sample. A sine is close to a circle; harmonic content deforms it.
 */
export function buildPhasePortrait(
  frame: WaveformFrame,
  fundamentalHz: number | null | undefined,
  options: PhasePortraitOptions = {},
): PhasePortraitGeometry {
  const maxPoints = options.maxPoints ?? 1024;
  const maxInputSamples = options.maxInputSamples ?? 8192;
  const silenceThreshold = options.silenceThreshold ?? DEFAULT_SILENCE_THRESHOLD;
  if (!Number.isSafeInteger(maxPoints) || maxPoints < 16 || maxPoints > 4096 ||
      !Number.isSafeInteger(maxInputSamples) || maxInputSamples < 64) {
    throw new RangeError('Phase portrait options are invalid.');
  }

  const measured = measure(frame, silenceThreshold);
  const { metrics, normalizationPeak, centered } = measured;
  const empty = (status: PhasePortraitStatus, explanation: string): PhasePortraitGeometry => ({
    status, points: [], metrics,
    fundamentalHz: validF0(fundamentalHz, frame.sampleRateHz) ? fundamentalHz : null,
    delaySamples: null, delayMs: null, normalizationPeak, explanation,
  });
  if (metrics.isSilent || normalizationPeak <= 0) {
    return empty('silent', 'No usable waveform: the frame is silent or below the level threshold.');
  }
  if (fundamentalHz === null || fundamentalHz === undefined) {
    return empty('missing-f0', 'A quarter-period delay needs an f0 reference; the raw polar waveform does not.');
  }
  if (!validF0(fundamentalHz, frame.sampleRateHz)) {
    return empty('invalid-f0', 'The supplied f0 must be positive and below the Nyquist frequency.');
  }

  const delaySamples = frame.sampleRateHz / (4 * fundamentalHz);
  if (centered.length <= delaySamples + 2) {
    return {
      ...empty('too-few-pairs', 'The capture window is shorter than one quarter of the supplied period.'),
      delaySamples,
      delayMs: (delaySamples / frame.sampleRateHz) * 1000,
    };
  }

  const pairCount = centered.length - Math.ceil(delaySamples);
  const step = Math.max(1, Math.ceil(pairCount / maxPoints));
  const points: PhasePortraitPoint[] = [];
  for (let index = Math.ceil(delaySamples); index < centered.length; index += step) {
    points.push({
      x: clamp(centered[index]! / normalizationPeak, -1, 1),
      y: clamp(interpolate(centered, index - delaySamples) / normalizationPeak, -1, 1),
      sampleIndex: index,
    });
  }
  return {
    status: 'ok',
    points,
    metrics,
    fundamentalHz,
    delaySamples,
    delayMs: (delaySamples / frame.sampleRateHz) * 1000,
    normalizationPeak,
    explanation: 'The delay is one quarter of the supplied fundamental period; this is a time-delay portrait, not a pitch trace.',
  };
}
