/**
 * Circular oscillograms: three ways to show the sound wave itself on a dial.
 *
 * This is not the radial pitch history. That one plots a measured frequency over time and
 * answers "is the note steady". These plot the audio samples and answer "what does the
 * wave look like, and is the signal clean". A steady note can have a wild waveform, and a
 * clean waveform can wander in pitch; the two views answer different questions.
 *
 * Everything here is pure: samples in, geometry out. No DOM, no canvas, no microphone.
 * That keeps the maths testable against synthetic signals, which is the only way to know
 * what each view does before trusting it with a real flute.
 */

export interface Sample {
  /** Seconds since the start of the buffer. */
  t: number;
  /** Normalised to -1..1. */
  value: number;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Baseline radius for the wave, and the share of the radius the signal may swing.
 *
 * Silence must draw a plain circle, not a dot at the centre: a dot carries no shape, and
 * the player would read "no signal" as "a perfect note". A baseline of 0.75 with a swing
 * of 0.25 keeps the sign visible (inward is negative) and the amplitude visible (how far
 * the trace departs from the circle).
 */
export const WAVE_BASELINE = 0.75;
export const WAVE_SWING = 0.25;

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
}

function pointAt(angle: number, radius: number, value: number): Point {
  const r = radius * (WAVE_BASELINE + WAVE_SWING * clampUnit(value));
  return { x: r * Math.cos(angle), y: r * Math.sin(angle) };
}

/** Polar waveform: the time window is wrapped around the circle, the sample is the radius. */
export function polarWaveform(samples: readonly Sample[], radius = 1): Point[] {
  if (samples.length === 0) return [];
  const span = samples[samples.length - 1]!.t - samples[0]!.t;
  if (!(span > 0)) {
    throw new RangeError('Часове вікно мусить мати додатну тривалість.');
  }
  return samples.map((sample) => {
    const angle = ((sample.t - samples[0]!.t) / span) * Math.PI * 2 - Math.PI / 2;
    return pointAt(angle, radius, sample.value);
  });
}

/**
 * Phase-locked waveform: exactly one period of the fundamental is spread over the circle.
 *
 * The point of locking is that a steady note stops moving. If the display is not locked to
 * the fundamental, the same steady note scrolls at the beat between its own frequency and
 * whatever the display happens to use, and the eye cannot tell scrolling from instability.
 *
 * `phaseOffset` is in turns (0..1) and lets the caller rotate the picture without changing
 * its shape.
 */
export function phaseLockedWaveform(
  samples: readonly Sample[],
  fundamentalHz: number,
  phaseOffset = 0,
  radius = 1,
): Point[] {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Основна частота мусить бути додатним числом.');
  }
  const period = 1 / fundamentalHz;
  return samples.map((sample) => {
    const turns = (sample.t / period + phaseOffset) % 1;
    const angle = turns * Math.PI * 2 - Math.PI / 2;
    return pointAt(angle, radius, sample.value);
  });
}

/**
 * Phase portrait: each sample against the sample one delay earlier.
 *
 * A pure sine becomes a circle when the delay is a quarter period; a wave with strong
 * harmonics becomes a loop with a shape of its own. The delay is usually a quarter period,
 * which turns a sine into a circle and makes every deviation from a circle visible.
 */
export function phasePortrait(
  samples: readonly Sample[],
  delaySamples: number,
  radius = 1,
): Point[] {
  if (!Number.isInteger(delaySamples) || delaySamples < 1) {
    throw new RangeError('Затримка мусить бути цілим числом відліків, не менше одного.');
  }
  const points: Point[] = [];
  for (let index = delaySamples; index < samples.length; index += 1) {
    points.push({
      x: radius * clampUnit(samples[index]!.value),
      y: radius * clampUnit(samples[index - delaySamples]!.value),
    });
  }
  return points;
}

/** Delay that turns a sine of this frequency into a circle, given the sample rate. */
export function quarterPeriodDelay(fundamentalHz: number, sampleRateHz: number): number {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Основна частота мусить бути додатним числом.');
  }
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new RangeError('Частота дискретизації мусить бути додатним числом.');
  }
  return Math.max(1, Math.round(sampleRateHz / (4 * fundamentalHz)));
}

/** Remove the mean, which otherwise pushes every circular shape off-centre. */
export function removeDc(samples: readonly Sample[]): Sample[] {
  if (samples.length === 0) return [];
  const mean = samples.reduce((sum, sample) => sum + sample.value, 0) / samples.length;
  return samples.map((sample) => ({ t: sample.t, value: sample.value - mean }));
}

/** Peak normalisation, so a quiet player and a loud one get the same size of picture. */
export function normalisePeak(samples: readonly Sample[]): Sample[] {
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample.value)), 0);
  if (peak === 0) return [...samples];
  return samples.map((sample) => ({ t: sample.t, value: sample.value / peak }));
}

/**
 * How much a circular trace moves between two moments, in units of radius.
 *
 * This is the number that decides whether a view is readable: a steady note should give a
 * small value, and a view that gives a large one for a steady note is showing the display's
 * own drift rather than the player's.
 */
export function traceMotion(before: readonly Point[], after: readonly Point[]): number {
  const count = Math.min(before.length, after.length);
  if (count === 0) return 0;
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    total += Math.hypot(after[index]!.x - before[index]!.x, after[index]!.y - before[index]!.y);
  }
  return total / count;
}

/** Peak-to-peak radius spread: how far the trace departs from a plain circle. */
export function radiusSpread(points: readonly Point[]): number {
  if (points.length === 0) return 0;
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const r = Math.hypot(point.x, point.y);
    if (r < min) min = r;
    if (r > max) max = r;
  }
  return max - min;
}

/**
 * How far apart two closed traces are, as the average distance from each point of one to
 * the nearest point of the other, counted both ways.
 *
 * `traceMotion` compares point by point, which only means something for an open trace: a
 * closed curve can be traced from a different starting point and still be the same curve,
 * and an index-wise comparison then reports a large change for a picture that has not
 * changed at all. Every view here draws a closed curve, so this is the honest measure.
 *
 * `stride` subsamples, which keeps the cost off the frame budget: nearest-neighbour is
 * quadratic, and a hundred points are enough to say whether the shape moved.
 */
export function traceDistance(
  before: readonly Point[],
  after: readonly Point[],
  stride = 1,
): number {
  const sample = (points: readonly Point[]): Point[] => {
    const step = Math.max(1, Math.floor(stride));
    const out: Point[] = [];
    for (let index = 0; index < points.length; index += step) out.push(points[index]!);
    return out;
  };
  const a = sample(before);
  const b = sample(after);
  if (a.length === 0 || b.length === 0) return 0;

  const meanNearest = (from: readonly Point[], to: readonly Point[]): number => {
    let total = 0;
    for (const point of from) {
      let best = Infinity;
      for (const other of to) {
        const d = Math.hypot(point.x - other.x, point.y - other.y);
        if (d < best) best = d;
      }
      total += best;
    }
    return total / from.length;
  };

  return (meanNearest(a, b) + meanNearest(b, a)) / 2;
}

export type OscillogramMode = 'polar' | 'locked' | 'portrait';

export interface OscillogramRequest {
  mode: OscillogramMode;
  samples: readonly Sample[];
  /**
   * What the app's detector reported, or null when it reported nothing.
   *
   * Null is not an error and not a zero: it means there is no pitch to lock to, and the
   * honest picture is no picture. A silent frame drawn as a steady one is the worst
   * failure this view can have — the player reads "nothing is moving" as "I am in tune".
   */
  fundamentalHz: number | null;
  sampleRateHz?: number;
}

/**
 * The one entry point a renderer should use. It returns null when the detector has no
 * reading, so the caller cannot accidentally draw a still picture for silence.
 */
export function oscillogram(request: OscillogramRequest): Point[] | null {
  const { mode, samples, fundamentalHz } = request;
  if (fundamentalHz === null || samples.length === 0) return null;
  if (mode === 'polar') return polarWaveform(samples);
  if (mode === 'locked') return phaseLockedWaveform(samples, fundamentalHz);
  const rate = request.sampleRateHz ?? 48_000;
  return phasePortrait(samples, quarterPeriodDelay(fundamentalHz, rate));
}
