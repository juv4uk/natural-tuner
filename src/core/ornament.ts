export interface PitchTracePoint {
  timeMs: number;
  frequencyHz: number;
}

export type GlideDirection = 'ascending' | 'descending' | 'stationary';

export interface OrnamentAnalysisOptions {
  /** Lowest modulation frequency to consider, in Hz. */
  minModulationHz?: number;
  /** Highest modulation frequency to consider, in Hz. */
  maxModulationHz?: number;
  /** Minimum normalized autocorrelation for reporting a periodic modulation. */
  minPeriodicity?: number;
}

export interface OrnamentAnalysis {
  durationMs: number;
  sampleCount: number;
  startFrequencyHz: number;
  endFrequencyHz: number;
  minimumFrequencyHz: number;
  maximumFrequencyHz: number;
  /** Signed interval from first to last sample. */
  intervalCents: number;
  direction: GlideDirection;
  /** Signed linear-regression slope after converting pitch to cents. */
  glideRateCentsPerSecond: number;
  /** How consistently adjacent pitch movement follows the net direction. Null for a stationary trace. */
  monotonicityPercent: number | null;
  /** Candidate periodic modulation rate after removing the overall glide trend. */
  modulationRateHz: number | null;
  /** Robust 5th-to-95th percentile depth of the detrended modulation, in cents. */
  modulationDepthCents: number | null;
  /** Peak normalized autocorrelation supporting the candidate periodic modulation. */
  modulationPeriodicity: number | null;
}

interface UniformTrace {
  timeSeconds: number[];
  cents: number[];
  intervalMs: number;
}

const DEFAULTS: Required<OrnamentAnalysisOptions> = {
  minModulationHz: 0.5,
  maxModulationHz: 12,
  minPeriodicity: 0.6,
};

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

function centsBetween(frequencyHz: number, referenceHz: number): number {
  return 1200 * Math.log2(frequencyHz / referenceHz);
}

function resampleUniform(points: readonly PitchTracePoint[]): UniformTrace {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const intervalMs = median(intervals);
  const durationMs = points.at(-1)!.timeMs - points[0]!.timeMs;
  const count = Math.floor(durationMs / intervalMs) + 1;
  const timeSeconds: number[] = [];
  const cents: number[] = [];
  const referenceHz = points[0]!.frequencyHz;
  let sourceIndex = 0;

  for (let sampleIndex = 0; sampleIndex < count; sampleIndex += 1) {
    const timeMs = points[0]!.timeMs + sampleIndex * intervalMs;
    while (sourceIndex < points.length - 2 && points[sourceIndex + 1]!.timeMs < timeMs) {
      sourceIndex += 1;
    }
    const left = points[sourceIndex]!;
    const right = points[sourceIndex + 1]!;
    const span = right.timeMs - left.timeMs;
    const fraction = span === 0 ? 0 : (timeMs - left.timeMs) / span;
    const frequencyHz = left.frequencyHz + (right.frequencyHz - left.frequencyHz) * fraction;
    timeSeconds.push((timeMs - points[0]!.timeMs) / 1000);
    cents.push(centsBetween(frequencyHz, referenceHz));
  }

  return { timeSeconds, cents, intervalMs };
}

function linearRegression(
  x: readonly number[],
  y: readonly number[],
): { intercept: number; slope: number } {
  const meanX = x.reduce((sum, value) => sum + value, 0) / x.length;
  const meanY = y.reduce((sum, value) => sum + value, 0) / y.length;
  let covariance = 0;
  let variance = 0;
  for (let index = 0; index < x.length; index += 1) {
    const dx = x[index]! - meanX;
    covariance += dx * (y[index]! - meanY);
    variance += dx * dx;
  }
  const slope = variance === 0 ? 0 : covariance / variance;
  return { intercept: meanY - slope * meanX, slope };
}

function percentile(values: readonly number[], quantile: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * quantile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower]!;
  const fraction = position - lower;
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * fraction;
}

function estimateModulation(
  residual: readonly number[],
  sampleIntervalMs: number,
  options: Required<OrnamentAnalysisOptions>,
): { rateHz: number; depthCents: number; periodicity: number } | null {
  const sampleRateHz = 1000 / sampleIntervalMs;
  const minLag = Math.max(2, Math.floor(sampleRateHz / options.maxModulationHz));
  const maxLag = Math.min(
    Math.floor((residual.length - 1) / 2),
    Math.ceil(sampleRateHz / options.minModulationHz),
  );
  if (maxLag < minLag) return null;

  const rms = Math.sqrt(residual.reduce((sum, value) => sum + value * value, 0) / residual.length);
  if (rms < 0.5) return null;

  let bestLag = -1;
  let bestCorrelation = -1;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let product = 0;
    let leftEnergy = 0;
    let rightEnergy = 0;
    for (let index = 0; index < residual.length - lag; index += 1) {
      const left = residual[index]!;
      const right = residual[index + lag]!;
      product += left * right;
      leftEnergy += left * left;
      rightEnergy += right * right;
    }
    const denominator = Math.sqrt(leftEnergy * rightEnergy);
    const correlation = denominator === 0 ? 0 : product / denominator;
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }

  if (bestLag < 0 || bestCorrelation < options.minPeriodicity) return null;
  return {
    rateHz: sampleRateHz / bestLag,
    depthCents: percentile(residual, 0.95) - percentile(residual, 0.05),
    periodicity: bestCorrelation,
  };
}

/**
 * Summarize a measured pitch trajectory. This reports numerical features only:
 * it does not label a trace as meend, andolan, gamak, or murki.
 */
export function analyzeOrnamentTrace(
  points: readonly PitchTracePoint[],
  suppliedOptions: OrnamentAnalysisOptions = {},
): OrnamentAnalysis {
  if (!Array.isArray(points) || points.length < 4) {
    throw new RangeError('A pitch trace requires at least four samples.');
  }

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    if (!Number.isFinite(point.timeMs) || !Number.isFinite(point.frequencyHz)) {
      throw new TypeError(`Pitch trace sample ${index} must contain finite values.`);
    }
    if (point.frequencyHz <= 0) {
      throw new RangeError(`Pitch trace sample ${index} frequency must be greater than zero.`);
    }
    if (index > 0 && point.timeMs <= points[index - 1]!.timeMs) {
      throw new RangeError('Pitch trace timestamps must be strictly increasing.');
    }
  }

  const options = { ...DEFAULTS, ...suppliedOptions };
  if (!Number.isFinite(options.minModulationHz) || options.minModulationHz <= 0 ||
      !Number.isFinite(options.maxModulationHz) || options.maxModulationHz <= options.minModulationHz) {
    throw new RangeError('Modulation frequency bounds must be positive and increasing.');
  }
  if (!Number.isFinite(options.minPeriodicity) ||
      options.minPeriodicity < 0 || options.minPeriodicity > 1) {
    throw new RangeError('Minimum periodicity must be between zero and one.');
  }

  const trace = resampleUniform(points);
  const durationMs = points.at(-1)!.timeMs - points[0]!.timeMs;
  const regression = linearRegression(trace.timeSeconds, trace.cents);
  const residual = trace.cents.map((value, index) =>
    value - (regression.intercept + regression.slope * trace.timeSeconds[index]!),
  );
  const firstFrequencyHz = points[0]!.frequencyHz;
  const lastFrequencyHz = points.at(-1)!.frequencyHz;
  const intervalCents = centsBetween(lastFrequencyHz, firstFrequencyHz);
  const direction: GlideDirection = intervalCents > 3
    ? 'ascending'
    : intervalCents < -3
      ? 'descending'
      : 'stationary';

  let monotonicityPercent: number | null = null;
  if (direction !== 'stationary') {
    const directionSign = direction === 'ascending' ? 1 : -1;
    let directedMovement = 0;
    let totalMovement = 0;
    for (let index = 1; index < points.length; index += 1) {
      const previous = centsBetween(points[index - 1]!.frequencyHz, firstFrequencyHz);
      const current = centsBetween(points[index]!.frequencyHz, firstFrequencyHz);
      const delta = current - previous;
      directedMovement += directionSign * delta;
      totalMovement += Math.abs(delta);
    }
    monotonicityPercent = totalMovement === 0
      ? 100
      : Math.max(0, Math.min(100, (directedMovement / totalMovement) * 100));
  }

  const modulation = estimateModulation(residual, trace.intervalMs, options);
  return {
    durationMs,
    sampleCount: points.length,
    startFrequencyHz: firstFrequencyHz,
    endFrequencyHz: lastFrequencyHz,
    minimumFrequencyHz: Math.min(...points.map((point) => point.frequencyHz)),
    maximumFrequencyHz: Math.max(...points.map((point) => point.frequencyHz)),
    intervalCents,
    direction,
    glideRateCentsPerSecond: regression.slope,
    monotonicityPercent,
    modulationRateHz: modulation?.rateHz ?? null,
    modulationDepthCents: modulation?.depthCents ?? null,
    modulationPeriodicity: modulation?.periodicity ?? null,
  };
}
