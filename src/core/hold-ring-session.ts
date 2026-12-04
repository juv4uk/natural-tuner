import {
  holdRingState,
  type HoldRingState,
} from './visual-modes';

export interface HoldRingObservation {
  frequencyHz: number;
  targetFrequencyHz: number;
  confidence: number;
  /** Monotonic milliseconds, for example performance.now(). */
  atMs: number;
}

export interface HoldRingSessionOptions {
  windowMs?: number;
  gapMs?: number;
  minimumConfidence?: number;
}

const DEFAULTS: Required<HoldRingSessionOptions> = {
  windowMs: 3_000,
  gapMs: 250,
  minimumConfidence: 0.55,
};

/**
 * Adapts results from the app's existing pitch tracker to the hold-ring core.
 * This class does not inspect PCM and contains no pitch detector.
 */
export class HoldRingSession {
  private readonly samples: Array<{
    tMs: number;
    centsOffTarget: number;
    confidence: number;
  }> = [];

  private readonly options: Required<HoldRingSessionOptions>;

  constructor(options: HoldRingSessionOptions = {}) {
    this.options = { ...DEFAULTS, ...options };
    if (
      !Number.isFinite(this.options.windowMs) ||
      this.options.windowMs <= 0 ||
      !Number.isFinite(this.options.gapMs) ||
      this.options.gapMs <= 0 ||
      !Number.isFinite(this.options.minimumConfidence) ||
      this.options.minimumConfidence < 0 ||
      this.options.minimumConfidence > 1
    ) {
      throw new RangeError('Hold-ring session options are outside their valid ranges.');
    }
  }

  /**
   * Add one accepted tracker result. Invalid, low-confidence, duplicate and
   * out-of-order observations are rejected without refreshing the previous frame.
   */
  addMeasurement(observation: HoldRingObservation): boolean {
    const { frequencyHz, targetFrequencyHz, confidence, atMs } = observation;
    if (
      !Number.isFinite(frequencyHz) ||
      frequencyHz <= 0 ||
      !Number.isFinite(targetFrequencyHz) ||
      targetFrequencyHz <= 0 ||
      !Number.isFinite(confidence) ||
      confidence < this.options.minimumConfidence ||
      confidence > 1 ||
      !Number.isFinite(atMs) ||
      atMs < 0
    ) {
      return false;
    }

    const previous = this.samples[this.samples.length - 1];
    if (previous && atMs <= previous.tMs) return false;

    this.samples.push({
      tMs: atMs,
      centsOffTarget: 1_200 * Math.log2(frequencyHz / targetFrequencyHz),
      confidence,
    });
    this.pruneBeforeWindow(atMs);
    return true;
  }

  /** Evaluate the ring at the current monotonic time; no missing frame is invented. */
  snapshot(nowMs: number, toleranceCents = 10): HoldRingState {
    if (!Number.isFinite(nowMs) || nowMs < 0) {
      throw new RangeError('Snapshot time must be finite and non-negative.');
    }
    if (!Number.isFinite(toleranceCents) || toleranceCents <= 0) {
      throw new RangeError('Tolerance must be finite and positive.');
    }
    return holdRingState(this.samples, {
      windowMs: this.options.windowMs,
      gapMs: this.options.gapMs,
      toleranceCents,
      nowMs,
    });
  }

  /** Clear history when the microphone session or target changes. */
  reset(): void {
    this.samples.length = 0;
  }

  private pruneBeforeWindow(nowMs: number): void {
    const cutoff = nowMs - this.options.windowMs;
    // Keep one sample before the window as a boundary anchor; it contributes
    // no duration outside the rolling window.
    let firstRetained = 0;
    while (
      firstRetained + 1 < this.samples.length &&
      this.samples[firstRetained + 1]!.tMs < cutoff
    ) {
      firstRetained += 1;
    }
    if (firstRetained > 0) this.samples.splice(0, firstRetained);
  }
}
