import { frequencyToDialAngle } from './dial';

export type RadialPitchQuality = 'in-tune' | 'near' | 'off';

export interface RadialPitchSample {
  /** Monotonic timestamp from performance.now(), in milliseconds. */
  timeMs: number;
  frequencyHz: number;
  /** The target in force when this sample was captured. */
  targetFrequencyHz: number;
  /** Stored at capture time so later target changes do not recolour old history. */
  centsDeviation: number;
}

export interface RadialPitchTracePoint extends RadialPitchSample {
  angleDeg: number;
  radius: number;
  x: number;
  y: number;
  /** Octave relative to the dial origin; octave-equivalent angles remain distinguishable. */
  octaveIndex: number;
}

export interface RadialPitchTraceGeometry {
  points: RadialPitchTracePoint[];
  paths: Record<RadialPitchQuality, string>;
  latestPoint: RadialPitchTracePoint | null;
  /** Number of adjacent sample pairs intentionally not connected. */
  breakCount: number;
}

export interface RadialPitchHistoryOptions {
  durationMs?: number;
  minSampleIntervalMs?: number;
  maxSamples?: number;
  maxGapMs?: number;
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  innerRadius?: number;
  outerRadius?: number;
  centerX?: number;
  centerY?: number;
  inTuneCents?: number;
  nearCents?: number;
}

const DEFAULT_OPTIONS: Required<RadialPitchHistoryOptions> = {
  durationMs: 5_000,
  minSampleIntervalMs: 25,
  maxSamples: 256,
  maxGapMs: 180,
  minFrequencyHz: 20,
  maxFrequencyHz: 4_000,
  innerRadius: 76,
  outerRadius: 131,
  centerX: 180,
  centerY: 180,
  inTuneCents: 12,
  nearCents: 35,
};

function assertOptions(options: Required<RadialPitchHistoryOptions>): void {
  if (!Number.isFinite(options.durationMs) || options.durationMs <= 0) {
    throw new RangeError('Radial history duration must be greater than zero.');
  }
  if (!Number.isFinite(options.minSampleIntervalMs) || options.minSampleIntervalMs <= 0) {
    throw new RangeError('Radial history sample interval must be greater than zero.');
  }
  if (!Number.isSafeInteger(options.maxSamples) || options.maxSamples < 2) {
    throw new RangeError('Radial history must retain at least two samples.');
  }
  if (!Number.isFinite(options.maxGapMs) || options.maxGapMs <= 0) {
    throw new RangeError('Radial history gap threshold must be greater than zero.');
  }
  if (!Number.isFinite(options.minFrequencyHz) || options.minFrequencyHz <= 0 ||
      !Number.isFinite(options.maxFrequencyHz) || options.maxFrequencyHz <= options.minFrequencyHz) {
    throw new RangeError('Radial history frequency bounds must be positive and increasing.');
  }
  if (!Number.isFinite(options.innerRadius) || options.innerRadius <= 0 ||
      !Number.isFinite(options.outerRadius) || options.outerRadius <= options.innerRadius) {
    throw new RangeError('Radial history radii must be positive and increasing.');
  }
  if (!Number.isFinite(options.centerX) || !Number.isFinite(options.centerY)) {
    throw new RangeError('Radial history centre must be finite.');
  }
  if (!Number.isFinite(options.inTuneCents) || options.inTuneCents < 0 ||
      !Number.isFinite(options.nearCents) || options.nearCents <= options.inTuneCents) {
    throw new RangeError('Radial history cents thresholds must be non-negative and increasing.');
  }
}

function qualityFor(centsDeviation: number, inTuneCents: number, nearCents: number): RadialPitchQuality {
  const absolute = Math.abs(centsDeviation);
  if (absolute <= inTuneCents) return 'in-tune';
  if (absolute <= nearCents) return 'near';
  return 'off';
}

function coordinate(value: number): string {
  return value.toFixed(2);
}

/**
 * Keeps a short, in-memory live pitch history for the circular tuner dial.
 *
 * The angle uses the same octave-normalized mapping as the dial. The radius
 * encodes sample age: newest at the outside, oldest at the inside. Samples
 * retain the target and cents deviation from capture time, so an automatic
 * target change cannot rewrite the apparent accuracy of earlier notes.
 *
 * No missing samples are interpolated. A long gap or an octave transition
 * breaks the path rather than drawing a misleading connection.
 */
export class RadialPitchHistory {
  private readonly options: Required<RadialPitchHistoryOptions>;
  private samples: RadialPitchSample[] = [];
  private lastObservedAtMs: number | null = null;
  private lastAcceptedAtMs: number | null = null;

  constructor(options: RadialPitchHistoryOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    assertOptions(this.options);
  }

  get sampleCount(): number {
    return this.samples.length;
  }

  /** Add a valid estimate. Returns false when it is filtered or throttled. */
  add(timeMs: number, frequencyHz: number, targetFrequencyHz: number): boolean {
    if (!Number.isFinite(timeMs)) return false;
    if (this.lastObservedAtMs !== null && timeMs <= this.lastObservedAtMs) {
      throw new RangeError('Radial history timestamps must be strictly increasing.');
    }
    this.lastObservedAtMs = timeMs;

    if (!Number.isFinite(frequencyHz) || frequencyHz < this.options.minFrequencyHz ||
        frequencyHz > this.options.maxFrequencyHz ||
        !Number.isFinite(targetFrequencyHz) || targetFrequencyHz < this.options.minFrequencyHz ||
        targetFrequencyHz > this.options.maxFrequencyHz) {
      return false;
    }

    if (this.lastAcceptedAtMs !== null &&
        timeMs - this.lastAcceptedAtMs < this.options.minSampleIntervalMs) {
      return false;
    }

    this.samples.push({
      timeMs,
      frequencyHz,
      targetFrequencyHz,
      centsDeviation: 1200 * Math.log2(frequencyHz / targetFrequencyHz),
    });
    this.lastAcceptedAtMs = timeMs;

    const cutoffMs = timeMs - this.options.durationMs;
    while (this.samples.length > 0 && this.samples[0]!.timeMs < cutoffMs) {
      this.samples.shift();
    }
    while (this.samples.length > this.options.maxSamples) {
      this.samples.shift();
    }
    return true;
  }

  /** Return a defensive copy of the short-lived sample buffer. */
  getSamples(): RadialPitchSample[] {
    return this.samples.map((sample) => ({ ...sample }));
  }

  /** Map the current buffer into SVG-space points and three accuracy paths. */
  getGeometry(nowMs: number, dialOriginHz: number): RadialPitchTraceGeometry {
    if (!Number.isFinite(nowMs)) {
      throw new TypeError('Radial history render time must be finite.');
    }
    if (!Number.isFinite(dialOriginHz) || dialOriginHz <= 0) {
      throw new RangeError('Radial history dial origin must be a positive finite frequency.');
    }

    const visibleSamples = this.samples.filter((sample) => {
      const ageMs = nowMs - sample.timeMs;
      return ageMs >= 0 && ageMs <= this.options.durationMs;
    });

    const points = visibleSamples.map((sample): RadialPitchTracePoint => {
      const ageMs = nowMs - sample.timeMs;
      const ageRatio = Math.min(1, Math.max(0, ageMs / this.options.durationMs));
      const radius = this.options.outerRadius -
        ageRatio * (this.options.outerRadius - this.options.innerRadius);
      const angleDeg = frequencyToDialAngle(sample.frequencyHz, dialOriginHz);
      const radians = ((angleDeg - 90) * Math.PI) / 180;
      return {
        ...sample,
        angleDeg,
        radius,
        x: this.options.centerX + Math.cos(radians) * radius,
        y: this.options.centerY + Math.sin(radians) * radius,
        octaveIndex: Math.floor(Math.log2(sample.frequencyHz / dialOriginHz)),
      };
    });

    const pathParts: Record<RadialPitchQuality, string[]> = {
      'in-tune': [],
      near: [],
      off: [],
    };
    let breakCount = 0;

    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1]!;
      const current = points[index]!;
      const gapMs = current.timeMs - previous.timeMs;
      if (gapMs > this.options.maxGapMs || current.octaveIndex !== previous.octaveIndex) {
        breakCount += 1;
        continue;
      }

      const quality = qualityFor(
        Math.max(Math.abs(previous.centsDeviation), Math.abs(current.centsDeviation)),
        this.options.inTuneCents,
        this.options.nearCents,
      );
      pathParts[quality].push(
        `M${coordinate(previous.x)},${coordinate(previous.y)} L${coordinate(current.x)},${coordinate(current.y)}`,
      );
    }

    return {
      points,
      paths: {
        'in-tune': pathParts['in-tune'].join(' '),
        near: pathParts.near.join(' '),
        off: pathParts.off.join(' '),
      },
      latestPoint: points.length > 0 ? points[points.length - 1]! : null,
      breakCount,
    };
  }

  /** Clear history when the mic stops or the dial origin changes. */
  clear(): void {
    this.samples = [];
    this.lastObservedAtMs = null;
    this.lastAcceptedAtMs = null;
  }
}
