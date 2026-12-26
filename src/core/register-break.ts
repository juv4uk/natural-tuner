import type { PitchTracePoint } from './ornament';

/**
 * Регістровий злам циліндричного тростинного корпуса.
 *
 * Це найважливіша акустична відмінність нашого інструмента від бансурі, і вона
 * не про якість — про **можливість**. Бансурі відкрита з обох кінців, тому
 * перевищує октаву: злам м'який, і meend через нього лишається грою. Наш корпус
 * закритий на тростинному кінці й має лише непарні гармоніки, тому другий
 * регістр — **дванадцятий**, тобто 19 півтонів замість 12. Через такий злам
 * безперервне ковзання неможливе в принципі, і гравець мусить знати це до
 * спроби, а не після.
 *
 * Модуль нічого не вимірює й не передбачає: він рахує, де злам лежить для
 * заданої основної ноти, і каже, чи перетинає його конкретна траєкторія.
 */

/** Другий регістр циліндричного корпуса — третя гармоніка. */
export const CYLINDRICAL_REGISTER_RATIO = 3;

/** Той самий злам у центах: 1902 ¢, тобто дванадцятий. */
export const CYLINDRICAL_REGISTER_CENTS = 1200 * Math.log2(3);

/**
 * Частота зламу для заданої основної ноти.
 *
 * Для циліндричного корпуса — `3 × f₀`. Для конічного (гобой, саксофон) було б
 * `2 × f₀`, і саме тому там ковзання через злам простіше.
 */
export function registerBreakHz(fundamentalHz: number, ratio = CYLINDRICAL_REGISTER_RATIO): number {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Основна нота мусить бути додатною частотою.');
  }
  if (!Number.isFinite(ratio) || ratio <= 1) {
    throw new RangeError('Відношення зламу мусить бути більшим за одиницю.');
  }
  return fundamentalHz * ratio;
}

export type BoreRegister = 'first' | 'second';

/** У якому регістрі лежить частота. */
export function registerOf(frequencyHz: number, fundamentalHz: number): BoreRegister {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError('Частота мусить бути додатною скінченною.');
  }
  return frequencyHz < registerBreakHz(fundamentalHz) ? 'first' : 'second';
}

export interface RegisterCrossing {
  /** Чи траєкторія перетинає злам. */
  crosses: boolean;
  /** Скільки точок лежить вище зламу. */
  pointsAbove: number;
  pointsBelow: number;
  /** Найближче наближення до зламу, у центах; 0 — рівно на зламі. */
  closestCents: number;
  breakHz: number;
}

/**
 * Чи перетинає злам траєкторія висоти.
 *
 * Важливо, що це питання про **безперервність**, а не про діапазон: траєкторія,
 * яка стрибнула через злам, теж перетинає його — але саме стрибком. Тому
 * окремо повертається, скільки точок з кожного боку: дві точки по різні боки з
 * великим пропуском у часі — це стрибок, а не ковзання, і назвати його meend
 * було б неправдою.
 */
export function registerCrossing(
  points: readonly PitchTracePoint[],
  fundamentalHz: number,
  ratio = CYLINDRICAL_REGISTER_RATIO,
): RegisterCrossing {
  const breakHz = registerBreakHz(fundamentalHz, ratio);
  const valid = points.filter(
    (point) => Number.isFinite(point.frequencyHz) && point.frequencyHz > 0,
  );
  let pointsAbove = 0;
  let pointsBelow = 0;
  let closestCents = Number.POSITIVE_INFINITY;
  for (const point of valid) {
    if (point.frequencyHz >= breakHz) pointsAbove += 1;
    else pointsBelow += 1;
    const cents = Math.abs(1200 * Math.log2(point.frequencyHz / breakHz));
    if (cents < closestCents) closestCents = cents;
  }
  return {
    crosses: pointsAbove > 0 && pointsBelow > 0,
    pointsAbove,
    pointsBelow,
    closestCents: Number.isFinite(closestCents) ? closestCents : Number.POSITIVE_INFINITY,
    breakHz,
  };
}

/**
 * Чи може цей інструмент узагалі зіграти безперервне ковзання між двома нотами.
 *
 * Повертає `true`, коли обидві ноти в одному регістрі — тоді шлях лежить
 * усередині регістра, де отвори керують висотою, і ковзання пальцем можливе.
 */
export function glideStaysInOneRegister(
  fromHz: number,
  toHz: number,
  fundamentalHz: number,
  ratio = CYLINDRICAL_REGISTER_RATIO,
): boolean {
  const breakHz = registerBreakHz(fundamentalHz, ratio);
  // Нечислова частота не доводить, що ковзання лежить в одному регістрі.
  if (!Number.isFinite(fromHz) || !Number.isFinite(toHz) || fromHz <= 0 || toHz <= 0) {
    return false;
  }
  const low = Math.min(fromHz, toHz);
  const high = Math.max(fromHz, toHz);
  return (low < breakHz) === (high < breakHz);
}
