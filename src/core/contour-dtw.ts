import type { PitchTracePoint } from './ornament';

export interface PitchContourDtwOptions {
  /** Number of normalized-time samples compared by DTW. */
  sampleCount?: number;
  /** Maximum deviation from the normalized diagonal, as a fraction of sequence length. */
  maxWarpRatio?: number;
  /** Reject gaps larger than this multiple of the median sample interval. */
  maxGapFactor?: number;
  /** Shared Sa/reference frequency. Omit to compare contour shape independent of absolute pitch. */
  referenceHz?: number;
}

export interface ContourAlignmentPair {
  referenceIndex: number;
  candidateIndex: number;
}

export interface PitchContourDtwComparison {
  /** Mean absolute point-to-point contour deviation after DTW alignment. */
  meanAbsoluteDeviationCents: number;
  /** Mean absolute deviation at equal normalized-time positions, before DTW warping. */
  sameTimeMeanAbsoluteDeviationCents: number;
  /** Root-mean-square point-to-point contour deviation after DTW alignment. */
  rootMeanSquareDeviationCents: number;
  /** Largest point-to-point contour deviation on the selected path. */
  maximumDeviationCents: number;
  /** Number of matched sample pairs in the optimal path. */
  pathLength: number;
  /** Sample count used after normalized-time resampling. */
  sampleCount: number;
  /** Candidate duration divided by reference duration. */
  durationRatio: number;
  /** Candidate start pitch minus reference start pitch, in cents, before optional shape normalization. */
  startOffsetCents: number;
  /** Monotonic alignment path through the two normalized sequences. */
  alignmentPath: ContourAlignmentPair[];
}

const DEFAULTS: Required<Omit<PitchContourDtwOptions, 'referenceHz'>> = {
  sampleCount: 96,
  maxWarpRatio: 0.2,
  maxGapFactor: 3,
};

function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

function validateTrace(points: readonly PitchTracePoint[], name: string): void {
  if (!Array.isArray(points) || points.length < 4) {
    throw new RangeError(name + ' contour requires at least four samples.');
  }

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    if (!Number.isFinite(point.timeMs) || !Number.isFinite(point.frequencyHz)) {
      throw new TypeError(name + ' contour samples must contain finite timestamps and frequencies.');
    }
    if (point.frequencyHz <= 0) {
      throw new RangeError(name + ' contour frequencies must be greater than zero.');
    }
    if (index > 0 && point.timeMs <= points[index - 1]!.timeMs) {
      throw new RangeError(name + ' contour timestamps must be strictly increasing.');
    }
  }
}

function validateNoLongGaps(
  points: readonly PitchTracePoint[],
  maxGapFactor: number,
  name: string,
): void {
  const intervals = points.slice(1).map((point, index) => point.timeMs - points[index]!.timeMs);
  const typicalIntervalMs = median(intervals);
  const gap = intervals.find((interval) => interval > typicalIntervalMs * maxGapFactor);
  if (gap !== undefined) {
    throw new RangeError(
      name + ' contour contains a long measurement gap; split or recapture it before DTW comparison.',
    );
  }
}

function resampleContour(
  points: readonly PitchTracePoint[],
  sampleCount: number,
  referenceHz: number,
): number[] {
  const startTimeMs = points[0]!.timeMs;
  const durationMs = points[points.length - 1]!.timeMs - startTimeMs;
  const result: number[] = [];
  let sourceIndex = 0;

  for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex += 1) {
    const fraction = sampleIndex / (sampleCount - 1);
    const targetTimeMs = startTimeMs + durationMs * fraction;

    while (sourceIndex < points.length - 2 &&
           points[sourceIndex + 1]!.timeMs < targetTimeMs) {
      sourceIndex += 1;
    }

    const left = points[sourceIndex]!;
    const right = points[sourceIndex + 1]!;
    const span = right.timeMs - left.timeMs;
    const interpolation = span === 0 ? 0 : (targetTimeMs - left.timeMs) / span;
    const leftCents = 1200 * Math.log2(left.frequencyHz / referenceHz);
    const rightCents = 1200 * Math.log2(right.frequencyHz / referenceHz);
    result.push(leftCents + (rightCents - leftCents) * interpolation);
  }

  return result;
}

function dynamicTimeWarp(
  reference: readonly number[],
  candidate: readonly number[],
  maxWarpRatio: number,
): { path: ContourAlignmentPair[]; cost: number } {
  const rows = reference.length;
  const columns = candidate.length;
  const stride = columns + 1;
  const matrixLength = (rows + 1) * (columns + 1);
  const costs = new Float64Array(matrixLength);
  costs.fill(Number.POSITIVE_INFINITY);
  costs[0] = 0;
  const directions = new Uint8Array(matrixLength);

  for (let row = 1; row <= rows; row += 1) {
    for (let column = 1; column <= columns; column += 1) {
      const normalizedRow = (row - 1) / (rows - 1);
      const normalizedColumn = (column - 1) / (columns - 1);
      if (Math.abs(normalizedRow - normalizedColumn) > maxWarpRatio) continue;

      const offset = row * stride + column;
      let bestCost = costs[(row - 1) * stride + column - 1]!;
      let direction = 1; // diagonal
      const verticalCost = costs[(row - 1) * stride + column]!;
      const horizontalCost = costs[row * stride + column - 1]!;

      if (verticalCost < bestCost) {
        bestCost = verticalCost;
        direction = 2;
      }
      if (horizontalCost < bestCost) {
        bestCost = horizontalCost;
        direction = 3;
      }

      if (!Number.isFinite(bestCost)) continue;
      costs[offset] = bestCost + Math.abs(reference[row - 1]! - candidate[column - 1]!);
      directions[offset] = direction;
    }
  }

  const finalCost = costs[rows * stride + columns]!;
  if (!Number.isFinite(finalCost)) {
    throw new RangeError('The selected DTW window does not permit a complete alignment path.');
  }

  const path: ContourAlignmentPair[] = [];
  let row = rows;
  let column = columns;

  while (row > 0 && column > 0) {
    path.push({ referenceIndex: row - 1, candidateIndex: column - 1 });
    const direction = directions[row * stride + column]!;
    if (direction === 1) {
      row -= 1;
      column -= 1;
    } else if (direction === 2) {
      row -= 1;
    } else if (direction === 3) {
      column -= 1;
    } else {
      throw new Error('DTW alignment path is incomplete.');
    }
  }

  if (row !== 0 || column !== 0) {
    throw new Error('DTW alignment did not reach the start of both contours.');
  }

  path.reverse();
  return { path, cost: finalCost };
}

/**
 * Compare two measured pitch contours with constrained Dynamic Time Warping.
 *
 * By default each contour is expressed in cents relative to its own first pitch,
 * so the comparison focuses on shape rather than transposition. Supply referenceHz
 * to compare both contours against the same external Sa/reference pitch.
 *
 * The result measures similarity only. It does not classify musical ornaments.
 */
export function comparePitchContoursDtw(
  referencePoints: readonly PitchTracePoint[],
  candidatePoints: readonly PitchTracePoint[],
  suppliedOptions: PitchContourDtwOptions = {},
): PitchContourDtwComparison {
  validateTrace(referencePoints, 'Reference');
  validateTrace(candidatePoints, 'Candidate');

  const options = { ...DEFAULTS, ...suppliedOptions };
  if (!Number.isSafeInteger(options.sampleCount) ||
      options.sampleCount < 16 || options.sampleCount > 512) {
    throw new RangeError('DTW sample count must be an integer from 16 to 512.');
  }
  if (!Number.isFinite(options.maxWarpRatio) ||
      options.maxWarpRatio < 0 || options.maxWarpRatio > 1) {
    throw new RangeError('Maximum warp ratio must be between zero and one.');
  }
  if (!Number.isFinite(options.maxGapFactor) || options.maxGapFactor <= 1) {
    throw new RangeError('Maximum gap factor must be greater than one.');
  }
  if (suppliedOptions.referenceHz !== undefined &&
      (!Number.isFinite(suppliedOptions.referenceHz) || suppliedOptions.referenceHz <= 0)) {
    throw new RangeError('Shared reference frequency must be greater than zero.');
  }

  validateNoLongGaps(referencePoints, options.maxGapFactor, 'Reference');
  validateNoLongGaps(candidatePoints, options.maxGapFactor, 'Candidate');

  const referenceStartHz = referencePoints[0]!.frequencyHz;
  const candidateStartHz = candidatePoints[0]!.frequencyHz;
  const sharedReferenceHz = suppliedOptions.referenceHz;
  const referenceBaseHz = sharedReferenceHz ?? referenceStartHz;
  const candidateBaseHz = sharedReferenceHz ?? candidateStartHz;

  const reference = resampleContour(referencePoints, options.sampleCount, referenceBaseHz);
  const candidate = resampleContour(candidatePoints, options.sampleCount, candidateBaseHz);
  const sameTimeMeanAbsoluteDeviationCents = reference.reduce(
    (sum, value, index) => sum + Math.abs(value - candidate[index]!),
    0,
  ) / options.sampleCount;
  const alignment = dynamicTimeWarp(reference, candidate, options.maxWarpRatio);
  const deviations = alignment.path.map((pair) =>
    Math.abs(reference[pair.referenceIndex]! - candidate[pair.candidateIndex]!),
  );
  const squaredError = deviations.reduce((sum, value) => sum + value * value, 0);
  const meanAbsoluteDeviationCents = deviations.reduce((sum, value) => sum + value, 0) /
    deviations.length;

  return {
    meanAbsoluteDeviationCents,
    sameTimeMeanAbsoluteDeviationCents,
    rootMeanSquareDeviationCents: Math.sqrt(squaredError / deviations.length),
    maximumDeviationCents: Math.max(...deviations),
    pathLength: alignment.path.length,
    sampleCount: options.sampleCount,
    durationRatio:
      (candidatePoints[candidatePoints.length - 1]!.timeMs - candidatePoints[0]!.timeMs) /
      (referencePoints[referencePoints.length - 1]!.timeMs - referencePoints[0]!.timeMs),
    startOffsetCents: 1200 * Math.log2(candidateStartHz / referenceStartHz),
    alignmentPath: alignment.path,
  };
}
