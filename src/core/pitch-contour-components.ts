import type { PitchTracePoint } from './ornament';

export type PitchContourDirection = 'ascending' | 'descending';
export type StationaryExtremum = 'maximum' | 'minimum';

export interface PitchContourComponentOptions {
  /** Split the trace instead of interpolating across gaps this much larger than the median sample interval. */
  maxGapFactor?: number;
  /** Absolute gap ceiling in milliseconds; takes precedence over maxGapFactor when supplied. */
  maxGapMs?: number;
  /** Odd-sized median filter applied to pitch in cents before segmentation. */
  medianFilterWindowSamples?: number;
  /** Time width for the centered local-slope estimate, in milliseconds. */
  velocityWindowMs?: number;
  /** Absolute local slope at or below which a frame is considered stationary, in cents/s. */
  stationaryThresholdCentsPerSecond?: number;
  /** Minimum duration for a constant-pitch note component, in milliseconds. */
  minConstantPitchDurationMs?: number;
  /** Minimum rise/fall on both sides of a turning point, in cents. */
  minTurningPointProminenceCents?: number;
  /** Look-around window used to estimate turning-point prominence, in milliseconds. */
  turningPointWindowMs?: number;
}

export interface ConstantPitchNoteComponent {
  kind: 'constant-pitch-note';
  segmentIndex: number;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  medianFrequencyHz: number;
  /** Lower 5th-percentile offset from the component median, in cents. */
  pitchP05OffsetCents: number;
  /** Upper 95th-percentile offset from the component median, in cents. */
  pitchP95OffsetCents: number;
  /** Robust 5th-to-95th percentile width, in cents. */
  pitchSpreadCents: number;
  sampleCount: number;
}

export interface StationaryPitchPoint {
  kind: 'stationary-point';
  segmentIndex: number;
  timeMs: number;
  frequencyHz: number;
  extremum: StationaryExtremum;
  /** Smaller of the pitch excursions on either side of the turning point. */
  prominenceCents: number;
  incomingDirection: PitchContourDirection;
  outgoingDirection: PitchContourDirection;
}

export interface PitchContourGap {
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
}

export interface PitchContourComponents {
  sampleCount: number;
  segmentCount: number;
  constantPitchNotes: ConstantPitchNoteComponent[];
  stationaryPoints: StationaryPitchPoint[];
  gaps: PitchContourGap[];
}

interface UniformPitchTrace {
  timeMs: number[];
  frequencyHz: number[];
  cents: number[];
  intervalMs: number;
}

interface IndexedRange {
  startIndex: number;
  endIndex: number;
}

interface SignificantSlope {
  index: number;
  direction: PitchContourDirection;
}

type ResolvedPitchContourComponentOptions = Required<Omit<PitchContourComponentOptions, 'maxGapMs'>> &
  Pick<PitchContourComponentOptions, 'maxGapMs'>;

const DEFAULTS: Required<Omit<PitchContourComponentOptions, 'maxGapMs'>> = {
  maxGapFactor: 3,
  medianFilterWindowSamples: 3,
  velocityWindowMs: 90,
  stationaryThresholdCentsPerSecond: 18,
  minConstantPitchDurationMs: 120,
  minTurningPointProminenceCents: 12,
  turningPointWindowMs: 450,
};

function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

function percentile(values: readonly number[], quantile: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * quantile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower]!;
  const fraction = position - lower;
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * fraction;
}

function toCents(frequencyHz: number, referenceHz: number): number {
  return 1200 * Math.log2(frequencyHz / referenceHz);
}

function validatePoints(points: readonly PitchTracePoint[]): void {
  if (!Array.isArray(points) || points.length < 4) {
    throw new RangeError('A pitch contour requires at least four samples.');
  }

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    if (!Number.isFinite(point.timeMs) || !Number.isFinite(point.frequencyHz)) {
      throw new TypeError('Pitch contour samples must contain finite timestamps and frequencies.');
    }
    if (point.frequencyHz <= 0) {
      throw new RangeError('Pitch contour frequencies must be greater than zero.');
    }
    if (index > 0 && point.timeMs <= points[index - 1]!.timeMs) {
      throw new RangeError('Pitch contour timestamps must be strictly increasing.');
    }
  }
}

function validateOptions(options: ResolvedPitchContourComponentOptions): void {
  if (!Number.isFinite(options.maxGapFactor) || options.maxGapFactor <= 1) {
    throw new RangeError('Maximum gap factor must be greater than one.');
  }
  if (options.maxGapMs !== undefined &&
      (!Number.isFinite(options.maxGapMs) || options.maxGapMs <= 0)) {
    throw new RangeError('Maximum absolute gap must be greater than zero.');
  }
  if (!Number.isSafeInteger(options.medianFilterWindowSamples) ||
      options.medianFilterWindowSamples < 1 ||
      options.medianFilterWindowSamples > 9 ||
      options.medianFilterWindowSamples % 2 === 0) {
    throw new RangeError('Median filter window must be an odd integer from one to nine.');
  }
  if (!Number.isFinite(options.velocityWindowMs) || options.velocityWindowMs <= 0 ||
      !Number.isFinite(options.stationaryThresholdCentsPerSecond) ||
      options.stationaryThresholdCentsPerSecond < 0 ||
      !Number.isFinite(options.minConstantPitchDurationMs) ||
      options.minConstantPitchDurationMs <= 0 ||
      !Number.isFinite(options.minTurningPointProminenceCents) ||
      options.minTurningPointProminenceCents < 0 ||
      !Number.isFinite(options.turningPointWindowMs) ||
      options.turningPointWindowMs <= 0) {
    throw new RangeError('Contour analysis thresholds must be finite and within their valid ranges.');
  }
}

function splitAtGaps(
  points: readonly PitchTracePoint[],
  maxGapFactor: number,
  maxGapMs?: number,
): { segments: PitchTracePoint[][]; gaps: PitchContourGap[] } {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const continuousIntervals = maxGapMs === undefined
    ? intervals
    : intervals.filter((interval) => interval <= maxGapMs);
  const typicalIntervalMs = median(continuousIntervals.length > 0 ? continuousIntervals : intervals);
  const gapThresholdMs = maxGapMs ?? typicalIntervalMs * maxGapFactor;
  const segments: PitchTracePoint[][] = [[points[0]!]];
  const gaps: PitchContourGap[] = [];

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    const durationMs = current.timeMs - previous.timeMs;

    if (durationMs > gapThresholdMs) {
      gaps.push({
        startTimeMs: previous.timeMs,
        endTimeMs: current.timeMs,
        durationMs,
      });
      segments.push([]);
    }
    segments.at(-1)!.push(current);
  }

  return { segments, gaps };
}

function resampleSegment(points: readonly PitchTracePoint[]): UniformPitchTrace {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const intervalMs = median(intervals);
  const durationMs = points.at(-1)!.timeMs - points[0]!.timeMs;
  const count = Math.floor(durationMs / intervalMs) + 1;
  const timeMs: number[] = [];
  const frequencyHz: number[] = [];
  const referenceHz = points[0]!.frequencyHz;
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
    const frequency = left.frequencyHz + (right.frequencyHz - left.frequencyHz) * fraction;

    timeMs.push(time);
    frequencyHz.push(frequency);
    cents.push(toCents(frequency, referenceHz));
  }

  return { timeMs, frequencyHz, cents, intervalMs };
}

function medianFilter(values: readonly number[], windowSamples: number): number[] {
  if (windowSamples === 1) return [...values];
  const radius = Math.floor(windowSamples / 2);
  return values.map((_, index) => {
    const start = Math.max(0, index - radius);
    const end = Math.min(values.length, index + radius + 1);
    return median(values.slice(start, end));
  });
}

function estimateLocalRates(
  trace: UniformPitchTrace,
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

function findConstantPitchRanges(
  rates: readonly number[],
  trace: UniformPitchTrace,
  options: ResolvedPitchContourComponentOptions,
): IndexedRange[] {
  const stationary = rates.map((rate) =>
    Math.abs(rate) <= options.stationaryThresholdCentsPerSecond
  );
  const ranges: IndexedRange[] = [];
  let startIndex = -1;

  for (let index = 0; index <= stationary.length; index += 1) {
    const active = index < stationary.length && stationary[index]!;
    if (active && startIndex < 0) {
      startIndex = index;
    } else if (!active && startIndex >= 0) {
      const endIndex = index - 1;
      const durationMs = trace.timeMs[endIndex]! - trace.timeMs[startIndex]!;
      if (durationMs >= options.minConstantPitchDurationMs) {
        ranges.push({ startIndex, endIndex });
      }
      startIndex = -1;
    }
  }

  return ranges;
}

function indexIsInRange(index: number, ranges: readonly IndexedRange[]): boolean {
  return ranges.some((range) => index >= range.startIndex && index <= range.endIndex);
}

function materializeConstantPitchNotes(
  ranges: readonly IndexedRange[],
  trace: UniformPitchTrace,
  segmentIndex: number,
): ConstantPitchNoteComponent[] {
  return ranges.map((range) => {
    const startTimeMs = trace.timeMs[range.startIndex]!;
    const endTimeMs = trace.timeMs[range.endIndex]!;
    const durationMs = Math.max(0, endTimeMs - startTimeMs);
    const frequencies = trace.frequencyHz.slice(range.startIndex, range.endIndex + 1);
    const cents = trace.cents.slice(range.startIndex, range.endIndex + 1);
    const middle = median(frequencies);
    const medianCents = toCents(middle, trace.frequencyHz[0]!);
    const spreadValues = cents.map((value) => value - medianCents);
    const pitchP05OffsetCents = percentile(spreadValues, 0.05);
    const pitchP95OffsetCents = percentile(spreadValues, 0.95);

    return {
      kind: 'constant-pitch-note',
      segmentIndex,
      startTimeMs,
      endTimeMs,
      durationMs,
      medianFrequencyHz: middle,
      pitchP05OffsetCents,
      pitchP95OffsetCents,
      pitchSpreadCents: pitchP95OffsetCents - pitchP05OffsetCents,
      sampleCount: range.endIndex - range.startIndex + 1,
    };
  });
}

function findStationaryPoints(
  rates: readonly number[],
  trace: UniformPitchTrace,
  constantRanges: readonly IndexedRange[],
  segmentIndex: number,
  options: ResolvedPitchContourComponentOptions,
): StationaryPitchPoint[] {
  const significantSlopes: SignificantSlope[] = [];
  for (let index = 0; index < rates.length; index += 1) {
    const rate = rates[index]!;
    if (rate > options.stationaryThresholdCentsPerSecond) {
      significantSlopes.push({ index, direction: 'ascending' });
    } else if (rate < -options.stationaryThresholdCentsPerSecond) {
      significantSlopes.push({ index, direction: 'descending' });
    }
  }

  const radius = Math.max(2, Math.round(options.turningPointWindowMs / trace.intervalMs));
  const stationaryPoints: StationaryPitchPoint[] = [];

  for (let index = 1; index < significantSlopes.length; index += 1) {
    const incoming = significantSlopes[index - 1]!;
    const outgoing = significantSlopes[index]!;
    if (incoming.direction === outgoing.direction) continue;

    const lowIndex = incoming.index;
    const highIndex = outgoing.index;
    if (highIndex <= lowIndex) continue;

    const extremum: StationaryExtremum =
      incoming.direction === 'ascending' ? 'maximum' : 'minimum';
    let turningIndex = lowIndex;
    for (let candidate = lowIndex + 1; candidate <= highIndex; candidate += 1) {
      const current = trace.cents[candidate]!;
      const selected = trace.cents[turningIndex]!;
      if ((extremum === 'maximum' && current > selected) ||
          (extremum === 'minimum' && current < selected)) {
        turningIndex = candidate;
      }
    }

    if (indexIsInRange(turningIndex, constantRanges)) continue;

    const leftStart = Math.max(0, turningIndex - radius);
    const rightEnd = Math.min(trace.cents.length - 1, turningIndex + radius);
    if (leftStart >= turningIndex || rightEnd <= turningIndex) continue;

    const leftValues = trace.cents.slice(leftStart, turningIndex);
    const rightValues = trace.cents.slice(turningIndex + 1, rightEnd + 1);
    const leftBaseline = extremum === 'maximum' ? Math.min(...leftValues) : Math.max(...leftValues);
    const rightBaseline = extremum === 'maximum' ? Math.min(...rightValues) : Math.max(...rightValues);
    const turningValue = trace.cents[turningIndex]!;
    const leftExcursion = extremum === 'maximum'
      ? turningValue - leftBaseline
      : leftBaseline - turningValue;
    const rightExcursion = extremum === 'maximum'
      ? turningValue - rightBaseline
      : rightBaseline - turningValue;
    const prominenceCents = Math.min(leftExcursion, rightExcursion);

    if (prominenceCents < options.minTurningPointProminenceCents) continue;

    stationaryPoints.push({
      kind: 'stationary-point',
      segmentIndex,
      timeMs: trace.timeMs[turningIndex]!,
      frequencyHz: trace.frequencyHz[turningIndex]!,
      extremum,
      prominenceCents,
      incomingDirection: incoming.direction,
      outgoingDirection: outgoing.direction,
    });
  }

  return stationaryPoints;
}

/**
 * Extract constant-pitch note regions (CPNs) and turning points (STAs) from
 * a measured pitch contour. The result is descriptive: it never labels a
 * curve as a named gamaka, meend, andolan, or rāga.
 *
 * Long timestamp gaps split the trace. No interpolation is performed across
 * those gaps, because doing so could invent a glide that was never measured.
 */
export function analyzePitchContourComponents(
  points: readonly PitchTracePoint[],
  suppliedOptions: PitchContourComponentOptions = {},
): PitchContourComponents {
  validatePoints(points);

  const options: ResolvedPitchContourComponentOptions = { ...DEFAULTS, ...suppliedOptions };
  validateOptions(options);

  const { segments, gaps } = splitAtGaps(points, options.maxGapFactor, options.maxGapMs);
  const constantPitchNotes: ConstantPitchNoteComponent[] = [];
  const stationaryPoints: StationaryPitchPoint[] = [];
  let segmentCount = 0;

  segments.forEach((segment) => {
    if (segment.length < 4) return;
    const rawTrace = resampleSegment(segment);
    const smoothedCents = medianFilter(rawTrace.cents, options.medianFilterWindowSamples);
    const trace: UniformPitchTrace = {
      ...rawTrace,
      cents: smoothedCents,
    };
    const localRates = estimateLocalRates(trace, options.velocityWindowMs);
    const constantRanges = findConstantPitchRanges(localRates, trace, options);
    const currentSegmentIndex = segmentCount;
    segmentCount += 1;

    constantPitchNotes.push(
      ...materializeConstantPitchNotes(constantRanges, trace, currentSegmentIndex),
    );
    stationaryPoints.push(
      ...findStationaryPoints(localRates, trace, constantRanges, currentSegmentIndex, options),
    );
  });

  return {
    sampleCount: points.length,
    segmentCount,
    constantPitchNotes,
    stationaryPoints,
    gaps,
  };
}
