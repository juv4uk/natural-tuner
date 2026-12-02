import type { MeasurementRecord } from './measurement';

/**
 * What a run of measurements says about one degree.
 *
 * A tuner shows the deviation of the note being played right now. A player practising
 * needs the other thing: which degrees they keep missing, and in which direction. Ten
 * measurements of Ga at +8 cents is a habit; one measurement is a moment.
 *
 * The aggregation is deliberately plain - mean, spread, count - because anything
 * cleverer would need assumptions about how the samples were taken, and the record does
 * not carry them.
 */

export interface DegreeSummary {
  /** Stable identity of the degree across profiles. */
  key: string;
  label: string;
  /** Exact ratio as written in the profile, so the summary is not a floating-point guess. */
  ratio: { numerator: number; denominator: number };
  count: number;
  /** Mean signed deviation in cents. Positive means sharp. */
  meanCents: number;
  /** Smallest and largest deviation seen, in cents. */
  minCents: number;
  maxCents: number;
  /** Mean absolute deviation, the honest "how far off" number. */
  meanAbsoluteCents: number;
}

export interface PracticeSummaryOptions {
  /** Ignore degrees with fewer measurements than this. Default 3: two samples are not a habit. */
  minimumCount?: number;
  /** Restrict to one profile. Omitted means every profile in the history. */
  profileId?: string;
}

function keyOf(record: MeasurementRecord): string {
  return `${record.profileId}\u0000${record.targetId}`;
}

export function summarisePractice(
  records: readonly MeasurementRecord[],
  options: PracticeSummaryOptions = {},
): DegreeSummary[] {
  const minimumCount = options.minimumCount ?? 3;
  if (!Number.isFinite(minimumCount) || minimumCount < 1) {
    throw new RangeError('Мінімальна кількість вимірювань мусить бути додатною.');
  }

  const groups = new Map<string, MeasurementRecord[]>();
  for (const record of records) {
    if (options.profileId !== undefined && record.profileId !== options.profileId) {
      continue;
    }
    if (!Number.isFinite(record.centsDeviation)) {
      continue;
    }
    const key = keyOf(record);
    const bucket = groups.get(key);
    if (bucket === undefined) {
      groups.set(key, [record]);
    } else {
      bucket.push(record);
    }
  }

  const summaries: DegreeSummary[] = [];
  for (const [key, bucket] of groups) {
    if (bucket.length < minimumCount) {
      continue;
    }
    const deviations = bucket.map((record) => record.centsDeviation);
    const total = deviations.reduce((sum, value) => sum + value, 0);
    const absolute = deviations.reduce((sum, value) => sum + Math.abs(value), 0);
    const first = bucket[0]!;
    summaries.push({
      key,
      label: first.targetLabel,
      ratio: {
        numerator: first.targetRatioNumerator,
        denominator: first.targetRatioDenominator,
      },
      count: bucket.length,
      meanCents: total / bucket.length,
      minCents: Math.min(...deviations),
      maxCents: Math.max(...deviations),
      meanAbsoluteCents: absolute / bucket.length,
    });
  }

  // Worst first: the point of the summary is to show what to work on, and a list sorted
  // by label would bury it.
  return summaries.sort((first, second) => second.meanAbsoluteCents - first.meanAbsoluteCents);
}
