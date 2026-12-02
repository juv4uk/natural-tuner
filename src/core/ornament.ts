export interface PitchTracePoint {
  timeMs: number;
  frequencyHz: number;
}

export type GlideDirection = 'ascending' | 'descending' | 'stationary';
export type OrnamentPhaseKind = 'glide' | 'hold';

export interface OrnamentPhase {
  segmentIndex: number;
  kind: OrnamentPhaseKind;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  startFrequencyHz: number;
  endFrequencyHz: number;
  intervalCents: number;
  direction: GlideDirection | null;
  meanRateCentsPerSecond: number;
}

export interface OrnamentTraceGap {
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
}

export interface OrnamentModulationCandidate {
  segmentIndex: number;
  rateHz: number;
  depthCents: number;
  periodicity: number;
  durationMs: number;
}

export interface OrnamentAnalysisOptions {
  /** Split across gaps larger than this multiple of the median sample interval. */
  maxGapFactor?: number;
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
  /** Number of continuous time-series segments separated by large gaps. */
  segmentCount: number;
  /** Number and details of unmeasured time gaps. */
  gapCount: number;
  gaps: OrnamentTraceGap[];
  /** Per-segment modulation candidates; no autocorrelation is calculated across gaps. */
  modulationCandidates: OrnamentModulationCandidate[];
  /** Number of steady phases located between two moving phases. */
  pauseCount: number;
  /** Combined duration of qualifying intermediate holds, in ms. */
  totalPauseDurationMs: number;
  /** Number of changes between ascending and descending glide phases. */
  directionChanges: number;
  /** Maximum absolute centered-window glide rate, in cents/s. */
  peakLocalGlideRateCentsPerSecond: number;
  /** Time-ordered glide and steady phases; a steady phase is not automatically a musical pause. */
  phases: OrnamentPhase[];
  /** Candidate periodic modulation rate after removing the overall glide trend. */
  modulationRateHz: number | null;
  /** Robust 5th-to-95th percentile depth of the detrended modulation, in cents. */
  modulationDepthCents: number | null;
  /** Peak normalized autocorrelation supporting the candidate periodic modulation. */
  modulationPeriodicity: number | null;
}

interface UniformTrace {
  timeMs: number[];
  timeSeconds: number[];
  cents: number[];
  intervalMs: number;
}

interface IndexedPhase {
  kind: OrnamentPhaseKind;
  direction: Exclude<GlideDirection, 'stationary'> | null;
  startIndex: number;
  endIndex: number;
}

const DEFAULTS: Required<OrnamentAnalysisOptions> = {
  maxGapFactor: 3,
  minModulationHz: 0.5,
  maxModulationHz: 12,
  minPeriodicity: 0.6,
  glideThresholdCentsPerSecond: 25,
  minPauseDurationMs: 80,
  velocityWindowMs: 60,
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

function splitAtGaps(
  points: readonly PitchTracePoint[],
  maxGapFactor: number,
): { segments: PitchTracePoint[][]; gaps: OrnamentTraceGap[] } {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const typicalIntervalMs = median(intervals);
  const segments: PitchTracePoint[][] = [[points[0]!]];
  const gaps: OrnamentTraceGap[] = [];

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    const intervalMs = current.timeMs - previous.timeMs;
    if (intervalMs > typicalIntervalMs * maxGapFactor) {
      gaps.push({
        startTimeMs: previous.timeMs,
        endTimeMs: current.timeMs,
        durationMs: intervalMs,
      });
      segments.push([]);
    }
    segments.at(-1)!.push(current);
  }

  return { segments, gaps };
}

function resampleUniform(
  points: readonly PitchTracePoint[],
  referenceHz: number,
  originTimeMs: number,
): UniformTrace {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const intervalMs = median(intervals);
  const durationMs = points.at(-1)!.timeMs - points[0]!.timeMs;
  const count = Math.floor(durationMs / intervalMs) + 1;
  const timeMs: number[] = [];
  const timeSeconds: number[] = [];
  const cents: number[] = [];
  let sourceIndex = 0;

  for (let sampleIndex = 0; sampleIndex < count; sampleIndex += 1) {
    const time = points[0]!.timeMs + sampleIndex * intervalMs;
    while (sourceIndex < points.length - 2 && points[sourceIndex + 1]!.timeMs < time) {
      sourceIndex += 1;
    }
    const left = points[sourceIndex]!;
    const right = points[sourceIndex + 1]!;
    const span = right.timeMs - left.timeMs;
    const fraction = span === 0 ? 0 : (time - left.timeMs) / span;
    const frequencyHz = left.frequencyHz + (right.frequencyHz - left.frequencyHz) * fraction;
    timeMs.push(time);
    timeSeconds.push((time - originTimeMs) / 1000);
    cents.push(centsBetween(frequencyHz, referenceHz));
  }

  return { timeMs, timeSeconds, cents, intervalMs };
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
  return trace.cents.map((_, index) => {
    const left = Math.max(0, index - radius);
    const right = Math.min(trace.cents.length - 1, index + radius);
    const elapsedSeconds = (trace.timeMs[right]! - trace.timeMs[left]!) / 1000;
    if (elapsedSeconds <= 0) return 0;
    return (trace.cents[right]! - trace.cents[left]!) / elapsedSeconds;
  });
}

function classifyPhases(
  localRates: readonly number[],
  trace: UniformTrace,
  options: Required<OrnamentAnalysisOptions>,
): IndexedPhase[] {
  const labels: IndexedPhase['kind'][] = localRates.map((rate) =>
    Math.abs(rate) < options.glideThresholdCentsPerSecond ? 'hold' : 'glide',
  );
  const directions = localRates.map((rate): IndexedPhase['direction'] =>
    rate > options.glideThresholdCentsPerSecond
      ? 'ascending'
      : rate < -options.glideThresholdCentsPerSecond
        ? 'descending'
        : null,
  );

  const phases: IndexedPhase[] = [];
  let startIndex = 0;
  for (let index = 1; index <= labels.length; index += 1) {
    if (index < labels.length &&
        labels[index] === labels[startIndex] &&
        directions[index] === directions[startIndex]) {
      continue;
    }
    phases.push({
      kind: labels[startIndex]!,
      direction: directions[startIndex]!,
      startIndex,
      endIndex: index - 1,
    });
    startIndex = index;
  }

  // A short stationary dip between two glides in the same direction is usually
  // smoothing noise, not a genuine intermediate held swara. Bridge only that case.
  for (let index = 1; index < phases.length - 1;) {
    const phase = phases[index]!;
    const durationMs = trace.timeMs[phase.endIndex]! - trace.timeMs[phase.startIndex]!;
    const previous = phases[index - 1]!;
    const next = phases[index + 1]!;
    if (phase.kind === 'hold' &&
        durationMs < options.minPauseDurationMs &&
        previous.kind === 'glide' &&
        next.kind === 'glide' &&
        previous.direction === next.direction) {
      phases.splice(index - 1, 3, {
        kind: 'glide',
        direction: previous.direction,
        startIndex: previous.startIndex,
        endIndex: next.endIndex,
      });
      index = Math.max(1, index - 1);
    } else {
      index += 1;
    }
  }

  return phases;
}

function materializePhases(
  indexedPhases: readonly IndexedPhase[],
  trace: UniformTrace,
  referenceHz: number,
  segmentIndex: number,
): OrnamentPhase[] {
  return indexedPhases.map((phase) => {
    const startTimeMs = trace.timeMs[phase.startIndex]!;
    const endTimeMs = trace.timeMs[phase.endIndex]!;
    const startCents = trace.cents[phase.startIndex]!;
    const endCents = trace.cents[phase.endIndex]!;
    const durationMs = Math.max(0, endTimeMs - startTimeMs);
    const intervalCents = endCents - startCents;
    return {
      segmentIndex,
      kind: phase.kind,
      startTimeMs,
      endTimeMs,
      durationMs,
      startFrequencyHz: referenceHz * 2 ** (startCents / 1200),
      endFrequencyHz: referenceHz * 2 ** (endCents / 1200),
      intervalCents,
      direction: phase.direction,
      meanRateCentsPerSecond: durationMs > 0 ? intervalCents / (durationMs / 1000) : 0,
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

  if (!Number.isFinite(options.maxGapFactor) || options.maxGapFactor <= 1) {
    throw new RangeError('Maximum gap factor must be greater than one.');
  }

  const firstFrequencyHz = points[0]!.frequencyHz;
  const lastFrequencyHz = points.at(-1)!.frequencyHz;
  const originTimeMs = points[0]!.timeMs;
  const durationMs = points.at(-1)!.timeMs - originTimeMs;
  const intervalCents = centsBetween(lastFrequencyHz, firstFrequencyHz);
  const direction: GlideDirection = intervalCents > 3
    ? 'ascending'
    : intervalCents < -3
      ? 'descending'
      : 'stationary';

  const { segments, gaps } = splitAtGaps(points, options.maxGapFactor);
  const analyzedSegments: Array<{
    index: number;
    durationMs: number;
    slope: number;
    phases: OrnamentPhase[];
    glidePhases: OrnamentPhase[];
    pauseCount: number;
    pauseDurationMs: number;
    peakLocalRate: number;
    modulation: OrnamentModulationCandidate | null;
  }> = [];
  const modulationCandidates: OrnamentModulationCandidate[] = [];

  segments.forEach((segment, segmentIndex) => {
    // Very short fragments around a lost pitch-tracker lock are kept as gaps,
    // but cannot support a local velocity, pause or modulation estimate.
    if (segment.length < 4) return;

    const trace = resampleUniform(segment, firstFrequencyHz, originTimeMs);
    const regression = linearRegression(trace.timeSeconds, trace.cents);
    const residual = trace.cents.map((value, index) =>
      value - (regression.intercept + regression.slope * trace.timeSeconds[index]!),
    );
    const localRates = estimateLocalRates(trace, options.velocityWindowMs);
    const indexedPhases = classifyPhases(localRates, trace, options);
    const phases = materializePhases(indexedPhases, trace, firstFrequencyHz, segmentIndex);
    const glidePhases = phases.filter((phase) => phase.kind === 'glide');
    const qualifyingPauses = phases.filter((phase, index) =>
      phase.kind === 'hold' &&
      phase.durationMs >= options.minPauseDurationMs &&
      index > 0 &&
      index < phases.length - 1 &&
      phases[index - 1]!.kind === 'glide' &&
      phases[index + 1]!.kind === 'glide',
    );
    const modulation = estimateModulation(residual, trace.intervalMs, options);
    const candidate: OrnamentModulationCandidate | null = modulation === null
      ? null
      : {
        segmentIndex,
        rateHz: modulation.rateHz,
        depthCents: modulation.depthCents,
        periodicity: modulation.periodicity,
        durationMs: segment.at(-1)!.timeMs - segment[0]!.timeMs,
      };
    if (candidate !== null) modulationCandidates.push(candidate);

    analyzedSegments.push({
      index: segmentIndex,
      durationMs: segment.at(-1)!.timeMs - segment[0]!.timeMs,
      slope: regression.slope,
      phases,
      glidePhases,
      pauseCount: qualifyingPauses.length,
      pauseDurationMs: qualifyingPauses.reduce((sum, phase) => sum + phase.durationMs, 0),
      peakLocalRate: Math.max(
        0,
        ...localRates
          .filter((rate) => Math.abs(rate) >= options.glideThresholdCentsPerSecond)
          .map((rate) => Math.abs(rate)),
      ),
      modulation: candidate,
    });
  });

  let monotonicityPercent: number | null = null;
  if (direction !== 'stationary') {
    const directionSign = direction === 'ascending' ? 1 : -1;
    let directedMovement = 0;
    let totalMovement = 0;
    // Compare only observed adjacent samples within a continuous segment.
    // The missing interval between segments contains no evidence of movement.
    for (const segment of segments) {
      for (let index = 1; index < segment.length; index += 1) {
        const previous = centsBetween(segment[index - 1]!.frequencyHz, firstFrequencyHz);
        const current = centsBetween(segment[index]!.frequencyHz, firstFrequencyHz);
        const delta = current - previous;
        directedMovement += directionSign * delta;
        totalMovement += Math.abs(delta);
      }
    }
    monotonicityPercent = totalMovement === 0
      ? null
      : Math.max(0, Math.min(100, (directedMovement / totalMovement) * 100));
  }

  let directionChanges = 0;
  for (const segment of analyzedSegments) {
    const directionSequence = segment.glidePhases
      .map((phase) => phase.direction)
      .filter((value): value is Exclude<GlideDirection, 'stationary'> => value !== null);
    for (let index = 1; index < directionSequence.length; index += 1) {
      if (directionSequence[index] !== directionSequence[index - 1]) {
        directionChanges += 1;
      }
    }
  }

  const totalAnalyzedDurationMs = analyzedSegments.reduce((sum, segment) => sum + segment.durationMs, 0);
  const glideRateCentsPerSecond = totalAnalyzedDurationMs > 0
    ? analyzedSegments.reduce(
      (sum, segment) => sum + segment.slope * segment.durationMs,
      0,
    ) / totalAnalyzedDurationMs
    : 0;
  const peakLocalGlideRateCentsPerSecond = Math.max(
    0,
    ...analyzedSegments.map((segment) => segment.peakLocalRate),
  );
  const phases = analyzedSegments.flatMap((segment) => segment.phases);
  const modulationCandidates = [...modulationCandidates].sort((left, right) =>
    right.periodicity - left.periodicity || right.durationMs - left.durationMs,
  );
  const strongestModulation = modulationCandidates[0] ?? null;

  return {
    durationMs,
    sampleCount: points.length,
    startFrequencyHz: firstFrequencyHz,
    endFrequencyHz: lastFrequencyHz,
    minimumFrequencyHz: Math.min(...points.map((point) => point.frequencyHz)),
    maximumFrequencyHz: Math.max(...points.map((point) => point.frequencyHz)),
    intervalCents,
    direction,
    glideRateCentsPerSecond,
    monotonicityPercent,
    segmentCount: segments.length,
    gapCount: gaps.length,
    gaps,
    pauseCount: analyzedSegments.reduce((sum, segment) => sum + segment.pauseCount, 0),
    totalPauseDurationMs: analyzedSegments.reduce((sum, segment) => sum + segment.pauseDurationMs, 0),
    directionChanges,
    peakLocalGlideRateCentsPerSecond,
    phases,
    modulationCandidates,
    modulationRateHz: strongestModulation?.rateHz ?? null,
    modulationDepthCents: strongestModulation?.depthCents ?? null,
    modulationPeriodicity: strongestModulation?.periodicity ?? null,
  };
}
