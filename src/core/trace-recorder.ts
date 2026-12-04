import type { PitchTracePoint } from './ornament';

export type PitchTraceRecorderState = 'idle' | 'recording' | 'stopped' | 'complete';

export interface PitchTraceRecorderOptions {
  /** Minimum time between accepted samples, in milliseconds. */
  minSampleIntervalMs?: number;
  /** Maximum elapsed recording time, in milliseconds. */
  maxDurationMs?: number;
  /** Maximum number of accepted samples. */
  maxSamples?: number;
  /** Lowest accepted fundamental frequency, in Hz. */
  minFrequencyHz?: number;
  /** Highest accepted fundamental frequency, in Hz. */
  maxFrequencyHz?: number;
}

const DEFAULT_OPTIONS: Required<PitchTraceRecorderOptions> = {
  minSampleIntervalMs: 20,
  maxDurationMs: 15_000,
  maxSamples: 5_000,
  minFrequencyHz: 20,
  maxFrequencyHz: 4_000,
};

/**
 * Collects valid pitch estimates for later ornament analysis.
 *
 * The recorder deliberately does not interpolate missing frames or repeat the
 * last valid pitch. Those gaps are meaningful: they can indicate an unstable
 * reed, an attack, silence, or a pitch-tracker failure.
 */
export class PitchTraceRecorder {
  private readonly options: Required<PitchTraceRecorderOptions>;
  private points: PitchTracePoint[] = [];
  private firstAcceptedAtMs: number | null = null;
  private lastObservedAtMs: number | null = null;
  private recorderState: PitchTraceRecorderState = 'idle';

  constructor(options: PitchTraceRecorderOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };

    if (!Number.isFinite(this.options.minSampleIntervalMs) || this.options.minSampleIntervalMs <= 0) {
      throw new RangeError('Minimum sample interval must be greater than zero.');
    }
    if (!Number.isFinite(this.options.maxDurationMs) ||
        this.options.maxDurationMs < this.options.minSampleIntervalMs) {
      throw new RangeError('Maximum duration must be at least one sample interval.');
    }
    if (!Number.isSafeInteger(this.options.maxSamples) || this.options.maxSamples < 4) {
      throw new RangeError('Maximum sample count must be an integer of at least four.');
    }
    if (!Number.isFinite(this.options.minFrequencyHz) || this.options.minFrequencyHz <= 0 ||
        !Number.isFinite(this.options.maxFrequencyHz) ||
        this.options.maxFrequencyHz <= this.options.minFrequencyHz) {
      throw new RangeError('Frequency bounds must be positive and increasing.');
    }
  }

  get state(): PitchTraceRecorderState {
    return this.recorderState;
  }

  get sampleCount(): number {
    return this.points.length;
  }

  /** Time from the record button to the first accepted pitch sample. */
  get firstSampleOffsetMs(): number | null {
    return this.firstAcceptedAtMs;
  }

  get durationMs(): number {
    return this.points.length > 0 ? this.points[this.points.length - 1]!.timeMs : 0;
  }

  /** Start a fresh trace, discarding any previous one. */
  start(): void {
    this.points = [];
    this.firstAcceptedAtMs = null;
    this.lastObservedAtMs = null;
    this.recorderState = 'recording';
  }

  /**
   * Add one pitch estimate.
   *
   * Returns false for invalid/out-of-range readings, samples inside the
   * throttling interval, or calls made while not recording. Finite timestamps
   * must still be strictly increasing, including timestamps whose frequency
   * was rejected.
   */
  add(timeMs: number, frequencyHz: number): boolean {
    if (this.recorderState !== 'recording') return false;
    if (!Number.isFinite(timeMs)) return false;

    if (this.lastObservedAtMs !== null && timeMs <= this.lastObservedAtMs) {
      throw new RangeError('Pitch trace timestamps must be strictly increasing.');
    }
    this.lastObservedAtMs = timeMs;

    if (!Number.isFinite(frequencyHz) ||
        frequencyHz < this.options.minFrequencyHz ||
        frequencyHz > this.options.maxFrequencyHz) {
      return false;
    }

    if (this.firstAcceptedAtMs === null) {
      this.firstAcceptedAtMs = timeMs;
    } else {
      const lastAcceptedPoint = this.points[this.points.length - 1]!;
      const lastAcceptedAtMs = this.firstAcceptedAtMs + lastAcceptedPoint.timeMs;
      if (timeMs - lastAcceptedAtMs < this.options.minSampleIntervalMs) return false;
    }

    const relativeTimeMs = timeMs - this.firstAcceptedAtMs;
    if (relativeTimeMs > this.options.maxDurationMs) {
      this.recorderState = 'complete';
      return false;
    }

    this.points.push({ timeMs: relativeTimeMs, frequencyHz });

    if (relativeTimeMs >= this.options.maxDurationMs || this.points.length >= this.options.maxSamples) {
      this.recorderState = 'complete';
    }
    return true;
  }

  /** Stop the current trace and return an independent snapshot. */
  stop(): PitchTracePoint[] {
    if (this.recorderState === 'recording') this.recorderState = 'stopped';
    return this.getPoints();
  }

  /** Return a defensive copy; callers cannot mutate the recorder's buffer. */
  getPoints(): PitchTracePoint[] {
    return this.points.map((point) => ({ ...point }));
  }

  /** Reset to idle and discard the current trace. */
  reset(): void {
    this.points = [];
    this.firstAcceptedAtMs = null;
    this.lastObservedAtMs = null;
    this.recorderState = 'idle';
  }
}

/** Serialize a captured trace as locale-independent CSV for later analysis. */
export function serializePitchTraceCsv(points: readonly PitchTracePoint[], timeOffsetMs = 0): string {
  if (!Number.isFinite(timeOffsetMs) || timeOffsetMs < 0) {
    throw new RangeError('CSV time offset must be a finite non-negative number.');
  }
  let previousTimeMs = Number.NEGATIVE_INFINITY;
  const rows = ['time_ms,frequency_hz'];

  for (const [index, point] of points.entries()) {
    if (!Number.isFinite(point.timeMs) || !Number.isFinite(point.frequencyHz) || point.frequencyHz <= 0) {
      throw new TypeError(`Pitch trace sample ${index} must contain a finite timestamp and positive frequency.`);
    }
    if (point.timeMs <= previousTimeMs) {
      throw new RangeError('Pitch trace timestamps must be strictly increasing.');
    }
    previousTimeMs = point.timeMs;
    rows.push(`${(point.timeMs + timeOffsetMs).toFixed(2)},${point.frequencyHz.toFixed(3)}`);
  }

  return rows.join('\n');
}
