/**
 * Adapter from the existing tuner's qualified pitch estimate to the hold-ring
 * sample contract used by the visualization core.
 *
 * This module does not detect pitch, smooth frequencies, choose a target, or
 * infer missing measurements. The caller supplies the already-selected
 * measured/target frequencies and the confidence of the existing YIN estimate.
 */

export interface TunerPitchFrame {
  /** Monotonic timestamp in milliseconds (for example, performance.now()). */
  timeMs: number;
  /** Already-qualified output of the existing pitch tracker; null means no pitch. */
  measuredFrequencyHz: number | null;
  /** Active target selected by the existing tuner; null means no valid target. */
  targetFrequencyHz: number | null;
  /** Confidence/periodicity from the existing estimator, in the range 0..1. */
  periodicity: number | null;
}

/**
 * Structural equivalent of visual-modes.PitchSample.
 * Kept independent so this adapter can be reviewed before the visual-modes
 * research PR is merged into the default branch.
 */
export interface HoldRingPitchSample {
  /** Monotonic timestamp in milliseconds. */
  tMs: number;
  /** Deviation from the active target; positive means sharp. */
  centsOffTarget: number;
  /** Existing estimator periodicity, retained for downstream confidence gates. */
  confidence: number;
}

export interface HoldRingSampleAdapterOptions {
  /**
   * Minimum accepted estimator periodicity.
   * The current main.ts YIN path qualifies frames at 0.55.
   */
  minimumPeriodicity?: number;
}

const DEFAULT_MINIMUM_PERIODICITY = 0.55;

/**
 * Convert one valid frame from the existing tuner into a hold-ring sample.
 *
 * Invalid, stale/no-pitch, low-confidence, or missing-target frames produce
 * null. The caller must not synthesize a replacement sample: omitting it lets
 * holdRingState's gap/staleness rules account for the missing observation.
 */
export function adaptPitchFrameToHoldRingSample(
  frame: TunerPitchFrame,
  options: HoldRingSampleAdapterOptions = {},
): HoldRingPitchSample | null {
  const minimumPeriodicity = options.minimumPeriodicity ?? DEFAULT_MINIMUM_PERIODICITY;
  if (
    !Number.isFinite(minimumPeriodicity) ||
    minimumPeriodicity < 0 ||
    minimumPeriodicity > 1
  ) {
    throw new RangeError('Minimum periodicity must be finite and between 0 and 1.');
  }

  const {
    timeMs,
    measuredFrequencyHz,
    targetFrequencyHz,
    periodicity,
  } = frame;

  if (
    !Number.isFinite(timeMs) ||
    timeMs < 0 ||
    measuredFrequencyHz === null ||
    targetFrequencyHz === null ||
    periodicity === null ||
    !Number.isFinite(measuredFrequencyHz) ||
    measuredFrequencyHz <= 0 ||
    !Number.isFinite(targetFrequencyHz) ||
    targetFrequencyHz <= 0 ||
    !Number.isFinite(periodicity) ||
    periodicity < minimumPeriodicity ||
    periodicity > 1
  ) {
    return null;
  }

  return {
    tMs: timeMs,
    centsOffTarget: 1200 * Math.log2(measuredFrequencyHz / targetFrequencyHz),
    confidence: periodicity,
  };
}
