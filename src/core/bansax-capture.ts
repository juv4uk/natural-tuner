import { computeSpectrum, type Spectrum } from '../audio/spectrum';

export interface BansaxCaptureFrame {
  yinHz: number | null;
  yinPeriodicity: number | null;
  mpmHz: number | null;
  mpmClarity: number | null;
  autocorrelationHz: number | null;
  autocorrelationPeriodicity: number | null;
}

export type BansaxEstimatorStabilityStatus =
  | 'insufficient'
  | 'stable'
  | 'octave-flip'
  | 'multimodal'
  | 'wide-spread';

export interface BansaxEstimatorStability {
  status: BansaxEstimatorStabilityStatus;
  /** Geometric median; null unless the accepted frames form one stable mode. */
  frequencyHz: number | null;
  frameCount: number;
  /** Median absolute deviation in cents, invariant under octave transposition. */
  madCents: number | null;
  /** P95 − P05 in cents; robust to a small number of extreme frames. */
  percentileSpreadCents: number | null;
  /** Isolated frames beyond a large gap from the dominant cluster. */
  outlierFrameCount: number;
  /** Largest gap between adjacent observations in cents. */
  largestGapCents: number | null;
}

export interface BansaxCaptureSummary {
  yinHz: number | null;
  mpmHz: number | null;
  autocorrelationHz: number | null;
  yinStability: BansaxEstimatorStability;
  mpmStability: BansaxEstimatorStability;
  autocorrelationStability: BansaxEstimatorStability;
  yinFrameCount: number;
  mpmFrameCount: number;
  autocorrelationFrameCount: number;
  validFrameCount: number;
  totalFrameCount: number;
}

export interface BansaxSpectrumPeak {
  frequencyHz: number;
  levelDb: number;
}

const YIN_PERIODICITY_MIN = 0.55;
const MPM_CLARITY_MIN = 0.55;
const AUTOCORRELATION_PERIODICITY_MIN = 0.65;

function validFrequency(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
  return Number.isFinite(value) ? value : null;
}

function percentile(sortedValues: readonly number[], fraction: number): number | null {
  if (sortedValues.length === 0) return null;
  const position = (sortedValues.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const ratio = position - lower;
  return sortedValues[lower]! + (sortedValues[upper]! - sortedValues[lower]!) * ratio;
}

const MODE_GAP_CENTS = 80;
const OCTAVE_GAP_MIN_CENTS = 1_110;
const OCTAVE_GAP_MAX_CENTS = 1_290;
const MAX_STABLE_MAD_CENTS = 35;

/**
 * Estimate one pitch only when accepted frames form one stable mode.
 *
 * Work in log-frequency space: an octave transpose adds 1,200 cents to every
 * observation without changing MAD, percentile spread or mode separation.
 * A nearly balanced pair of modes is never collapsed into a fictitious
 * midpoint (for example, 177.5 and 355 Hz must not become ~266 Hz).
 */
function summarizeEstimator(
  frequencies: readonly number[],
  minimumFrames: number,
): BansaxEstimatorStability {
  const frameCount = frequencies.length;
  const insufficient: BansaxEstimatorStability = {
    status: 'insufficient',
    frequencyHz: null,
    frameCount,
    madCents: null,
    percentileSpreadCents: null,
    outlierFrameCount: 0,
    largestGapCents: null,
  };
  if (frameCount < minimumFrames) return insufficient;

  const referenceHz = frequencies[0]!;
  const sortedCents = frequencies
    .map((frequency) => 1_200 * Math.log2(frequency / referenceHz))
    .sort((a, b) => a - b);
  const centreCents = median(sortedCents);
  if (centreCents === null) return insufficient;

  const deviations = sortedCents
    .map((value) => Math.abs(value - centreCents))
    .sort((a, b) => a - b);
  const madCents = median(deviations);
  const p05 = percentile(sortedCents, 0.05);
  const p95 = percentile(sortedCents, 0.95);
  if (madCents === null || p05 === null || p95 === null) return insufficient;

  let largestGapCents = 0;
  let splitIndex = -1;
  for (let index = 1; index < sortedCents.length; index += 1) {
    const gap = sortedCents[index]! - sortedCents[index - 1]!;
    if (gap > largestGapCents) {
      largestGapCents = gap;
      splitIndex = index;
    }
  }

  // Two observations on each side are enough to call this a second mode.
  // A lone isolated frame is instead reported as an outlier and does not drag
  // the robust centre away from the dominant pitch.
  if (
    splitIndex > 0 &&
    largestGapCents >= MODE_GAP_CENTS &&
    splitIndex >= 2 &&
    frameCount - splitIndex >= 2
  ) {
    const status = largestGapCents >= OCTAVE_GAP_MIN_CENTS &&
      largestGapCents <= OCTAVE_GAP_MAX_CENTS
      ? 'octave-flip'
      : 'multimodal';
    return {
      status,
      frequencyHz: null,
      frameCount,
      madCents,
      percentileSpreadCents: p95 - p05,
      outlierFrameCount: 0,
      largestGapCents,
    };
  }

  const outlierFrameCount = splitIndex > 0 && largestGapCents >= MODE_GAP_CENTS
    ? Math.min(splitIndex, frameCount - splitIndex)
    : 0;
  const status: BansaxEstimatorStabilityStatus = madCents > MAX_STABLE_MAD_CENTS
    ? 'wide-spread'
    : 'stable';

  return {
    status,
    frequencyHz: status === 'stable'
      ? referenceHz * 2 ** (centreCents / 1_200)
      : null,
    frameCount,
    madCents,
    percentileSpreadCents: p95 - p05,
    outlierFrameCount,
    largestGapCents: splitIndex > 0 ? largestGapCents : null,
  };
}

/**
 * Robustly summarizes independent pitch estimators across a short microphone
 * capture. Each estimator has its own confidence gate and stability decision.
 * Confidence alone is not enough: accepted frames alternating between f and
 * 2f are marked as an octave flip, not averaged into a non-existent pitch.
 */
export function summarizeBansaxCaptureFrames(
  frames: readonly BansaxCaptureFrame[],
  minimumFrames = 3,
): BansaxCaptureSummary {
  if (!Number.isInteger(minimumFrames) || minimumFrames < 1 || minimumFrames > 100) {
    throw new RangeError('Мінімальна кількість кадрів має бути цілим числом 1…100.');
  }

  const yin: number[] = [];
  const mpm: number[] = [];
  const autocorrelation: number[] = [];
  let validFrameCount = 0;

  for (const frame of frames) {
    const yinFrequency = frame.yinHz;
    const yinConfidence = frame.yinPeriodicity;
    const mpmFrequency = frame.mpmHz;
    const mpmConfidence = frame.mpmClarity;
    const autocorrelationFrequency = frame.autocorrelationHz;
    const autocorrelationConfidence = frame.autocorrelationPeriodicity;

    const yinValid = validFrequency(yinFrequency) &&
      yinConfidence !== null &&
      Number.isFinite(yinConfidence) &&
      yinConfidence >= YIN_PERIODICITY_MIN;
    const mpmValid = validFrequency(mpmFrequency) &&
      mpmConfidence !== null &&
      Number.isFinite(mpmConfidence) &&
      mpmConfidence >= MPM_CLARITY_MIN;
    const autocorrelationValid = validFrequency(autocorrelationFrequency) &&
      autocorrelationConfidence !== null &&
      Number.isFinite(autocorrelationConfidence) &&
      autocorrelationConfidence >= AUTOCORRELATION_PERIODICITY_MIN;

    if (yinValid) yin.push(yinFrequency);
    if (mpmValid) mpm.push(mpmFrequency);
    if (autocorrelationValid) autocorrelation.push(autocorrelationFrequency);
    if (yinValid || mpmValid || autocorrelationValid) validFrameCount += 1;
  }

  const yinStability = summarizeEstimator(yin, minimumFrames);
  const mpmStability = summarizeEstimator(mpm, minimumFrames);
  const autocorrelationStability = summarizeEstimator(autocorrelation, minimumFrames);

  return {
    yinHz: yinStability.frequencyHz,
    mpmHz: mpmStability.frequencyHz,
    autocorrelationHz: autocorrelationStability.frequencyHz,
    yinStability,
    mpmStability,
    autocorrelationStability,
    yinFrameCount: yin.length,
    mpmFrameCount: mpm.length,
    autocorrelationFrameCount: autocorrelation.length,
    validFrameCount,
    totalFrameCount: frames.length,
  };
}

/** Average Hann-windowed spectra from separate frames of the same capture. */
export function averageBansaxSpectra(
  frames: readonly Float32Array[],
  sampleRate: number,
): Spectrum | null {
  const spectra = frames
    .map((frame) => computeSpectrum(frame, sampleRate))
    .filter((spectrum): spectrum is Spectrum => spectrum !== null);

  if (spectra.length === 0) return null;
  const reference = spectra[0]!;
  if (spectra.some((spectrum) =>
    spectrum.fftSize !== reference.fftSize ||
    spectrum.magnitudes.length !== reference.magnitudes.length ||
    Math.abs(spectrum.binHz - reference.binHz) > 1e-9
  )) return null;

  const magnitudes = new Float64Array(reference.magnitudes.length);
  for (const spectrum of spectra) {
    for (let index = 0; index < magnitudes.length; index += 1) {
      magnitudes[index] += spectrum.magnitudes[index]! / spectra.length;
    }
  }
  return { binHz: reference.binHz, magnitudes, fftSize: reference.fftSize };
}

/**
 * Finds raw local maxima in the measured spectrum. These are not labelled as
 * harmonics: a player must choose the fundamental after inspecting the peaks.
 * Levels are relative to the strongest peak in the requested frequency band.
 */
export function findBansaxSpectrumPeaks(
  spectrum: Spectrum,
  options: {
    minFrequencyHz?: number;
    maxFrequencyHz?: number;
    minLevelDb?: number;
    maxPeaks?: number;
  } = {},
): BansaxSpectrumPeak[] {
  const minFrequencyHz = options.minFrequencyHz ?? 55;
  const maxFrequencyHz = options.maxFrequencyHz ?? 4_000;
  const minLevelDb = options.minLevelDb ?? -36;
  const maxPeaks = options.maxPeaks ?? 12;

  if (
    !Number.isFinite(spectrum.binHz) || spectrum.binHz <= 0 ||
    !Number.isFinite(minFrequencyHz) || minFrequencyHz <= 0 ||
    !Number.isFinite(maxFrequencyHz) || maxFrequencyHz <= minFrequencyHz ||
    !Number.isFinite(minLevelDb) || minLevelDb > 0 ||
    !Number.isInteger(maxPeaks) || maxPeaks < 1 || maxPeaks > 64
  ) {
    throw new RangeError('Некоректні параметри пошуку FFT-піків.');
  }

  const fromBin = Math.max(1, Math.ceil(minFrequencyHz / spectrum.binHz));
  const toBin = Math.min(
    spectrum.magnitudes.length - 2,
    Math.floor(maxFrequencyHz / spectrum.binHz),
  );
  if (toBin < fromBin + 2) return [];

  let strongest = 0;
  for (let bin = fromBin; bin <= toBin; bin += 1) {
    const magnitude = spectrum.magnitudes[bin]!;
    if (Number.isFinite(magnitude) && magnitude > strongest) strongest = magnitude;
  }
  if (strongest <= 0) return [];

  const threshold = strongest * 10 ** (minLevelDb / 20);
  const candidates: Array<{ frequencyHz: number; magnitude: number; levelDb: number }> = [];

  for (let bin = fromBin; bin <= toBin; bin += 1) {
    const left = spectrum.magnitudes[bin - 1]!;
    const center = spectrum.magnitudes[bin]!;
    const right = spectrum.magnitudes[bin + 1]!;
    if (
      !Number.isFinite(center) || center < threshold ||
      center < left || center <= right
    ) continue;

    const leftLog = Math.log(Math.max(left, 1e-12));
    const centerLog = Math.log(Math.max(center, 1e-12));
    const rightLog = Math.log(Math.max(right, 1e-12));
    const denominator = leftLog - 2 * centerLog + rightLog;
    const shift = denominator === 0
      ? 0
      : Math.max(-0.5, Math.min(0.5, 0.5 * (leftLog - rightLog) / denominator));
    const magnitude = center;
    const frequencyHz = (bin + shift) * spectrum.binHz;
    const levelDb = 20 * Math.log10(Math.max(magnitude, 1e-12) / strongest);
    if (Number.isFinite(frequencyHz) && Number.isFinite(levelDb)) {
      candidates.push({ frequencyHz, magnitude, levelDb });
    }
  }

  candidates.sort((a, b) => b.magnitude - a.magnitude);
  const selected: typeof candidates = [];
  for (const candidate of candidates) {
    if (selected.some((peak) => Math.abs(peak.frequencyHz - candidate.frequencyHz) < spectrum.binHz * 2)) {
      continue;
    }
    selected.push(candidate);
    if (selected.length >= maxPeaks) break;
  }

  return selected
    .sort((a, b) => a.frequencyHz - b.frequencyHz)
    .map(({ frequencyHz, levelDb }) => ({
      frequencyHz: Math.round(frequencyHz * 100) / 100,
      levelDb: Math.round(levelDb * 10) / 10,
    }));
}
