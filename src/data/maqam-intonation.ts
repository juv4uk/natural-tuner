/**
 * Маками: теорія й практика в одній традиції (напрям D, перевірка напряму E).
 *
 * Випадок цікавіший за гамелан: тут є **записана теорія** з числами, і є
 * виміряна практика — тобто можна порівняти не модель із вимірюванням, а
 * **дві теорії між собою** і кожну з практикою.
 *
 * Джерела — у коментарях до кожного поля.
 */

export interface IntonationValue {
  /** Висота в центах від основи. */
  cents: number;
  /** Що це за значення. */
  kind: 'theory' | 'practice' | 'ratio';
  /** Звідки. */
  source: string;
  /** Культура/традиція, до якої належить значення. */
  tradition: string;
}

/**
 * Третя ступінь макаму Rast — те саме імʼя, різні числа.
 *
 * Арабська теорія: 350 ¢ (нейтральна терція, «половина» між малою й великою).
 * Турецька теорія: чиста 5/4 = 386,31 ¢ — та сама назва макаму, інша ступінь.
 *
 * Джерело: порівняння двох кодифікацій Rast у Marcus, *The Interface between
 * Theory and Practice: Intonation in Arab Music*, Asian Music 24(2), 1993; і
 * зведення цих самих чисел у незалежному огляді (acoustics-music-theory.com,
 * есе про нейтральну терцію): «Arabic one, whose third degree is at 350 cents,
 * and the Turkish one, whose third degree is a pure 5:4 at 386».
 */
export const RAST_THIRD: IntonationValue[] = [
  {
    cents: 350,
    kind: 'theory',
    tradition: 'арабська',
    source: 'Marcus 1993 (Asian Music 24/2); кодифікація Rast',
  },
  {
    cents: 386.31,
    kind: 'theory',
    tradition: 'турецька',
    source: 'Marcus 1993; турецька кодифікація Rast = 5/4',
  },
  {
    cents: 347.4,
    kind: 'ratio',
    tradition: '11/9',
    source: 'обчислено: 1200·log₂(11/9) — найменше просте відношення поблизу 350 ¢',
  },
];

/**
 * Виміряна практика: де реально стоїть третя ступінь Rast.
 *
 * «measured performances put Rast's third anywhere between about 340 and 365
 * cents depending on the performer, the region and the phrase» — незалежний
 * огляд, що зводить опубліковані вимірювання (Marcus 1993 та інші).
 *
 * Це **діапазон**, а не точка: саме тому в схемі атласу потрібне поле варіації,
 * а не одне число.
 */
export const RAST_THIRD_MEASURED = {
  minCents: 340,
  maxCents: 365,
  source: 'зведення вимірювань у огляді acoustics-music-theory.com; первинно Marcus 1993',
} as const;

/**
 * Друга ступінь макаму Bayyati (sikah над dukah).
 *
 * Вторинний переказ Marcus: традиційні єгипетські музики ставлять її на
 * 135–145 ¢ над dukah, **нижче в Bayyati, ніж у Rast** — висота ступеня
 * залежить від макаму, а не від ноти.
 *
 * Джерело: вторинний переказ Marcus 1993, с. 45; сторінку першоджерела
 * напряму не звірено.
 */
export const BAYYATI_SIKAH = {
  minCents: 135,
  maxCents: 145,
  typicalMin: 135,
  typicalMax: 145,
  source: 'Marcus 1993, с. 45: sikah у Bayyati на 135–145 ¢ над dukah',
} as const;

/**
 * «Середній роз'єднаний» тетрахорд Сафі ад-Діна аль-Урмаві (XIII ст.).
 *
 * 1/1 – 9/8 – 99/80 – 4/3 = 0 – 204 – 369 – 498 ¢.
 *
 * Це **історичне свідчення**: записана теорія, яка ставить нейтральну терцію
 * на 369 ¢, тобто між арабськими 350 і турецькими 386.
 */
export const SAFI_AL_DIN_TETRACHORD = {
  steps: [0, 204, 369, 498],
  ratios: ['1/1', '9/8', '99/80', '4/3'],
  source: 'Сафі ад-Дін аль-Урмаві, XIII ст.; зведено в Marcus 1993',
} as const;

/** Наскільки розходяться дві записані теорії одного й того самого макаму. */
export function theoryDisagreementCents(): number {
  const arabic = RAST_THIRD.find((value) => value.tradition === 'арабська')!;
  const turkish = RAST_THIRD.find((value) => value.tradition === 'турецька')!;
  return Math.abs(turkish.cents - arabic.cents);
}

/** Ширина виміряного діапазону — наскільки гуляє практика. */
export function measuredSpreadCents(): number {
  return RAST_THIRD_MEASURED.maxCents - RAST_THIRD_MEASURED.minCents;
}

/** Чи попадає записана теорія в межі виміряної практики. */
export function theoryWithinMeasured(cents: number): boolean {
  return cents >= RAST_THIRD_MEASURED.minCents && cents <= RAST_THIRD_MEASURED.maxCents;
}
