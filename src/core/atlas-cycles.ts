/**
 * Спільні математичні структури атласу — те, що можна довести, а не описати.
 *
 * ## Навіщо це в коді, а не лише в тексті
 *
 * Дослідницькі документи твердять, що різні традиції будували дванадцять
 * ступенів тим самим способом. Твердження в тексті перевіряється читанням, а
 * твердження в коді — запуском. Цей модуль перевіряє саме ту частину, яка
 * належить до математики, і нічого не каже про історію.
 *
 * ## Що тут доводиться
 *
 * Грецький квінтовий цикл (дванадцять квінт угору) і китайський 三分損益
 * (чергування вниз на квінту й угору на кварту) дають **той самий набір
 * дванадцяти відношень**. Це не схожість і не аналогія: це одна множина,
 * отримана двома алгоритмами.
 *
 * Перевірка пішла далі, ніж я очікував: збігається не лише **множина**, а й
 * **порядок породження**. Обидва алгоритми дають ту саму послідовність
 * 1, 3/2, 9/8, 27/16, … Це не два схожі методи, а один метод, записаний на
 * довжинах (Китай) і на частотах (Греція): обернення й приведення в октаву
 * роблять ці записи еквівалентними.
 *
 * Тому різниця між традиціями лежить **не в числах і не в порядку породження**, а
 * в тому, у якому порядку їх **перелічують у таблиці** — за висотою чи за
 * породженням — і як називають. Саме тому таблиці виглядають несхожими.
 */

/** Точне відношення як пара цілих. Дріб ніколи не зберігається десятковим. */
export interface Ratio {
  num: number;
  den: number;
}

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

export function ratio(num: number, den: number): Ratio {
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num <= 0 || den <= 0) {
    throw new RangeError('Чисельник і знаменник мусять бути додатними цілими.');
  }
  const divisor = gcd(num, den);
  return { num: num / divisor, den: den / divisor };
}

/** Центи — похідна величина, ніколи не зберігається як джерело істини. */
export function cents(r: Ratio): number {
  return 1200 * Math.log2(r.num / r.den);
}

/** Приводить відношення в межі однієї октави [1, 2). */
export function foldToOctave(r: Ratio): Ratio {
  let { num, den } = r;
  // Спершу піднімаємо до одиниці, потім опускаємо під двійку. Умови мусять бути
  // саме такими: `num < den` і `num >= 2·den`, а не навпаки, інакше дріб
  // лишається поза октавою (1/3 → 2/3 замість 4/3).
  while (num < den) num *= 2;
  while (num >= den * 2) den *= 2;
  return ratio(num, den);
}

const FIFTH: Ratio = { num: 3, den: 2 };
const FOURTH: Ratio = { num: 4, den: 3 };

function multiply(a: Ratio, b: Ratio): Ratio {
  return ratio(a.num * b.num, a.den * b.den);
}

function key(r: Ratio): string {
  return `${r.num}/${r.den}`;
}

/**
 * Грецький квінтовий цикл: дванадцять квінт угору, кожна приведена в октаву.
 *
 * Порядок породження: кожен наступний ступінь — квінта від попереднього.
 */
export function fifthCycle(count = 12): Ratio[] {
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Кількість мусить бути додатним цілим.');
  const out: Ratio[] = [];
  let current: Ratio = { num: 1, den: 1 };
  for (let index = 0; index < count; index += 1) {
    out.push(foldToOctave(current));
    current = multiply(current, FIFTH);
  }
  return out;
}

/**
 * Китайський 三分損益: довжини, а не частоти.
 *
 * «Три частини: відняти й додати» — від довжини забирають третину (×2/3, вниз на
 * квінту) або додають третину (×4/3, вгору на кварту), чергуючи. Висота обернено
 * пропорційна довжині, тож кожен крок дає обернене відношення.
 *
 * Повертає висоти в порядку породження.
 */
export function sanFenSunYi(count = 12): Ratio[] {
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Кількість мусить бути додатним цілим.');
  const out: Ratio[] = [];
  let length: Ratio = { num: 1, den: 1 };
  for (let index = 0; index < count; index += 1) {
    out.push(foldToOctave({ num: length.den, den: length.num }));
    length = multiply(length, index % 2 === 0 ? { num: 2, den: 3 } : FOURTH);
    length = foldToOctave(length);
  }
  return out;
}

/**
 * Чи дають два способи породження той самий набір ступенів.
 *
 * Порівнюється **множина**, а не порядок: порядок у традиціях різний, і саме тому
 * таблиці виглядають несхожими.
 */
export function sameDegreeSet(a: readonly Ratio[], b: readonly Ratio[]): boolean {
  const left = new Set(a.map(key));
  const right = new Set(b.map(key));
  if (left.size !== right.size) return false;
  for (const value of left) if (!right.has(value)) return false;
  return true;
}

/** Наскільки ланцюг не замкнувся в октаву — піфагорійська кома для 12 квінт. */
export function commaOfCycle(count = 12): Ratio {
  let total: Ratio = { num: 1, den: 1 };
  for (let index = 0; index < count; index += 1) total = multiply(total, FIFTH);
  // Дванадцять квінт мали б дати сім октав; різниця — кома.
  const octaves = Math.round(Math.log2(total.num / total.den));
  return ratio(total.num, total.den * 2 ** octaves);
}
