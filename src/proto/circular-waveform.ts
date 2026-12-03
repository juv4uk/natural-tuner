/**
 * Кругова осцилограма: три способи показати **саму хвилю**, а не її висоту.
 *
 * ## Межа, з якої все починається
 *
 * Режим A (радіальна історія висоти) показує **виміряну висоту в часі**. Це
 * режим B: він показує **форму сигналу**. Питання різні, і плутати їх не можна —
 * гармоніки змінюють форму хвилі, **не змінюючи висоти**. Саме на цьому
 * розрізненні тримається вся цінність осцилограми: вона показує те, чого
 * частотомір не бачить узагалі.
 *
 * Тому жодна з функцій тут не бере вихід YIN: усі працюють із семплами. Основна
 * частота, де вона потрібна (фазове захоплення), передається як вхід.
 *
 * ## Три моделі
 *
 * 1. **Polar waveform.** Кут — позиція семпла у вікні, радіус — амплітуда.
 *    Показує форму за один прохід, але нестійка: при зміні висоти картинка
 *    «обертається», бо фаза на початку вікна щоразу інша.
 * 2. **Phase-locked.** Один період основної розгорнутий на 360°, усереднений
 *    по всіх періодах вікна. Стійка й читабельна: саме вона показує тембр.
 * 3. **Phase portrait (Lissajous).** Семпл проти семпла зі зсувом на чверть
 *    періода. Чистий синус дає коло; гармоніки деформують його в розетку.
 *
 * Усі три повертають точки в полярних координатах (кут у радіанах, радіус у
 * частках одиниці), щоб їх можна було малювати однаково й порівнювати.
 */

export interface PolarPoint {
  /** Кут, радіани, 0…2π. */
  angle: number;
  /** Радіус, 0…1 у межах переданого діапазону. */
  radius: number;
}

export interface WaveformOptions {
  /** Скільки точок малювати. Більше — точніше, але дорожче. */
  points?: number;
  /** Внутрішній радіус, частка одиниці. */
  innerRadius?: number;
  /** Зовнішній радіус, частка одиниці. */
  outerRadius?: number;
}

const DEFAULT_WAVEFORM: Required<WaveformOptions> = {
  points: 256,
  innerRadius: 0.55,
  outerRadius: 0.95,
};

/** Найбільша абсолютна амплітуда у вікні; 0, якщо тиша. */
export function peakAmplitude(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.abs(samples[i]!);
    if (value > peak) peak = value;
  }
  return peak;
}

/** Середньоквадратичне значення — міра «чи є взагалі звук». */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i]! * samples[i]!;
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Режим 1: polar waveform.
 *
 * Кут = позиція семпла у вікні. Це **не** кут висоти: якщо порівнювати з
 * циферблатом, тут кут означає час, і це треба казати вголос, інакше два режими
 * читатимуться як один.
 */
export function polarWaveform(
  samples: Float32Array,
  options: WaveformOptions = {},
): PolarPoint[] {
  const { points, innerRadius, outerRadius } = { ...DEFAULT_WAVEFORM, ...options };
  if (samples.length === 0) return [];

  const peak = peakAmplitude(samples);
  // Тиша не має малюватися як пряме коло: це виглядало б як «ідеальний тон».
  if (peak < 1e-5) return [];

  const half = (outerRadius - innerRadius) / 2;
  const mid = innerRadius + half;
  const stride = samples.length / points;

  const result: PolarPoint[] = [];
  for (let index = 0; index < points; index += 1) {
    const sampleIndex = Math.min(samples.length - 1, Math.floor(index * stride));
    const value = samples[sampleIndex]! / peak;
    result.push({
      angle: (index / points) * 2 * Math.PI,
      radius: mid + half * value,
    });
  }
  return result;
}

/**
 * Скільки семплів припадає на один період основної.
 *
 * Рахується з переданої частоти, а не з піків сигналу: піки на гармонічному
 * сигналі дають хибні переходи, і саме через це фазове захоплення «сіпається»
 * на сопілці.
 */
export function periodSamples(fundamentalHz: number, sampleRate: number): number {
  if (!(fundamentalHz > 0) || !(sampleRate > 0)) {
    throw new RangeError('Частота й частота дискретизації мусять бути додатними.');
  }
  return sampleRate / fundamentalHz;
}

export interface PhaseLockedResult {
  points: PolarPoint[];
  /** Скільки періодів усереднено. Мало періодів — картинка нестійка. */
  cycles: number;
  /** Наскільки повторюється форма від періоду до періоду, 0…1. */
  consistency: number;
}

/**
 * Режим 2: фазове захоплення.
 *
 * Один період розгортається на 360° і усереднюється по всіх періодах вікна.
 * Усереднення — не косметика: воно гасить шум і лишає форму, яка справді
 * повторюється.
 *
 * `consistency` — це те, що відрізняє «стійка нота» від «глісандо»: якщо форма
 * від періоду до періоду міняється, середнє розмазується, і показник падає.
 */
export function phaseLockedWaveform(
  samples: Float32Array,
  fundamentalHz: number,
  sampleRate: number,
  options: WaveformOptions = {},
): PhaseLockedResult {
  const { points, innerRadius, outerRadius } = { ...DEFAULT_WAVEFORM, ...options };
  const period = periodSamples(fundamentalHz, sampleRate);
  const cycles = Math.floor(samples.length / period);
  if (cycles < 1) return { points: [], cycles: 0, consistency: 0 };

  const bins = new Float64Array(points);
  const counts = new Uint32Array(points);
  const binOf = (phase: number): number => {
    const wrapped = phase - Math.floor(phase);
    return Math.min(points - 1, Math.floor(wrapped * points));
  };

  for (let cycle = 0; cycle < cycles; cycle += 1) {
    const start = cycle * period;
    for (let offset = 0; offset < period; offset += 1) {
      const index = Math.floor(start + offset);
      if (index >= samples.length) break;
      const bin = binOf(offset / period);
      bins[bin] += samples[index]!;
      counts[bin] += 1;
    }
  }

  let peak = 0;
  for (let bin = 0; bin < points; bin += 1) {
    if (counts[bin] > 0) bins[bin] /= counts[bin];
    peak = Math.max(peak, Math.abs(bins[bin]));
  }
  if (peak < 1e-5) return { points: [], cycles, consistency: 0 };

  // Узгодженість: наскільки середня форма пояснює окремі періоди. Рахуємо
  // середню абсолютну різницю між кожним періодом і середнім, нормовану на пік.
  let deviation = 0;
  let compared = 0;
  const compareCycles = Math.min(cycles, 16);
  for (let cycle = 0; cycle < compareCycles; cycle += 1) {
    const start = cycle * period;
    for (let offset = 0; offset < period; offset += 1) {
      const index = Math.floor(start + offset);
      if (index >= samples.length) break;
      const expected = bins[binOf(offset / period)]!;
      deviation += Math.abs(samples[index]! - expected);
      compared += 1;
    }
  }
  const consistency = compared === 0 ? 0 : Math.max(0, 1 - deviation / compared / (peak * 2));

  const half = (outerRadius - innerRadius) / 2;
  const mid = innerRadius + half;
  const result: PolarPoint[] = [];
  for (let bin = 0; bin < points; bin += 1) {
    result.push({
      angle: (bin / points) * 2 * Math.PI,
      radius: mid + half * (bins[bin]! / peak),
    });
  }
  return { points: result, cycles, consistency };
}

export interface PortraitPoint {
  x: number;
  y: number;
}

/**
 * Режим 3: фазовий портрет.
 *
 * Точка — це (семпл, семпл із затримкою). Для чистого синуса з затримкою в
 * чверть періода виходить **коло**; будь-яка гармоніка деформує його в
 * замкнену розетку. Тому цей режим показує тембр найнаочніше — але й найлегше
 * прочитати неправильно: розетка не означає «фальшива нота».
 */
export function phasePortrait(
  samples: Float32Array,
  delaySamples: number,
  options: { points?: number } = {},
): PortraitPoint[] {
  if (!Number.isInteger(delaySamples) || delaySamples < 1) {
    throw new RangeError('Затримка мусить бути цілим числом семплів, більшим за нуль.');
  }
  const points = options.points ?? 512;
  const peak = peakAmplitude(samples);
  if (peak < 1e-5 || samples.length <= delaySamples) return [];

  const usable = samples.length - delaySamples;
  const stride = Math.max(1, Math.floor(usable / points));
  const result: PortraitPoint[] = [];
  for (let index = 0; index < usable; index += stride) {
    result.push({
      x: samples[index]! / peak,
      y: samples[index + delaySamples]! / peak,
    });
  }
  return result;
}

/**
 * Чи показувати взагалі.
 *
 * Три причини мовчати: тиша, закоротке вікно, і занадто мало періодів для
 * фазового захоплення. Краще не намалювати нічого, ніж намалювати вигадку.
 */
export function shouldDraw(samples: Float32Array, minimumRms = 1e-3): boolean {
  return samples.length > 0 && rms(samples) >= minimumRms;
}
