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

/**
 * Наскільки форма повторюється від періоду до періоду, 0…1.
 *
 * Розкид точок (який тут уже є) показує нестабільність **на око**: тремтіння
 * потовщує смугу. Ця функція дає те саме **числом**, і саме число потрібно,
 * коли треба вирішити автоматично: малювати чи ні, і чи не збреше картинка.
 *
 * Рахується як одиниця мінус середня абсолютна різниця між кожним періодом і
 * усередненою формою, нормована на подвійний пік.
 */
export function foldConsistency(
  samples: readonly Sample[],
  fundamentalHz: number,
  bins = 128,
): number {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Основна частота мусить бути додатним числом.');
  }
  if (samples.length === 0) return 0;

  const period = 1 / fundamentalHz;
  const start = samples[0]!.t;
  const end = samples[samples.length - 1]!.t;
  const cycles = Math.floor((end - start) / period);
  if (cycles < 1) return 0;

  const sums = new Float64Array(bins);
  const counts = new Uint32Array(bins);
  const binOf = (phase: number): number => {
    const wrapped = phase - Math.floor(phase);
    return Math.min(bins - 1, Math.floor(wrapped * bins));
  };

  for (const sample of samples) {
    const bin = binOf((sample.t - start) / period);
    sums[bin] += sample.value;
    counts[bin] += 1;
  }

  let peak = 0;
  for (let bin = 0; bin < bins; bin += 1) {
    if (counts[bin] > 0) sums[bin] /= counts[bin];
    peak = Math.max(peak, Math.abs(sums[bin]));
  }
  if (peak < 1e-6) return 0;

  let deviation = 0;
  let compared = 0;
  for (const sample of samples) {
    const expected = sums[binOf((sample.t - start) / period)]!;
    deviation += Math.abs(sample.value - expected);
    compared += 1;
  }
  return Math.max(0, 1 - deviation / compared / (peak * 2));
}

/**
 * Скільки циклів «змастить» фазове захоплення за вікно.
 *
 * **Це головна умова режиму, і її легко проґавити.** Якщо еталон не збігається
 * з сигналом, кожен наступний період лягає зі зсувом, і усереднення розмазує
 * форму:
 *
 *     smear = |f − f_еталон| · T   [циклів]
 *
 * При 440 Гц, похибці 5 центів і вікні 0.5 с це 0.64 циклу — форма зникає.
 * Тому еталон береться з трекера, а вікно коротшає, коли нота рухається.
 */
export function foldSmearCycles(
  measuredHz: number,
  referenceHz: number,
  windowSeconds: number,
): number {
  if (!Number.isFinite(measuredHz) || !Number.isFinite(referenceHz)) {
    throw new RangeError('Частоти мусять бути скінченними.');
  }
  if (!(windowSeconds > 0)) throw new RangeError('Вікно мусить бути додатним.');
  return Math.abs(measuredHz - referenceHz) * windowSeconds;
}

/**
 * Найдовше вікно, за якого розмазування лишається в межах бюджету.
 *
 * Повертає нуль, якщо частота зовсім не та: тоді фазове захоплення не має сенсу
 * взагалі, і краще показати порожньо, ніж вигадану форму.
 */
export function maxWindowSecondsForSmear(
  measuredHz: number,
  referenceHz: number,
  budgetCycles = 0.05,
): number {
  if (!(budgetCycles > 0)) throw new RangeError('Бюджет мусить бути додатним.');
  const difference = Math.abs(measuredHz - referenceHz);
  if (difference === 0) return Number.POSITIVE_INFINITY;
  return budgetCycles / difference;
}
