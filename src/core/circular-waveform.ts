/**
 * Кругова осцилограма: як показати **форму звукової хвилі** на циферблаті.
 *
 * Це не те саме, що кругова історія висоти. Історія висоти будується з
 * результатів YIN — одне число на кадр. Осцилограма будується з **сирих
 * аудіосемплів**, і саме тому може показати те, чого детектор висоти не бачить:
 * форму періоду, вміст гармонік, момент атаки.
 *
 * Головна пастка, заради якої цей модуль існує окремо: **зміна форми не означає
 * зміни висоти**. Той самий тон, задутий з іншим тембром, дає іншу криву за
 * тієї самої частоти. І навпаки: та сама форма на іншій висоті. Тому жоден із
 * цих режимів не можна використовувати для судження про інтонацію — для цього
 * є циферблат і cents.
 *
 * Три подання:
 *
 * 1. **Полярна хвиля** — кут = позиція семпла в часовому вікні, радіус =
 *    амплітуда. Чесна, але шов рветься, якщо вікно не вкладає ціле число
 *    періодів. Годиться для грубого погляду, не для вимірювання.
 * 2. **Фазово-замкнена хвиля** — рівно один період, розкладений навколо кола,
 *    з вирівнюванням фази по основній частоті. Стабільна: та сама нота дає ту
 *    саму криву, і крива показує тембр, а не висоту.
 * 3. **Фазовий портрет** — семпл проти семпла, відкладеного на чверть періоду.
 *    Синус дає коло, гармоніки деформують його у замкнену фігуру.
 */

export interface CirclePoint {
  /** Кут у градусах, 0…360, за годинниковою стрілкою від 12-ї години. */
  angleDeg: number;
  /** Радіус у частках одиниці: 0 — центр, 1 — зовнішній край. */
  radius: number;
  /** Значення семпла, з якого пораховано радіус. */
  value: number;
}

export interface WaveformOptions {
  /** Скільком точкам відповідає коло. */
  resolution?: number;
  /** Частка радіуса, яку займає амплітуда; решта — базове кільце. */
  amplitudeSpan?: number;
}

const DEFAULT_RESOLUTION = 360;
const DEFAULT_AMPLITUDE_SPAN = 0.35;
/** Значення нижче цього вважаємо тишею: крива не має сенсу. */
const SILENCE_THRESHOLD = 1e-4;

function assertSamples(samples: readonly number[]): void {
  if (!Array.isArray(samples)) {
    throw new TypeError('Семпли мають бути масивом чисел.');
  }
  // Порожній кадр — це не помилка: у живому застосунку перший кадр приходить
  // раніше за звук, і замість кривої має бути просто нічого.
  for (const sample of samples) {
    if (!Number.isFinite(sample)) {
      throw new TypeError('Семпли мають бути скінченними числами.');
    }
  }
  if (samples.length === 0) return;
}

function assertResolution(resolution: number): void {
  if (!Number.isInteger(resolution) || resolution < 8 || resolution > 4096) {
    throw new RangeError('Роздільність кола має бути цілим числом 8…4096.');
  }
}

function peakOf(samples: readonly number[]): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return peak;
}

/** Середнє: прибирає постійну складову, інакше крива з'їжджає з центра. */
function meanOf(samples: readonly number[]): number {
  let sum = 0;
  for (const sample of samples) sum += sample;
  return sum / samples.length;
}

/**
 * Полярна хвиля: кут — позиція в часі, радіус — амплітуда.
 *
 * **Вікно має бути не довшим за один період.** Якщо покласти на коло 100 мс
 * звуку 440 Гц, це 44 періоди: крива обернеться навколо центра 44 рази й
 * перетвориться на кашу, а на стику буде стрибок у чверть періоду. Це не
 * дефект реалізації, а властивість подання.
 *
 * Практично: вікно береться з періоду, який дав детектор висоти, або фіксоване
 * коротке (5–10 мс) для низьких нот. Тоді виходить одне чисте кільце.
 */
export function polarWaveform(
  samples: readonly number[],
  options: WaveformOptions = {},
): CirclePoint[] {
  assertSamples(samples);
  const resolution = options.resolution ?? DEFAULT_RESOLUTION;
  const span = options.amplitudeSpan ?? DEFAULT_AMPLITUDE_SPAN;
  assertResolution(resolution);
  if (samples.length === 0) return [];

  const peak = peakOf(samples);
  if (peak < SILENCE_THRESHOLD) return [];

  const center = meanOf(samples);
  const points: CirclePoint[] = [];
  for (let index = 0; index < resolution; index += 1) {
    const position = (index / resolution) * samples.length;
    const low = Math.floor(position);
    const fraction = position - low;
    // Інтерполяція потрібна, коли точок на колі більше, ніж семплів у вікні:
    // інакше крива виходить східчастою, і східці читаються як шум.
    const a = (samples[low % samples.length] ?? 0) - center;
    const b = (samples[(low + 1) % samples.length] ?? 0) - center;
    const value = a + (b - a) * fraction;
    points.push({
      angleDeg: (index / resolution) * 360,
      radius: 1 - span / 2 + (value / peak) * (span / 2),
      value,
    });
  }
  return points;
}

/**
 * Фазово-замкнена хвиля: рівно один період навколо кола.
 *
 * Період задається ззовні — його дає наявний детектор висоти, і цей модуль
 * його не перераховує. Фаза вирівнюється за першим висхідним перетином нуля,
 * щоб та сама нота завжди починала криву з того самого місця: інакше крива
 * крутилася б навколо центра й читалася б як зміна, якої немає.
 *
 * Що показує: **тембр**. Синус дає рівне кільце, багата гармоніками труба —
 * хвилясте. Висота в цій фігурі не видна взагалі, бо період нормалізовано.
 */
export function phaseLockedWaveform(
  samples: readonly number[],
  periodSamples: number,
  options: WaveformOptions = {},
): CirclePoint[] {
  assertSamples(samples);
  const resolution = options.resolution ?? DEFAULT_RESOLUTION;
  const span = options.amplitudeSpan ?? DEFAULT_AMPLITUDE_SPAN;
  assertResolution(resolution);
  if (samples.length === 0) return [];

  if (!Number.isFinite(periodSamples) || periodSamples < 2) {
    throw new RangeError('Період має бути скінченним і не меншим за два семпли.');
  }
  if (periodSamples > samples.length / 2) {
    // Для одного періоду потрібно щонайменше два, щоб було з чого вирівняти фазу.
    throw new RangeError('Вікно замале: потрібно щонайменше два періоди для вирівнювання фази.');
  }

  const peak = peakOf(samples);
  if (peak < SILENCE_THRESHOLD) return [];

  const center = meanOf(samples);
  const centred = samples.map((sample) => sample - center);

  // Перший висхідний перетин нуля — стала точка відліку фази.
  let start = -1;
  for (let index = 1; index < centred.length; index += 1) {
    const previous = centred[index - 1]!;
    const current = centred[index]!;
    if (previous <= 0 && current > 0) {
      start = index;
      break;
    }
  }
  if (start < 0) return [];

  const points: CirclePoint[] = [];
  for (let index = 0; index < resolution; index += 1) {
    const offset = (index / resolution) * periodSamples;
    const position = start + offset;
    const low = Math.floor(position);
    const fraction = position - low;
    // Лінійна інтерполяція: без неї крива стає східчастою на низьких нотах,
    // де на період припадає мало семплів.
    const a = centred[low % centred.length] ?? 0;
    const b = centred[(low + 1) % centred.length] ?? 0;
    const value = a + (b - a) * fraction;
    points.push({
      angleDeg: (index / resolution) * 360,
      radius: 1 - span / 2 + (value / peak) * (span / 2),
      value,
    });
  }
  return points;
}

/**
 * Фазовий портрет: семпл проти того самого сигналу, відкладеного на чверть
 * періоду.
 *
 * Синус дає коло: чверть періоду — це зсув на 90°, і (sin, cos) описує коло.
 * Друга гармоніка деформує його у вісімку, третя — у трилисник. Тому фігура
 * читається як вміст гармонік, а її **розмір і орієнтація** залежать від фази,
 * тобто від того, де почалося вікно.
 */
export function phasePortrait(
  samples: readonly number[],
  periodSamples: number,
  options: WaveformOptions = {},
): CirclePoint[] {
  assertSamples(samples);
  const resolution = options.resolution ?? DEFAULT_RESOLUTION;
  const span = options.amplitudeSpan ?? DEFAULT_AMPLITUDE_SPAN;
  assertResolution(resolution);
  if (samples.length === 0) return [];

  if (!Number.isFinite(periodSamples) || periodSamples < 4) {
    throw new RangeError('Період має бути скінченним і не меншим за чотири семпли.');
  }

  const peak = peakOf(samples);
  if (peak < SILENCE_THRESHOLD) return [];

  const center = meanOf(samples);
  const delay = Math.max(1, Math.round(periodSamples / 4));
  const points: CirclePoint[] = [];
  const count = Math.min(resolution, samples.length - delay);
  if (count < 8) return [];

  for (let index = 0; index < count; index += 1) {
    const x = (samples[index]! - center) / peak;
    const y = (samples[index + delay]! - center) / peak;
    const angleDeg = ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
    const magnitude = Math.min(1, Math.hypot(x, y) / Math.SQRT2);
    points.push({
      angleDeg,
      radius: 1 - span / 2 + magnitude * (span / 2),
      value: x,
    });
  }
  return points;
}

/**
 * Наскільки форма повторюється від кадру до кадру.
 *
 * 1 — ідеально стабільна форма, 0 — зовсім інша. Це не «наскільки точно
 * взята нота»: стабільна форма буває й у фальшивій ноті. Величина відповідає
 * лише на питання «чи тримає інструмент тембр», і саме тому її не можна
 * підписувати як інтонацію.
 */
export function shapeStability(previous: readonly CirclePoint[], current: readonly CirclePoint[]): number {
  if (previous.length === 0 || current.length === 0) return 0;
  const count = Math.min(previous.length, current.length);
  if (count === 0) return 0;

  let difference = 0;
  for (let index = 0; index < count; index += 1) {
    difference += Math.abs(previous[index]!.radius - current[index]!.radius);
  }
  const meanDifference = difference / count;
  // Радіус живе в межах приблизно 0…1; ділимо на типовий розмах, щоб число
  // було читабельним, і обмежуємо зверху.
  return Math.max(0, Math.min(1, 1 - meanDifference / 0.35));
}
