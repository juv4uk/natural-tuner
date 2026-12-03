import { frequencyToDialAngle } from '../../src/core/dial';

export type PitchTraceQuality = 'in-tune' | 'near' | 'off';

export interface PitchTraceSample {
  timeMs: number;
  frequencyHz: number;
  targetFrequencyHz: number;
}

export interface PitchTracePoint extends PitchTraceSample {
  ageMs: number;
  ageRatio: number;
  angleDeg: number;
  radius: number;
  x: number;
  y: number;
  centsDeviation: number;
  octaveIndex: number;
  quality: PitchTraceQuality;
}

export interface PitchTraceProjectionOptions {
  durationMs?: number;
  innerRadius?: number;
  outerRadius?: number;
  centerX?: number;
  centerY?: number;
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  inTuneCents?: number;
  nearCents?: number;
}

const DEFAULTS: Required<PitchTraceProjectionOptions> = {
  durationMs: 5_000,
  innerRadius: 0,
  outerRadius: 140,
  centerX: 180,
  centerY: 180,
  minFrequencyHz: 20,
  maxFrequencyHz: 4_000,
  inTuneCents: 12,
  nearCents: 35,
};

export function getPitchTraceQuality(
  centsDeviation: number,
  inTuneCents = DEFAULTS.inTuneCents,
  nearCents = DEFAULTS.nearCents,
): PitchTraceQuality {
  const distance = Math.abs(centsDeviation);
  if (distance <= inTuneCents) return 'in-tune';
  if (distance <= nearCents) return 'near';
  return 'off';
}

export function appendBoundedPitchSample(
  samples: PitchTraceSample[],
  sample: PitchTraceSample,
  durationMs: number,
  maxSamples: number,
): void {
  if (!Number.isFinite(durationMs) || durationMs <= 0 ||
      !Number.isSafeInteger(maxSamples) || maxSamples < 1) {
    throw new RangeError('Pitch history limits must be positive.');
  }
  if (!Number.isFinite(sample.timeMs) ||
      !Number.isFinite(sample.frequencyHz) || sample.frequencyHz <= 0 ||
      !Number.isFinite(sample.targetFrequencyHz) || sample.targetFrequencyHz <= 0) {
    throw new RangeError('Pitch samples must contain finite positive frequencies and timestamps.');
  }
  const previous = samples.at(-1);
  if (previous && sample.timeMs <= previous.timeMs) {
    throw new RangeError('Pitch sample timestamps must be strictly increasing.');
  }

  samples.push({ ...sample });
  const cutoffMs = sample.timeMs - durationMs;
  let firstVisible = 0;
  while (firstVisible < samples.length && samples[firstVisible]!.timeMs < cutoffMs) {
    firstVisible += 1;
  }
  if (firstVisible > 0) samples.splice(0, firstVisible);
  if (samples.length > maxSamples) samples.splice(0, samples.length - maxSamples);
}

export function projectPitchTrace(
  samples: readonly PitchTraceSample[],
  nowMs: number,
  dialOriginHz: number,
  suppliedOptions: PitchTraceProjectionOptions = {},
): PitchTracePoint[] {
  const options = { ...DEFAULTS, ...suppliedOptions };
  if (!Number.isFinite(nowMs)) {
    throw new TypeError('Pitch trace render time must be finite.');
  }
  if (!Number.isFinite(dialOriginHz) || dialOriginHz <= 0) {
    throw new RangeError('Dial origin must be a positive finite frequency.');
  }
  if (!Number.isFinite(options.durationMs) || options.durationMs <= 0 ||
      !Number.isFinite(options.innerRadius) || options.innerRadius < 0 ||
      !Number.isFinite(options.outerRadius) || options.outerRadius <= options.innerRadius ||
      !Number.isFinite(options.centerX) || !Number.isFinite(options.centerY) ||
      !Number.isFinite(options.minFrequencyHz) || options.minFrequencyHz <= 0 ||
      !Number.isFinite(options.maxFrequencyHz) || options.maxFrequencyHz <= options.minFrequencyHz ||
      !Number.isFinite(options.inTuneCents) || options.inTuneCents < 0 ||
      !Number.isFinite(options.nearCents) || options.nearCents <= options.inTuneCents) {
    throw new RangeError('Pitch trace projection options are invalid.');
  }

  const points: PitchTracePoint[] = [];
  let previousTimeMs = Number.NEGATIVE_INFINITY;
  for (const sample of samples) {
    if (!Number.isFinite(sample.timeMs) || sample.timeMs <= previousTimeMs) {
      throw new RangeError('Pitch sample timestamps must be strictly increasing.');
    }
    previousTimeMs = sample.timeMs;

    const ageMs = nowMs - sample.timeMs;
    if (ageMs < 0 || ageMs > options.durationMs) continue;
    if (!Number.isFinite(sample.frequencyHz) ||
        sample.frequencyHz < options.minFrequencyHz ||
        sample.frequencyHz > options.maxFrequencyHz ||
        !Number.isFinite(sample.targetFrequencyHz) ||
        sample.targetFrequencyHz <= 0) {
      continue;
    }

    const ageRatio = Math.max(0, Math.min(1, ageMs / options.durationMs));
    const radius = options.outerRadius -
      ageRatio * (options.outerRadius - options.innerRadius);
    const angleDeg = frequencyToDialAngle(sample.frequencyHz, dialOriginHz);
    const radians = ((angleDeg - 90) * Math.PI) / 180;
    const centsDeviation = 1_200 * Math.log2(sample.frequencyHz / sample.targetFrequencyHz);

    points.push({
      ...sample,
      ageMs,
      ageRatio,
      angleDeg,
      radius,
      x: options.centerX + Math.cos(radians) * radius,
      y: options.centerY + Math.sin(radians) * radius,
      centsDeviation,
      octaveIndex: Math.floor(Math.log2(sample.frequencyHz / dialOriginHz)),
      quality: getPitchTraceQuality(centsDeviation, options.inTuneCents, options.nearCents),
    });
  }
  return points;
}

export function splitPitchTraceSegments(
  points: readonly PitchTracePoint[],
  maxGapMs = 180,
): { segments: PitchTracePoint[][]; breakCount: number } {
  if (!Number.isFinite(maxGapMs) || maxGapMs <= 0) {
    throw new RangeError('Pitch trace gap threshold must be positive.');
  }

  const segments: PitchTracePoint[][] = [];
  let current: PitchTracePoint[] = [];
  let breakCount = 0;

  for (const point of points) {
    const previous = current.at(-1);
    if (previous &&
        (point.timeMs - previous.timeMs > maxGapMs ||
         point.octaveIndex !== previous.octaveIndex)) {
      segments.push(current);
      current = [];
      breakCount += 1;
    }
    current.push(point);
  }
  if (current.length > 0) segments.push(current);

  return { segments, breakCount };
}
