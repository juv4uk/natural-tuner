/**
 * Isolated waveform-lab helpers.
 *
 * This module renders raw time-domain samples only. It does not estimate or
 * alter the tuner’s pitch; the optional zero-crossing trigger is a display
 * synchronizer and must not feed the application pitch tracker.
 */

export type CircularWaveformScenario =
  | 'steady'
  | 'plus5'
  | 'drift'
  | 'vibratoSlow'
  | 'vibratoFast'
  | 'glide'
  | 'octave'
  | 'pluck'
  | 'pause'
  | 'harmonics'
  | 'noise';

export interface SyntheticFrameInfo {
  sampleRateHz: number;
  startTimeSeconds: number;
  endTimeSeconds: number;
  sampleCount: number;
}

export interface WaveformPoint {
  x: number;
  y: number;
  amplitude: number;
}

export interface RisingZeroCrossingCycle {
  /** Fractional sample index of the first rising zero crossing. */
  startSample: number;
  /** Fractional sample index of the next matching rising zero crossing. */
  endSample: number;
  periodSamples: number;
  frequencyHz: number;
}

export interface ZeroCrossingOptions {
  minRms?: number;
  minCrossingSlope?: number;
  minPeriodSamples?: number;
  maxPeriodSamples?: number;
  expectedPeriodTolerance?: number;
}

const BASE_FREQUENCY_HZ = 440;
const CENTS_TO_HZ_LINEAR = Math.LN2 / 1200;

function assertPositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function positiveModulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function vibratoDepthHz(depthCents: number): number {
  // Small-signal conversion: the resulting cents excursion is approximately
  // symmetric around the fundamental, which is adequate for a visual test.
  return BASE_FREQUENCY_HZ * CENTS_TO_HZ_LINEAR * depthCents;
}

/** Instantaneous test-signal frequency. Vibrato depth is a small-signal cents approximation. */
export function instantaneousFrequencyHz(
  timeSeconds: number,
  scenario: CircularWaveformScenario,
): number {
  if (!Number.isFinite(timeSeconds)) {
    throw new RangeError('Time must be finite.');
  }

  switch (scenario) {
    case 'plus5':
      return BASE_FREQUENCY_HZ * 2 ** (5 / 1200);
    case 'drift':
      return 430 + 3.125 * clamp(timeSeconds, 0, 8);
    case 'vibratoSlow':
      return BASE_FREQUENCY_HZ +
        vibratoDepthHz(28) * Math.sin(2 * Math.PI * 4.5 * timeSeconds);
    case 'vibratoFast':
      return BASE_FREQUENCY_HZ +
        vibratoDepthHz(65) * Math.sin(2 * Math.PI * 7.5 * timeSeconds);
    case 'glide':
      return 330 + (220 / 3) * clamp(timeSeconds, 0, 3);
    case 'octave':
      return timeSeconds < 2 ? 440 : 880;
    case 'noise':
      return BASE_FREQUENCY_HZ +
        vibratoDepthHz(18) * Math.sin(2 * Math.PI * 2.7 * timeSeconds) +
        vibratoDepthHz(10) * Math.sin(2 * Math.PI * 9 * timeSeconds);
    case 'steady':
    case 'pluck':
    case 'pause':
    case 'harmonics':
      return BASE_FREQUENCY_HZ;
  }
}

/**
 * Integral of instantaneous frequency from t=0 to t, measured in cycles.
 * Analytic forms keep phase coherent across adjacent render frames.
 */
export function phaseCyclesAt(
  timeSeconds: number,
  scenario: CircularWaveformScenario,
): number {
  if (!Number.isFinite(timeSeconds)) {
    throw new RangeError('Time must be finite.');
  }

  switch (scenario) {
    case 'plus5':
      return instantaneousFrequencyHz(timeSeconds, scenario) * timeSeconds;
    case 'drift': {
      if (timeSeconds <= 0) return 430 * timeSeconds;
      if (timeSeconds <= 8) {
        return 430 * timeSeconds + 0.5 * 3.125 * timeSeconds ** 2;
      }
      const cyclesAtEightSeconds = 430 * 8 + 0.5 * 3.125 * 8 ** 2;
      return cyclesAtEightSeconds + 455 * (timeSeconds - 8);
    }
    case 'vibratoSlow':
    case 'vibratoFast': {
      const depthCents = scenario === 'vibratoSlow' ? 28 : 65;
      const rateHz = scenario === 'vibratoSlow' ? 4.5 : 7.5;
      const omega = 2 * Math.PI * rateHz;
      const deviationHz = vibratoDepthHz(depthCents);
      return BASE_FREQUENCY_HZ * timeSeconds +
        deviationHz * (1 - Math.cos(omega * timeSeconds)) / omega;
    }
    case 'glide': {
      if (timeSeconds <= 0) return 330 * timeSeconds;
      if (timeSeconds <= 3) {
        return 330 * timeSeconds + 0.5 * (220 / 3) * timeSeconds ** 2;
      }
      const cyclesAtThreeSeconds = 330 * 3 + 0.5 * (220 / 3) * 3 ** 2;
      return cyclesAtThreeSeconds + 550 * (timeSeconds - 3);
    }
    case 'octave':
      return timeSeconds < 2
        ? 440 * timeSeconds
        : 440 * 2 + 880 * (timeSeconds - 2);
    case 'noise': {
      const omegaSlow = 2 * Math.PI * 2.7;
      const omegaFast = 2 * Math.PI * 9;
      return BASE_FREQUENCY_HZ * timeSeconds +
        vibratoDepthHz(18) * (1 - Math.cos(omegaSlow * timeSeconds)) / omegaSlow +
        vibratoDepthHz(10) * (1 - Math.cos(omegaFast * timeSeconds)) / omegaFast;
    }
    case 'steady':
    case 'pluck':
    case 'pause':
    case 'harmonics':
      return BASE_FREQUENCY_HZ * timeSeconds;
  }
}

function deterministicNoise(sampleIndex: number): number {
  // A deterministic integer hash makes overlapping synthetic windows identical.
  let value = sampleIndex | 0;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  value ^= value >>> 16;
  return ((value >>> 0) / 0xffffffff) * 2 - 1;
}

/** Generate one synthetic PCM sample at an absolute time. */
export function syntheticSampleAt(
  timeSeconds: number,
  sampleRateHz: number,
  scenario: CircularWaveformScenario,
): number {
  if (!Number.isFinite(timeSeconds)) throw new RangeError('Time must be finite.');
  assertPositiveFinite(sampleRateHz, 'Sample rate');

  const phase = 2 * Math.PI * phaseCyclesAt(timeSeconds, scenario);

  if (scenario === 'pause' && positiveModulo(timeSeconds, 5) >= 2.6) {
    return 0;
  }

  if (scenario === 'pluck') {
    const elapsed = positiveModulo(timeSeconds, 3);
    const envelope = Math.exp(-elapsed * 2.7);
    return envelope * (
      Math.sin(phase) + 0.22 * Math.sin(2 * phase + 0.18)
    );
  }

  if (scenario === 'harmonics') {
    return 0.72 * Math.sin(phase) +
      0.34 * Math.sin(2 * phase + 0.2) +
      0.2 * Math.sin(3 * phase + 0.5) +
      0.1 * Math.sin(4 * phase);
  }

  const fundamental = Math.sin(phase);
  if (scenario === 'noise') {
    const sampleIndex = Math.round(timeSeconds * sampleRateHz);
    return 0.78 * fundamental + 0.22 * deterministicNoise(sampleIndex);
  }
  return fundamental;
}

/** Fill a caller-owned buffer; reusing it avoids a per-frame allocation in the visualizer. */
export function fillSyntheticFrame(
  target: Float32Array,
  sampleRateHz: number,
  endTimeSeconds: number,
  scenario: CircularWaveformScenario,
): SyntheticFrameInfo {
  assertPositiveFinite(sampleRateHz, 'Sample rate');
  if (!Number.isFinite(endTimeSeconds)) throw new RangeError('End time must be finite.');
  if (target.length < 2) throw new RangeError('At least two samples are required.');

  const sampleCount = target.length;
  const startTimeSeconds = endTimeSeconds - (sampleCount - 1) / sampleRateHz;
  for (let index = 0; index < sampleCount; index += 1) {
    const timeSeconds = startTimeSeconds + index / sampleRateHz;
    target[index] = syntheticSampleAt(timeSeconds, sampleRateHz, scenario);
  }

  return { sampleRateHz, startTimeSeconds, endTimeSeconds, sampleCount };
}

export function rootMeanSquare(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index]!;
    sumSquares += value * value;
  }
  return Math.sqrt(sumSquares / samples.length);
}

/** Convert a time-domain window to a polar waveform. Angle is sample time; radius is signed amplitude. */
export function polarWaveformPoints(
  samples: Float32Array,
  centerX: number,
  centerY: number,
  baseRadius: number,
  amplitudeScale: number,
  target: WaveformPoint[] = [],
): WaveformPoint[] {
  if (samples.length < 2) return [];
  if (![centerX, centerY, baseRadius, amplitudeScale].every(Number.isFinite) || baseRadius <= 0) {
    throw new RangeError('Polar waveform geometry must be finite and the base radius positive.');
  }

  target.length = samples.length;
  for (let index = 0; index < samples.length; index += 1) {
    const theta = (2 * Math.PI * index) / samples.length - Math.PI / 2;
    const amplitude = samples[index]!;
    const radius = baseRadius + amplitude * amplitudeScale;
    const point = target[index] ?? { x: 0, y: 0, amplitude: 0 };
    point.x = centerX + Math.cos(theta) * radius;
    point.y = centerY + Math.sin(theta) * radius;
    point.amplitude = amplitude;
    target[index] = point;
  }
  return target;
}

/**
 * Find a rising-zero-crossing period close to an expected fundamental.
 * This synchronizes the display only; it is deliberately not a pitch detector.
 */
export function findRisingZeroCrossingCycle(
  samples: Float32Array,
  sampleRateHz: number,
  expectedFrequencyHz: number,
  options: ZeroCrossingOptions = {},
): RisingZeroCrossingCycle | null {
  assertPositiveFinite(sampleRateHz, 'Sample rate');
  assertPositiveFinite(expectedFrequencyHz, 'Expected frequency');

  const minRms = options.minRms ?? 1e-5;
  const minCrossingSlope = options.minCrossingSlope ?? 1e-6;
  const minPeriodSamples = options.minPeriodSamples ?? 8;
  const maxPeriodSamples = options.maxPeriodSamples ?? samples.length / 2;
  const tolerance = options.expectedPeriodTolerance ?? 0.08;

  if (rootMeanSquare(samples) < minRms) return null;

  const crossings: number[] = [];
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1]!;
    const current = samples[index]!;
    const slope = current - previous;
    if (previous <= 0 && current > 0 && slope >= minCrossingSlope) {
      const fraction = previous === current ? 0 : -previous / (current - previous);
      crossings.push(index - 1 + fraction);
    }
  }

  if (crossings.length < 2) return null;

  const expectedPeriod = sampleRateHz / expectedFrequencyHz;
  let best: RisingZeroCrossingCycle | null = null;
  let bestError = Number.POSITIVE_INFINITY;

  for (let start = 0; start < crossings.length - 1; start += 1) {
    for (let end = start + 1; end < crossings.length; end += 1) {
      const periodSamples = crossings[end]! - crossings[start]!;
      if (periodSamples < minPeriodSamples || periodSamples > maxPeriodSamples) continue;
      const relativeError = Math.abs(periodSamples - expectedPeriod) / expectedPeriod;
      if (relativeError < bestError) {
        bestError = relativeError;
        best = {
          startSample: crossings[start]!,
          endSample: crossings[end]!,
          periodSamples,
          frequencyHz: sampleRateHz / periodSamples,
        };
      }
    }
  }

  if (best === null || bestError > tolerance) return null;
  return best;
}

function interpolateSample(samples: Float32Array, position: number): number {
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.min(samples.length - 1, lowerIndex + 1);
  const fraction = position - lowerIndex;
  return samples[lowerIndex]! * (1 - fraction) + samples[upperIndex]! * fraction;
}

/** Render one detected period around the circle, resampling it uniformly in phase. */
export function phaseLockedWaveformPoints(
  samples: Float32Array,
  cycle: RisingZeroCrossingCycle,
  centerX: number,
  centerY: number,
  baseRadius: number,
  amplitudeScale: number,
  pointCount = 256,
  target: WaveformPoint[] = [],
): WaveformPoint[] {
  if (!Number.isSafeInteger(pointCount) || pointCount < 8) {
    throw new RangeError('At least eight phase-locked points are required.');
  }
  if (cycle.startSample < 0 || cycle.endSample > samples.length ||
      cycle.endSample <= cycle.startSample || cycle.periodSamples <= 0) {
    throw new RangeError('Cycle bounds are outside the sample buffer.');
  }

  target.length = pointCount;
  for (let index = 0; index < pointCount; index += 1) {
    const phase = index / pointCount;
    const position = cycle.startSample + phase * cycle.periodSamples;
    const amplitude = interpolateSample(samples, position);
    const theta = 2 * Math.PI * phase - Math.PI / 2;
    const radius = baseRadius + amplitude * amplitudeScale;
    const point = target[index] ?? { x: 0, y: 0, amplitude: 0 };
    point.x = centerX + Math.cos(theta) * radius;
    point.y = centerY + Math.sin(theta) * radius;
    point.amplitude = amplitude;
    target[index] = point;
  }
  return target;
}

/** Time-delay phase portrait: X=x[n], Y=x[n+lag]. */
export function phasePortraitPoints(
  samples: Float32Array,
  lagSamples: number,
  centerX: number,
  centerY: number,
  scale: number,
  target: WaveformPoint[] = [],
): WaveformPoint[] {
  if (!Number.isSafeInteger(lagSamples) || lagSamples < 1 || lagSamples >= samples.length) {
    throw new RangeError('Lag must be an integer inside the sample buffer.');
  }
  if (![centerX, centerY, scale].every(Number.isFinite) || scale <= 0) {
    throw new RangeError('Phase portrait geometry must be finite and scale positive.');
  }

  const pointCount = samples.length - lagSamples;
  target.length = pointCount;
  for (let index = 0; index < pointCount; index += 1) {
    const xValue = samples[index]!;
    const yValue = samples[index + lagSamples]!;
    const point = target[index] ?? { x: 0, y: 0, amplitude: 0 };
    point.x = centerX + xValue * scale;
    point.y = centerY - yValue * scale;
    point.amplitude = Math.hypot(xValue, yValue) / Math.SQRT2;
    target[index] = point;
  }
  return target;
}

/**
 * Наскільки форма повторюється від періоду до періоду, 0…1.
 *
 * ## Навіщо це число, якщо вже є розкид точок
 *
 * Розкид показує нестабільність **на око**: тремтіння потовщує смугу. Але коли
 * треба вирішити автоматично — малювати чи ні, і чи не збреше картинка — потрібне
 * число, а не враження.
 *
 * ## Умова, яку це число ловить
 *
 * Фазове захоплення показує форму стійко лише тоді, коли еталон збігається з
 * сигналом. Інакше кожен наступний період лягає зі зсувом, і усереднення
 * розмазує форму:
 *
 *     smear = |f − f_еталон| · T   [циклів]
 *
 * При 440 Гц, похибці 5 центів і вікні 0.5 с це 0.64 циклу — форма зникає
 * повністю. Виміряно: 0.40 при номінальному еталоні проти 0.99 при виміряному.
 */
export function foldConsistency(
  samples: Float32Array,
  fundamentalHz: number,
  sampleRate: number,
  bins = 128,
): number {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Основна частота мусить бути додатним числом.');
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError('Частота дискретизації мусить бути додатним числом.');
  }
  if (!Number.isSafeInteger(bins) || bins < 8) {
    throw new RangeError('Потрібно щонайменше вісім бінів.');
  }
  if (samples.length === 0) return 0;

  const period = sampleRate / fundamentalHz;
  const cycles = Math.floor(samples.length / period);
  if (cycles < 1) return 0;

  const sums = new Float64Array(bins);
  const counts = new Uint32Array(bins);
  const binOf = (offset: number): number => {
    const wrapped = (offset / period) % 1;
    return Math.min(bins - 1, Math.floor(wrapped * bins));
  };

  for (let index = 0; index < samples.length; index += 1) {
    const bin = binOf(index % period);
    sums[bin] += samples[index]!;
    counts[bin] += 1;
  }

  let peak = 0;
  for (let bin = 0; bin < bins; bin += 1) {
    if (counts[bin] > 0) sums[bin] /= counts[bin];
    peak = Math.max(peak, Math.abs(sums[bin]!));
  }
  if (peak < 1e-6) return 0;

  let deviation = 0;
  let compared = 0;
  for (let index = 0; index < samples.length; index += 1) {
    deviation += Math.abs(samples[index]! - sums[binOf(index % period)]!);
    compared += 1;
  }
  return Math.max(0, 1 - deviation / compared / (peak * 2));
}

/** Скільки циклів змастить фазове захоплення за це вікно. */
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
 * Повертає нескінченність, якщо еталон точний: тоді вікно обмежує не фаза, а
 * щось інше.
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

/**
 * Знімає постійну складову.
 *
 * Мікрофон і звукова карта додають до сигналу зсув: середнє не нуль. Для
 * осцилограми це не дрібниця — центр фігури з'їжджає, і «нуль» виявляється не
 * там, де музикант його шукає. Форма при цьому не змінюється, а читається вже
 * неправильно.
 */
export function removeDc(samples: Float32Array): Float32Array {
  if (samples.length === 0) return new Float32Array(0);
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) sum += samples[index]!;
  const mean = sum / samples.length;
  const out = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) out[index] = samples[index]! - mean;
  return out;
}

/**
 * Нормалізує пік до одиниці.
 *
 * Без цього форму не порівняти між тихою й гучною нотою: та сама хвиля на
 * половині гучності виглядає вдвічі меншою, і око читає це як зміну тембру.
 */
export function normalisePeak(samples: Float32Array): Float32Array {
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.abs(samples[index]!);
    if (value > peak) peak = value;
  }
  const out = new Float32Array(samples.length);
  if (peak === 0) {
    out.set(samples);
    return out;
  }
  for (let index = 0; index < samples.length; index += 1) out[index] = samples[index]! / peak;
  return out;
}

/**
 * Середній зсув точок між двома кадрами, у частках радіуса.
 *
 * Це числова відповідь на питання «чи обертається кільце». На сталій ноті з
 * точним еталоном фігура стоїть, і число близьке до нуля; коли еталон хибний або
 * нота повзе — росте. Око бачить обертання, але не може сказати, наскільки воно
 * велике.
 */
export function traceMotion(
  before: readonly WaveformPoint[],
  after: readonly WaveformPoint[],
): number {
  const count = Math.min(before.length, after.length);
  if (count === 0) return 0;
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    total += Math.hypot(after[index]!.x - before[index]!.x, after[index]!.y - before[index]!.y);
  }
  return total / count;
}

/**
 * Розкид радіусів готових точок: максимум мінус мінімум.
 *
 * Для phase portrait це різниця між колом і розеткою: у кола розкид малий, у
 * розетки великий. Для polar — наскільки глибока модуляція.
 */
export function radiusSpread(points: readonly WaveformPoint[]): number {
  if (points.length === 0) return 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    const radius = Math.hypot(point.x, point.y);
    if (radius < min) min = radius;
    if (radius > max) max = radius;
  }
  return max - min;
}
