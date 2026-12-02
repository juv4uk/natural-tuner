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

/**
 * Decide whether the frames are steady enough to *offer* as Sa.
 *
 * The result is always a candidate or a refusal. There is no branch that sets
 * Sa by itself, which is the point: criterion 3 of issue #35 asks for user
 * confirmation, and a function that can confirm on the player's behalf would
 * make that criterion untestable.
 */
export function measureSa(frames: readonly SaFrame[], options: MeasuredSaOptions = {}): MeasuredSa {
  const minimumFrames = options.minimumFrames ?? DEFAULT_MINIMUM_FRAMES;
  const toleranceCents = options.toleranceCents ?? DEFAULT_TOLERANCE_CENTS;
  const minimumPeriodicity = options.minimumPeriodicity ?? DEFAULT_MINIMUM_PERIODICITY;

  const usable = frames.filter(
    (frame) =>
      Number.isFinite(frame.frequencyHz) &&
      frame.frequencyHz > 0 &&
      (frame.periodicity === undefined || frame.periodicity >= minimumPeriodicity),
  );

  if (usable.length < minimumFrames) {
    return {
      status: 'insufficient',
      usableFrames: usable.length,
      reason: `Потрібно щонайменше ${minimumFrames} стабільних кадрів, є ${usable.length}.`,
    };
  }

  const frequencies = usable.map((frame) => frame.frequencyHz);
  const lowest = Math.min(...frequencies);
  const highest = Math.max(...frequencies);
  const spreadCents = Math.abs(centsBetween(highest, lowest));

  if (spreadCents > toleranceCents) {
    return {
      status: 'unstable',
      spreadCents,
      reason: `Розкид ${spreadCents.toFixed(1)}¢ перевищує межу ${toleranceCents}¢. Тримайте ноту рівніше.`,
    };
  }

  // The median resists the one frame that slipped through the periodicity gate.
  const sorted = [...frequencies].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0
      ? ((sorted[middle - 1]! + sorted[middle]!) / 2)
      : sorted[middle]!;

  return { status: 'candidate', frequencyHz: median, spreadCents, usableFrames: usable.length };
}
