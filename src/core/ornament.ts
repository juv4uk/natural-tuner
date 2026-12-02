export interface PitchTracePoint {
  timeMs: number;
  frequencyHz: number;
}

/** Shared application threshold: longer intervals are missing data, never inferred pitch motion. */
export const DEFAULT_MAX_INTERPOLATION_GAP_MS = 100;

export type GlideDirection = 'ascending' | 'descending' | 'stationary';
export type OrnamentPhaseKind = 'glide' | 'hold' | 'gap';

export interface OrnamentPhase {
  kind: OrnamentPhaseKind;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  startFrequencyHz: number;
  endFrequencyHz: number;
  direction: GlideDirection | null;
  /** Null for a gap: endpoint distance is known, but the unobserved path is not. */
  intervalCents: number | null;
  /** Null for a gap: no velocity is inferred across missing observations. */
  meanRateCentsPerSecond: number | null;
  segmentIndex: number;
}

export interface OrnamentAnalysisOptions {
  /** Lowest modulation frequency to consider, in Hz. */
  minModulationHz?: number;
  /** Highest modulation frequency to consider, in Hz. */
  maxModulationHz?: number;
  /** Minimum normalized autocorrelation for reporting a periodic modulation. */
  minPeriodicity?: number;
  /** Local pitch slope above which a sample is considered part of a glide, in cents/s. */
  glideThresholdCentsPerSecond?: number;
  /** Minimum duration for an intermediate steady phase to count as a pause, in ms. */
  minPauseDurationMs?: number;
  /** Width of the centered window used to estimate local glide speed, in ms. */
  velocityWindowMs?: number;
  /** Gaps longer than this are split into separate segments instead of interpolated. */
  maxInterpolationGapMs?: number;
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
  /** Number of steady phases located between two moving phases. */
  pauseCount: number;
  /** Combined duration of qualifying intermediate holds, in ms. */
  totalPauseDurationMs: number;
  /** Number of changes between ascending and descending glide phases. */
  directionChanges: number;
  /** Maximum absolute centered-window glide rate, in cents/s. */
  peakLocalGlideRateCentsPerSecond: number;
  /** Number of long missing-data gaps kept separate from measured pitch movement. */
  gapCount: number;
  /** Total elapsed time across long gaps, in ms. */
  totalGapDurationMs: number;
  /** Time-ordered glide, steady and explicit gap phases. A gap is never a glide or a pause. */
  phases: OrnamentPhase[];
  /** Candidate periodic modulation rate after removing the overall glide trend. */
  modulationRateHz: number | null;
  /** Robust 5th-to-95th percentile depth of the detrended modulation, in cents. */
  modulationDepthCents: number | null;
  /** Peak normalized autocorrelation supporting the candidate periodic modulation. */
  modulationPeriodicity: number | null;
}

interface TraceSegment {
  startIndex: number;
  endIndex: number;
}

interface UniformTrace {
  timeMs: number[];
  timeSeconds: number[];
  cents: number[];
  intervalMs: number;
  segments: TraceSegment[];
  gapCount: number;
  totalGapDurationMs: number;
}

interface IndexedPhase {
  kind: OrnamentPhaseKind;
  direction: Exclude<GlideDirection, 'stationary'> | null;
  startIndex: number;
  endIndex: number;
  segmentIndex: number;
}

const DEFAULTS: Required<OrnamentAnalysisOptions> = {
  minModulationHz: 0.5,
  maxModulationHz: 12,
  minPeriodicity: 0.6,
  glideThresholdCentsPerSecond: 25,
  minPauseDurationMs: 80,
  velocityWindowMs: 60,
  maxInterpolationGapMs: DEFAULT_MAX_INTERPOLATION_GAP_MS,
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

function resampleUniform(
  points: readonly PitchTracePoint[],
  maxInterpolationGapMs: number,
): UniformTrace {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const continuousIntervals = intervals.filter((interval) => interval <= maxInterpolationGapMs);
  const intervalMs = median(continuousIntervals.length > 0 ? continuousIntervals : intervals);
  const rawSegments: Array<{ start: number; end: number }> = [];
  let segmentStart = 0;

  for (let index = 1; index < points.length; index += 1) {
    const elapsed = points[index]!.timeMs - points[index - 1]!.timeMs;
    if (elapsed > maxInterpolationGapMs) {
      rawSegments.push({ start: segmentStart, end: index - 1 });
      segmentStart = index;
    }
  }
  rawSegments.push({ start: segmentStart, end: points.length - 1 });

  const timeMs: number[] = [];
  const timeSeconds: number[] = [];
  const cents: number[] = [];
  const segments: TraceSegment[] = [];
  const referenceHz = points[0]!.frequencyHz;

  for (const rawSegment of rawSegments) {
    const outputStart = timeMs.length;
    const first = points[rawSegment.start]!;
    const last = points[rawSegment.end]!;
    const durationMs = last.timeMs - first.timeMs;
    const count = Math.max(1, Math.floor(durationMs / intervalMs) + 1);
    let sourceIndex = rawSegment.start;

    for (let sampleIndex = 0; sampleIndex < count; sampleIndex += 1) {
      const time = first.timeMs + sampleIndex * intervalMs;
      while (sourceIndex < rawSegment.end - 1 && points[sourceIndex + 1]!.timeMs < time) {
        sourceIndex += 1;
      }
      const left = points[sourceIndex]!;
      const right = points[Math.min(sourceIndex + 1, rawSegment.end)]!;
      const span = right.timeMs - left.timeMs;
      const fraction = span === 0 ? 0 : (time - left.timeMs) / span;
      const frequencyHz = left.frequencyHz + (right.frequencyHz - left.frequencyHz) * fraction;
      timeMs.push(time);
      timeSeconds.push((time - points[0]!.timeMs) / 1000);
      cents.push(centsBetween(frequencyHz, referenceHz));
    }

    // Preserve the exact final observation even when the duration is not an
    // integer multiple of the uniform interval.
    if (durationMs > 0 && timeMs.at(-1)! < last.timeMs) {
      timeMs.push(last.timeMs);
      timeSeconds.push((last.timeMs - points[0]!.timeMs) / 1000);
      cents.push(centsBetween(last.frequencyHz, referenceHz));
    }
    segments.push({ startIndex: outputStart, endIndex: timeMs.length - 1 });
  }

  let totalGapDurationMs = 0;
  for (let index = 1; index < rawSegments.length; index += 1) {
    totalGapDurationMs +=
      points[rawSegments[index]!.start]!.timeMs -
      points[rawSegments[index - 1]!.end]!.timeMs;
  }

  return {
    timeMs,
    timeSeconds,
    cents,
    intervalMs,
    segments,
    gapCount: Math.max(0, segments.length - 1),
    totalGapDurationMs,
  };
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

function estimateLocalRates(
  trace: UniformTrace,
  windowMs: number,
): number[] {
  const radius = Math.max(1, Math.round(windowMs / (2 * trace.intervalMs)));
  const rates = trace.cents.map(() => 0);

  for (const segment of trace.segments) {
    for (let index = segment.startIndex; index <= segment.endIndex; index += 1) {
      const left = Math.max(segment.startIndex, index - radius);
      const right = Math.min(segment.endIndex, index + radius);
      const elapsedSeconds = (trace.timeMs[right]! - trace.timeMs[left]!) / 1000;
      if (elapsedSeconds > 0) {
        rates[index] = (trace.cents[right]! - trace.cents[left]!) / elapsedSeconds;
      }
    }
  }

  return rates;
}

function classifyPhases(
  localRates: readonly number[],
  trace: UniformTrace,
  options: Required<OrnamentAnalysisOptions>,
): IndexedPhase[] {
  const phases: IndexedPhase[] = [];

  for (const [segmentIndex, segment] of trace.segments.entries()) {
    if (segmentIndex > 0) {
      const previous = trace.segments[segmentIndex - 1]!;
      phases.push({
        kind: 'gap',
        direction: null,
        startIndex: previous.endIndex,
        endIndex: segment.startIndex,
        segmentIndex: segmentIndex - 1,
      });
    }

    const labels: Array<'glide' | 'hold'> = [];
    const directions: Array<Exclude<GlideDirection, 'stationary'> | null> = [];
    for (let index = segment.startIndex; index <= segment.endIndex; index += 1) {
      const rate = localRates[index]!;
      labels.push(Math.abs(rate) < options.glideThresholdCentsPerSecond ? 'hold' : 'glide');
      directions.push(rate > options.glideThresholdCentsPerSecond
        ? 'ascending'
        : rate < -options.glideThresholdCentsPerSecond
          ? 'descending'
          : null);
    }

    const segmentPhases: IndexedPhase[] = [];
    let startIndex = segment.startIndex;
    for (let index = segment.startIndex + 1; index <= segment.endIndex + 1; index += 1) {
      const localStart = startIndex - segment.startIndex;
      const localCurrent = index - segment.startIndex;
      if (index <= segment.endIndex &&
          labels[localCurrent] === labels[localStart] &&
          directions[localCurrent] === directions[localStart]) {
        continue;
      }
      segmentPhases.push({
        kind: labels[localStart]!,
        direction: directions[localStart]!,
        startIndex,
        endIndex: index - 1,
        segmentIndex,
      });
      startIndex = index;
    }

    // A short stationary dip between two glides in the same direction is usually
    // smoothing noise, not a genuine intermediate held swara. Bridge only within
    // the same contiguous segment; never bridge across a data gap.
    for (let index = 1; index < segmentPhases.length - 1;) {
      const phase = segmentPhases[index]!;
      const durationMs = trace.timeMs[phase.endIndex]! - trace.timeMs[phase.startIndex]!;
      const previous = segmentPhases[index - 1]!;
      const next = segmentPhases[index + 1]!;
      if (phase.kind === 'hold' &&
          durationMs < options.minPauseDurationMs &&
          previous.kind === 'glide' &&
          next.kind === 'glide' &&
          previous.direction === next.direction) {
        segmentPhases.splice(index - 1, 3, {
          kind: 'glide',
          direction: previous.direction,
          startIndex: previous.startIndex,
          endIndex: next.endIndex,
          segmentIndex,
        });
        index = Math.max(1, index - 1);
      } else {
        index += 1;
      }
    }

    phases.push(...segmentPhases);
  }

  return phases;
}

function materializePhases(
  indexedPhases: readonly IndexedPhase[],
  trace: UniformTrace,
  referenceHz: number,
): OrnamentPhase[] {
  return indexedPhases.map((phase) => {
    const startTimeMs = trace.timeMs[phase.startIndex]!;
    const endTimeMs = trace.timeMs[phase.endIndex]!;
    const startCents = trace.cents[phase.startIndex]!;
    const endCents = trace.cents[phase.endIndex]!;
    const durationMs = Math.max(0, endTimeMs - startTimeMs);
    const startFrequencyHz = referenceHz * 2 ** (startCents / 1200);
    const endFrequencyHz = referenceHz * 2 ** (endCents / 1200);

    if (phase.kind === 'gap') {
      return {
        kind: 'gap' as const,
        startTimeMs,
        endTimeMs,
        durationMs,
        startFrequencyHz,
        endFrequencyHz,
        intervalCents: null,
        direction: null,
        meanRateCentsPerSecond: null,
        segmentIndex: phase.segmentIndex,
      };
    }

    const intervalCents = endCents - startCents;
    return {
      kind: phase.kind,
      startTimeMs,
      endTimeMs,
      durationMs,
      startFrequencyHz,
      endFrequencyHz,
      intervalCents,
      direction: phase.direction,
      meanRateCentsPerSecond: durationMs > 0 ? intervalCents / (durationMs / 1000) : 0,
      segmentIndex: phase.segmentIndex,
    };
  });
}

/**
 * Summarize a measured pitch trajectory. This reports numerical features only:
 * it does not label a trace as meend, andolan, gamak, or murki.
 *
 * Local glide phases and intermediate holds are descriptive features. A hold is
 * counted as a pause only when it is between two moving phases and lasts long enough.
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
  if (!Number.isFinite(options.glideThresholdCentsPerSecond) ||
      options.glideThresholdCentsPerSecond <= 0) {
    throw new RangeError('Glide threshold must be greater than zero.');
  }
  if (!Number.isFinite(options.minPauseDurationMs) || options.minPauseDurationMs <= 0 ||
      !Number.isFinite(options.velocityWindowMs) || options.velocityWindowMs <= 0) {
    throw new RangeError('Pause duration and velocity window must be greater than zero.');
  }
  if (!Number.isFinite(options.maxInterpolationGapMs) || options.maxInterpolationGapMs <= 0) {
    throw new RangeError('Maximum interpolation gap must be greater than zero.');
  }

  const trace = resampleUniform(points, options.maxInterpolationGapMs);
  const durationMs = points.at(-1)!.timeMs - points[0]!.timeMs;
  const regression = linearRegression(trace.timeSeconds, trace.cents);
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
      const elapsed = points[index]!.timeMs - points[index - 1]!.timeMs;
      if (elapsed > options.maxInterpolationGapMs) continue;
      const previous = centsBetween(points[index - 1]!.frequencyHz, firstFrequencyHz);
      const current = centsBetween(points[index]!.frequencyHz, firstFrequencyHz);
      const delta = current - previous;
      directedMovement += directionSign * delta;
      totalMovement += Math.abs(delta);
    }
    monotonicityPercent = totalMovement === 0
      ? null
      : Math.max(0, Math.min(100, (directedMovement / totalMovement) * 100));
  }

  const localRates = estimateLocalRates(trace, options.velocityWindowMs);
  const indexedPhases = classifyPhases(localRates, trace, options);
  const phases = materializePhases(indexedPhases, trace, firstFrequencyHz);
  const glidePhases = phases.filter((phase) => phase.kind === 'glide');
  const qualifyingPauses = phases.filter((phase, index) =>
    phase.kind === 'hold' &&
    phase.durationMs >= options.minPauseDurationMs &&
    index > 0 &&
    index < phases.length - 1 &&
    phases[index - 1]!.kind === 'glide' &&
    phases[index + 1]!.kind === 'glide',
  );
  let directionChanges = 0;
  let previousDirection: Exclude<GlideDirection, 'stationary'> | null = null;
  let previousSegmentIndex = -1;
  for (const phase of glidePhases) {
    if (phase.direction === null || phase.direction === 'stationary') continue;
    if (phase.segmentIndex === previousSegmentIndex &&
        previousDirection !== null &&
        phase.direction !== previousDirection) {
      directionChanges += 1;
    }
    previousDirection = phase.direction;
    previousSegmentIndex = phase.segmentIndex;
  }
  const peakLocalGlideRateCentsPerSecond = Math.max(
    0,
    ...localRates.filter((rate) => Math.abs(rate) >= options.glideThresholdCentsPerSecond)
      .map((rate) => Math.abs(rate)),
  );
  let modulation: { rateHz: number; depthCents: number; periodicity: number } | null = null;
  for (const segment of trace.segments) {
    const segmentTimes = trace.timeSeconds.slice(segment.startIndex, segment.endIndex + 1);
    const segmentCents = trace.cents.slice(segment.startIndex, segment.endIndex + 1);
    if (segmentCents.length < 4) continue;
    // Remove the local glide trend independently in each continuous segment.
    // A step between segments is an unobserved gap, not periodic modulation.
    const segmentTrend = linearRegression(segmentTimes, segmentCents);
    const segmentResidual = segmentCents.map((value, index) =>
      value - (segmentTrend.intercept + segmentTrend.slope * segmentTimes[index]!),
    );
    const candidate = estimateModulation(segmentResidual, trace.intervalMs, options);
    if (candidate && (!modulation || candidate.periodicity > modulation.periodicity)) {
      modulation = candidate;
    }
  }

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
    gapCount: trace.gapCount,
    totalGapDurationMs: trace.totalGapDurationMs,
    pauseCount: qualifyingPauses.length,
    totalPauseDurationMs: qualifyingPauses.reduce((sum, phase) => sum + phase.durationMs, 0),
    directionChanges,
    peakLocalGlideRateCentsPerSecond,
    phases,
    modulationRateHz: modulation?.rateHz ?? null,
    modulationDepthCents: modulation?.depthCents ?? null,
    modulationPeriodicity: modulation?.periodicity ?? null,
  };
}
