/**
 * Accepting a measured Sa from the microphone.
 *
 * Hindustani players set Sa to their own instrument, not to a reference tone, so
 * the tuner must be able to take Sa from a measurement. But a single frame is not
 * a tonic: it is one reading of one breath, and a note that drifts by 40 cents
 * while the player settles would silently become the tuning of every later note.
 *
 * So acceptance is explicit: several frames, close together, and a decision by
 * the player. Nothing here sets Sa on its own.
 */

export interface SaFrame {
  frequencyHz: number;
  /** Detector periodicity, 0..1. Frames below the threshold are ignored. */
  periodicity?: number;
}

export interface MeasuredSaOptions {
  /** How many usable frames are required before a value is offered at all. */
  minimumFrames?: number;
  /** Largest tolerated spread between frames, in cents. */
  toleranceCents?: number;
  /** Frames less periodic than this are discarded as unusable. */
  minimumPeriodicity?: number;
}

export type MeasuredSa =
  | { status: 'insufficient'; usableFrames: number; reason: string }
  | { status: 'unstable'; spreadCents: number; reason: string }
  | { status: 'candidate'; frequencyHz: number; spreadCents: number; usableFrames: number };

const DEFAULT_MINIMUM_FRAMES = 8;
const DEFAULT_TOLERANCE_CENTS = 15;
const DEFAULT_MINIMUM_PERIODICITY = 0.8;

function centsBetween(first: number, second: number): number {
  return 1200 * Math.log2(first / second);
}

function validateOptions(options: Required<MeasuredSaOptions>): void {
  if (!Number.isInteger(options.minimumFrames) || options.minimumFrames < 1) {
    throw new RangeError('Мінімальна кількість кадрів має бути цілим числом від 1.');
  }
  if (!Number.isFinite(options.toleranceCents) || options.toleranceCents < 0) {
    throw new RangeError('Допуск розкиду має бути скінченним числом від 0¢.');
  }
  if (
    !Number.isFinite(options.minimumPeriodicity) ||
    options.minimumPeriodicity < 0 ||
    options.minimumPeriodicity > 1
  ) {
    throw new RangeError('Мінімальна періодичність має бути в межах від 0 до 1.');
  }
}

function isUsableFrame(frame: SaFrame, minimumPeriodicity: number): boolean {
  if (!Number.isFinite(frame.frequencyHz) || frame.frequencyHz <= 0) return false;

  if (frame.periodicity === undefined) return true;
  return (
    Number.isFinite(frame.periodicity) &&
    frame.periodicity >= 0 &&
    frame.periodicity <= 1 &&
    frame.periodicity >= minimumPeriodicity
  );
}

/** Median without the overflow risk of adding two large finite frequencies. */
function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) return sorted[middle]!;
  const lower = sorted[middle - 1]!;
  const upper = sorted[middle]!;
  return lower + (upper - lower) / 2;
}

/**
 * Decide whether the frames are steady enough to *offer* as Sa.
 *
 * The result is always a candidate or a refusal. There is no branch that sets
 * Sa by itself, which is the point: criterion 3 of issue #35 asks for user
 * confirmation, and a function that can confirm on the player's behalf would
 * make that criterion untestable.
 *
 * Invalid detector quality values are discarded, not treated as high confidence.
 * Configuration errors throw RangeError so a broken threshold cannot silently
 * turn an unstable recording into an acceptable tonic.
 */
export function measureSa(frames: readonly SaFrame[], options: MeasuredSaOptions = {}): MeasuredSa {
  if (!Array.isArray(frames)) {
    throw new TypeError('Кадри для вимірювання Sa мають бути масивом.');
  }

  const resolvedOptions = {
    minimumFrames: options.minimumFrames ?? DEFAULT_MINIMUM_FRAMES,
    toleranceCents: options.toleranceCents ?? DEFAULT_TOLERANCE_CENTS,
    minimumPeriodicity: options.minimumPeriodicity ?? DEFAULT_MINIMUM_PERIODICITY,
  };
  validateOptions(resolvedOptions);

  const usable = frames.filter((frame) =>
    frame !== null &&
    typeof frame === 'object' &&
    isUsableFrame(frame, resolvedOptions.minimumPeriodicity),
  );

  if (usable.length < resolvedOptions.minimumFrames) {
    return {
      status: 'insufficient',
      usableFrames: usable.length,
      reason: `Потрібно щонайменше ${resolvedOptions.minimumFrames} стабільних кадрів, є ${usable.length}.`,
    };
  }

  const frequencies = usable.map((frame) => frame.frequencyHz);
  const { lowest, highest } = frequencies.reduce(
    (range, frequencyHz) => ({
      lowest: Math.min(range.lowest, frequencyHz),
      highest: Math.max(range.highest, frequencyHz),
    }),
    { lowest: Number.POSITIVE_INFINITY, highest: Number.NEGATIVE_INFINITY },
  );
  const spreadCents = Math.abs(centsBetween(highest, lowest));

  if (spreadCents > resolvedOptions.toleranceCents) {
    return {
      status: 'unstable',
      spreadCents,
      reason: `Розкид ${spreadCents.toFixed(1)}¢ перевищує межу ${resolvedOptions.toleranceCents}¢. Тримайте ноту рівніше.`,
    };
  }

  // The median resists the one frame that slipped through the periodicity gate.
  return {
    status: 'candidate',
    frequencyHz: medianOf(frequencies),
    spreadCents,
    usableFrames: usable.length,
  };
}
