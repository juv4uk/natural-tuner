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

/** Instruments present in a history, in the order they first appear. */
export function practiceInstruments(records: readonly MeasurementRecord[]): string[] {
  const seen = new Set<string>();
  for (const record of records) {
    const instrument = record.instrument.trim();
    if (instrument.length > 0) {
      seen.add(instrument);
    }
  }
  return [...seen];
}

export interface PracticeSummaryOptions {
  /** Ignore degrees with fewer measurements than this. Default 3: two samples are not a habit. */
  minimumCount?: number;
  /** Restrict to one profile. Omitted means every profile in the history. */
  profileId?: string;
  /**
   * Ignore measurements captured before this ISO timestamp. Omitted means all time.
   *
   * A habit from two months ago should not outvote this week: the summary is about what
   * the player is doing now, and a mean over all of history quietly mixes the two.
   */
  sinceIso?: string;
  /**
   * Restrict to one instrument. Omitted means every instrument.
   *
   * A summary that mixes a tenor saxophone with a bamboo flute says "you are sharp on
   * Ga" about two different instruments, which is not a statement about either.
   */
  instrument?: string;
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

  const sinceMs = options.sinceIso === undefined ? null : Date.parse(options.sinceIso);
  if (sinceMs !== null && Number.isNaN(sinceMs)) {
    throw new RangeError('Початкова дата мусить бути датою ISO.');
  }

  const groups = new Map<string, MeasurementRecord[]>();
  for (const record of records) {
    if (options.profileId !== undefined && record.profileId !== options.profileId) {
      continue;
    }
    if (options.instrument !== undefined && record.instrument !== options.instrument) {
      continue;
    }
    if (sinceMs !== null && Date.parse(record.capturedAt) < sinceMs) {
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

export interface PracticeSummaryExportMeta {
  /** Instruments the summary covers, or null when it mixes several. */
  instrument: string | null;
  /** The window the summary covers, in days, or null for all of the history. */
  windowDays: number | null;
  /** Newest measurement the window was anchored on. */
  anchoredOn: string | null;
}

function csvCell(value: string | number | null): string {
  let text = value === null ? '' : String(value);
  // A spreadsheet treats a leading =, +, @ or - as a formula. A degree label typed by a
  // user must not become one.
  if (typeof value === 'string' && /^[=+@-]/u.test(text.trimStart())) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/gu, '""')}"`;
}

/**
 * The practice summary as a spreadsheet, so it can leave the app.
 *
 * A summary a player cannot send to a teacher is a summary that stays on one phone. The
 * provenance columns matter as much as the numbers: "you are 8 cents sharp on Ga" is
 * only meaningful with the instrument and the window it was measured over.
 */
export function serializePracticeSummaryCsv(
  rows: readonly DegreeSummary[],
  meta: PracticeSummaryExportMeta,
): string {
  const header = [
    'degree',
    'ratio',
    'measurements',
    'mean_cents',
    'mean_absolute_cents',
    'min_cents',
    'max_cents',
    'instrument',
    'window_days',
    'window_anchored_on',
  ];
  const lines = [header.map((cell) => csvCell(cell)).join(',')];
  for (const row of rows) {
    lines.push([
      csvCell(row.label),
      csvCell(`${row.ratio.numerator}/${row.ratio.denominator}`),
      csvCell(row.count),
      csvCell(row.meanCents.toFixed(2)),
      csvCell(row.meanAbsoluteCents.toFixed(2)),
      csvCell(row.minCents.toFixed(2)),
      csvCell(row.maxCents.toFixed(2)),
      csvCell(meta.instrument),
      csvCell(meta.windowDays),
      csvCell(meta.anchoredOn),
    ].join(','));
  }
  // BOM so a spreadsheet opens Cyrillic labels as UTF-8 instead of mojibake.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
