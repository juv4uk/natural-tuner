import { computeSpectrum, type Spectrum } from '../audio/spectrum';

export interface BansaxCaptureFrame {
  yinHz: number | null;
  yinPeriodicity: number | null;
  mpmHz: number | null;
  mpmClarity: number | null;
  autocorrelationHz: number | null;
  autocorrelationPeriodicity: number | null;
}

export type BansaxEstimatorStatus = 'stable' | 'unstable' | 'insufficient';

export interface BansaxEstimatorQuality {
  status: BansaxEstimatorStatus;
  frameCount: number;
  /** Central 90% range of accepted frame estimates, in cents. */
  spreadP95P05Cents: number | null;
  /** True when accepted frames contain values separated by approximately an octave. */
  octaveFlipDetected: boolean;
}

export interface BansaxCaptureSummary {
  yinHz: number | null;
  mpmHz: number | null;
  autocorrelationHz: number | null;
  yinFrameCount: number;
  mpmFrameCount: number;
  autocorrelationFrameCount: number;
  yinQuality: BansaxEstimatorQuality;
  mpmQuality: BansaxEstimatorQuality;
  autocorrelationQuality: BansaxEstimatorQuality;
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

function percentile(values: readonly number[], quantile: number): number | null {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const position = (sorted.length - 1) * quantile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower]!;
  const fraction = position - lower;
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * fraction;
}

const MAX_STABLE_CAPTURE_SPREAD_CENTS = 50;
const OCTAVE_FLIP_TOLERANCE_CENTS = 60;

function detectOctaveFlip(log2Frequencies: readonly number[]): boolean {
  for (let left = 0; left < log2Frequencies.length; left += 1) {
    for (let right = left + 1; right < log2Frequencies.length; right += 1) {
      const separationCents = 1200 * Math.abs(log2Frequencies[right]! - log2Frequencies[left]!);
      const octaveCount = Math.round(separationCents / 1200);
      if (
        octaveCount >= 1 &&
        octaveCount <= 3 &&
        Math.abs(separationCents - octaveCount * 1200) <= OCTAVE_FLIP_TOLERANCE_CENTS
      ) return true;
    }
  }
  return false;
}

function summarizeEstimator(
  frequencies: readonly number[],
  minimumFrames: number,
): { frequencyHz: number | null; quality: BansaxEstimatorQuality } {
  const log2Frequencies = frequencies.map((frequency) => Math.log2(frequency));
  const low = percentile(log2Frequencies, 0.05);
  const high = percentile(log2Frequencies, 0.95);
  const spreadP95P05Cents = low === null || high === null
    ? null
    : 1200 * (high - low);
  const octaveFlipDetected = detectOctaveFlip(log2Frequencies);

  const status: BansaxEstimatorStatus = frequencies.length < minimumFrames
    ? 'insufficient'
    : octaveFlipDetected || (spreadP95P05Cents !== null &&
        spreadP95P05Cents > MAX_STABLE_CAPTURE_SPREAD_CENTS)
      ? 'unstable'
      : 'stable';
  const centralLog2Frequency = median(log2Frequencies);

  return {
    // A central estimate is published only when the accepted frames form one
    // sufficiently tight cluster. The median is taken in log space (cents),
    // not by averaging frequencies from potentially different octaves.
    frequencyHz: status === 'stable' && centralLog2Frequency !== null
      ? 2 ** centralLog2Frequency
      : null,
    quality: {
      status,
      frameCount: frequencies.length,
      spreadP95P05Cents,
      octaveFlipDetected,
    },
  };
}

/**
 * Robustly summarizes independent pitch estimators across a short microphone
 * capture. Each estimator has its own confidence gate and minimum frame count;
 * one clean YIN frame is not silently promoted into a stable measurement.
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

  const yinSummary = summarizeEstimator(yin, minimumFrames);
  const mpmSummary = summarizeEstimator(mpm, minimumFrames);
  const autocorrelationSummary = summarizeEstimator(autocorrelation, minimumFrames);

  return {
    yinHz: yinSummary.frequencyHz,
    mpmHz: mpmSummary.frequencyHz,
    autocorrelationHz: autocorrelationSummary.frequencyHz,
    yinFrameCount: yin.length,
    mpmFrameCount: mpm.length,
    autocorrelationFrameCount: autocorrelation.length,
    yinQuality: yinSummary.quality,
    mpmQuality: mpmSummary.quality,
    autocorrelationQuality: autocorrelationSummary.quality,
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
