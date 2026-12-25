/**
 * Цифровий корінь десяткового запису — і межа, за якою він щось означає.
 *
 * ## Навіщо це в застосунку
 *
 * «Магія дев'ятки» навколо A4 = 432 виникає регулярно: усі частоти таблиці
 * кратні 9, тому суми, різниці й середні теж дають 9. Твердження **правильне**,
 * і користувач має право побачити його перевіреним, а не почутим.
 *
 * Але цифровий корінь — це властивість **десяткового запису**, не звуку. Тому
 * модуль дає і саме число, і чесну межу: для нескінченного десяткового дробу
 * цифрового кореня не існує взагалі.
 *
 * ## Чому не через рядок
 *
 * `String(x)` для 734.4 дає `734.4000000000001` у плаваючій комі, і корінь
 * ламається об ту саму арифметику, якою рахує застосунок. Тому приймаються
 * чисельник і знаменник: точний дріб, а не наближення.
 */

export interface DigitalRootResult {
  /** Цифровий корінь 1…9, або null, якщо десятковий запис нескінченний. */
  root: number | null;
  /** Чи десятковий запис скінченний (знаменник — лише 2 і 5). */
  terminates: boolean;
}

/**
 * Чи дає дріб скінченний десятковий запис.
 *
 * Скінченний тоді й лише тоді, коли знаменник після скорочення містить лише
 * множники 2 і 5. Інакше цифри не закінчуються, і «сума цифр» не визначена —
 * не «дорівнює чомусь», а саме не існує.
 */
export function hasTerminatingDecimal(numerator: number, denominator: number): boolean {
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator)) {
    throw new TypeError('Чисельник і знаменник мусять бути цілими.');
  }
  if (denominator === 0) throw new RangeError('Знаменник не може бути нулем.');
  // Скорочуємо: 10800/24 — це 450, хоч у знаменнику й сидить трійка.
  // Без скорочення функція казала б «нескінченний дріб» про точне ціле.
  // Рахуємо в BigInt: у float знаменник понад 2⁵³ губить точність, і
  // ділення на 2 та 5 збивається (1/5²⁵ давало хибне «ні»).
  const divisor = greatestCommonDivisor(BigInt(Math.abs(numerator)), BigInt(Math.abs(denominator)));
  let rest = BigInt(Math.abs(denominator)) / divisor;
  while (rest % 2n === 0n) rest /= 2n;
  while (rest % 5n === 0n) rest /= 5n;
  return rest === 1n;
}

function greatestCommonDivisor(a: bigint, b: bigint): bigint {
  let x = a;
  let y = b;
  while (y !== 0n) {
    const rest = x % y;
    x = y;
    y = rest;
  }
  return x === 0n ? 1n : x;
}

/**
 * Цифровий корінь точного дробу.
 *
 * Рахується без плаваючої коми: дріб приводиться до спільного знаменника
 * `10^d`, і корінь береться від цілого чисельника. Це та сама операція, що й
 * «сума цифр», але без втрат на округленні.
 */
export function digitalRootOfFraction(numerator: number, denominator: number): DigitalRootResult {
  if (!hasTerminatingDecimal(numerator, denominator)) {
    return { root: null, terminates: false };
  }
  if (numerator === 0) return { root: 0, terminates: true };

  const divisor = greatestCommonDivisor(BigInt(Math.abs(numerator)), BigInt(Math.abs(denominator)));
  const num = BigInt(Math.abs(numerator)) / divisor;
  const den = BigInt(Math.abs(denominator)) / divisor;

  // Скільки знаків після коми: стільки, скільки потрібно, щоб знаменник став
  // степенем десятки. 5 → один знак, 8 → три (бо 8 · 125 = 1000).
  const places = Math.max(countFactor(den, 2n), countFactor(den, 5n));

  const scaled = (num * 10n ** BigInt(places)) / den;
  return { root: digitalRootOfInteger(scaled), terminates: true };
}

function countFactor(value: bigint, factor: bigint): number {
  let rest = value;
  let count = 0;
  while (rest % factor === 0n) {
    rest /= factor;
    count += 1;
  }
  return count;
}

function digitalRootOfInteger(value: bigint): number {
  let root = 0;
  for (const digit of String(value < 0n ? -value : value)) root += Number(digit);
  while (root > 9) {
    let next = 0;
    for (const digit of String(root)) next += Number(digit);
    root = next;
  }
  return root;
}

/**
 * Скільки трійок у розкладі числа на прості множники.
 *
 * Саме це число вирішує «магію дев'ятки»: `432 = 2⁴ · 3³`, а знаменники таблиці
 * мають щонабільше `3¹`, тому після множення лишається `3² = 9`.
 */
export function factorOfThree(value: number): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError('Число мусить бути додатним цілим.');
  }
  let rest = value;
  let count = 0;
  while (rest % 3 === 0) {
    rest /= 3;
    count += 1;
  }
  return count;
}
