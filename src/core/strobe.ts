/**
 * Стробо-показ: рух замість стрілки.
 *
 * ## Принцип, і чому перша версія цього файлу була хибною
 *
 * Стробо не показує «на скільки ви фальшивите» — він показує **рух**. Смуги
 * зсуваються, поки нота не в цілі, і завмирають рівно на ній.
 *
 * Але швидкість цього руху — **не центи**. Вона дорівнює різниці частот:
 *
 *     R = |f − f₀|   [періодів смуги за секунду]
 *
 * Це видно з механіки: диск крутиться зі швидкістю еталона, а лампа спалахує з
 * частотою тону; за секунду повз око проходить `f₀ − f` сегментів. Тому один і
 * той самий цент — це різна швидкість на різних висотах: на 123 Гц
 * 0.07 періода за секунду, на 880 Гц — 0.51. Стробо на низьких нотах у кілька
 * разів «тупіший», і це не вада показу, а фізика.
 *
 * Перша версія цього модуля рахувала зсув пропорційно центам. Це давало
 * красиву картинку й неправильну чутливість, і саме тому тут усе переписано
 * через частоти.
 *
 * ## Дві межі, обидві залежать від висоти
 *
 * **Аліасинг.** Якщо за кадр смуга проходить цілу смугу, рух читається як
 * обернений. При 60 кадрах за секунду й передатному числі 1 це настає на
 * `1731·30/f₀` центів: 421 ¢ на 123 Гц, але вже 59 ¢ на 880 Гц. Тобто на високих
 * нотах звичайна похибка показує рух у протилежний бік — тому й існує передатне
 * число.
 *
 * **Видимість.** Менше за піксель за секунду око читає як тремтіння.
 */
import { formatCents } from './cents';

/** Кадрів за секунду, для яких рахується межа аліасингу. */
export const DISPLAY_FPS = 60;

/** Відхилення, за яким нота вважається в цілі. */
export const IN_TUNE_CENTS = 0.5;

/** Менше за цю швидкість око бачить тремтіння, а не рух. */
const VISIBLE_PX_PER_SECOND = 1;

/** Скільки пікселів припадає на один період смуги. */
export const STRIPE_PERIOD_PX = 40;

export interface StrobeOptions {
  /** Передатне число: 1, 2 або 4. Ділить межу аліасингу. */
  gear?: number;
  fps?: number;
  stripePeriodPx?: number;
}

export interface StrobeFrame {
  /** Відхилення в центах — те, що показує число, а не смуги. */
  cents: number;
  /** Швидкість дрейфу, періодів смуги за секунду. */
  driftPeriodsPerSecond: number;
  /** Зсув смуги в пікселях для цього моменту. */
  offsetPx: number;
  direction: -1 | 0 | 1;
  /** Чи рух видно оком. */
  visible: boolean;
  /** Чи відхилення за межею, де напрямок показу ще правдивий. */
  aliased: boolean;
  /** Межа аліасингу для цієї висоти й цього передатного числа, у центах. */
  limitCents: number;
}

function centsBetween(measuredHz: number, referenceHz: number): number {
  return 1200 * Math.log2(measuredHz / referenceHz);
}

/**
 * Межа, за якою напрямок руху стає неправдивим.
 *
 * `c = 1731 · (fps / (2 · gear)) / f₀` — це та сама формула, що
 * `Δf = f₀·c/1731`, розв'язана відносно c при `Δf = fps/(2·gear)`.
 */
export function aliasingLimitCents(referenceHz: number, options: StrobeOptions = {}): number {
  const gear = options.gear ?? 1;
  const fps = options.fps ?? DISPLAY_FPS;
  if (!(referenceHz > 0)) throw new RangeError('Еталонна частота мусить бути додатною.');
  if (!(gear > 0)) throw new RangeError('Передатне число мусить бути додатним.');
  if (!(fps > 0)) throw new RangeError('Частота кадрів мусить бути додатною.');
  return (1731.2 * (fps / (2 * gear))) / referenceHz;
}

/**
 * Кадр стробо.
 *
 * Час у мілісекундах, а не номер кадру: смуга мусить рухатися з однаковою
 * швидкістю на 60 і на 120 герцах, інакше точність залежала б від телефона.
 */
export function strobeFrame(
  measuredHz: number,
  referenceHz: number,
  elapsedMs: number,
  options: StrobeOptions = {},
): StrobeFrame {
  const gear = options.gear ?? 1;
  const period = options.stripePeriodPx ?? STRIPE_PERIOD_PX;
  const blank: StrobeFrame = {
    cents: 0, driftPeriodsPerSecond: 0, offsetPx: 0,
    direction: 0, visible: false, aliased: false,
    limitCents: aliasingLimitCents(referenceHz > 0 ? referenceHz : 1, options),
  };

  if (!Number.isFinite(measuredHz) || !Number.isFinite(referenceHz) ||
      measuredHz <= 0 || referenceHz <= 0 || !Number.isFinite(elapsedMs)) {
    return blank;
  }

  const cents = centsBetween(measuredHz, referenceHz);
  const limitCents = aliasingLimitCents(referenceHz, options);
  const aliased = Math.abs(cents) > limitCents;

  // Показуємо не більше за межу: краще повільний рух у правильний бік, ніж
  // швидкий у протилежний.
  const shownDrift = Math.min(Math.abs(measuredHz - referenceHz), (limitCents / 1731.2) * referenceHz);
  const driftPeriodsPerSecond = shownDrift * gear;

  const travelPeriods = (driftPeriodsPerSecond * elapsedMs) / 1000;
  const offsetPx = (((travelPeriods * period) % period) + period) % period;

  const direction: -1 | 0 | 1 =
    Math.abs(cents) <= IN_TUNE_CENTS ? 0 : cents > 0 ? 1 : -1;

  const visible = direction !== 0 && driftPeriodsPerSecond * period >= VISIBLE_PX_PER_SECOND;

  return { cents, driftPeriodsPerSecond, offsetPx, direction, visible, aliased, limitCents };
}

/** Підпис під стробо: те, що рух не може сказати сам. */
export function strobeCaption(frame: StrobeFrame): string {
  if (frame.direction === 0) return 'у цілі';
  const direction = frame.direction > 0 ? 'вище' : 'нижче';
  const magnitude = formatCents(Math.abs(frame.cents), { signed: false });
  if (frame.aliased) {
    return `${magnitude} ${direction} — за межею показу ${formatCents(frame.limitCents, { signed: false })}, читайте за числом`;
  }
  return `${magnitude} ${direction}`;
}
