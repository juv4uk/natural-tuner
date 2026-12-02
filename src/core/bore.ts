/**
 * Геометрія циліндричного тростинного корпуса.
 *
 * ## Що це рахує, а що ні
 *
 * Інструмент цього класу — закритий циліндр із тростиною на одному кінці й
 * відкритим другим: ксифун, шалюмо, кларнет. Основний резонанс такого каналу
 * лежить біля чвертьхвилі:
 *
 *     f = c / (4 · L_eff)
 *
 * Тому **перший отвір задає ефективну довжину**, а не «відстань між отворами».
 * Рівні проміжки дають нерівні інтервали — це не особливість, а прямий наслідок
 * формули.
 *
 * ## Чому вхід — виміряна нота, а не фізична довжина
 *
 * Фізичні 55 см корпуса й акустичні 48,4 см — різні числа: мундштук, тростина,
 * перехідник і кінцева поправка зсувають ефективну довжину. Прирівняти одне до
 * одного означало б порахувати отвори для інструмента, якого немає.
 *
 * Тому розрахунок починається з **виміряної** нижньої ноти: з неї виводиться
 * власна L_eff цього екземпляра, і вже від неї рахуються отвори. Так само
 * робить майстер: спершу чує ноту, потім свердлить.
 *
 * ## Межа
 *
 * Це не креслення. Формула не знає діаметра отвору, товщини стінки, частоти
 * зрізу, впливу сусідніх отворів і гнучкості тростини. Похибка в кілька
 * міліметрів — нормальна; отвір, просвердлений за цим числом без перевірки
 * тюнером, може не дати потрібної ноти.
 */

/** Швидкість звуку в повітрі за заданої температури, м/с. */
export function speedOfSound(temperatureC = 20): number {
  // c ≈ 331.3 · sqrt(1 + T/273.15) — стандартне наближення для ідеального газу.
  return 331.3 * Math.sqrt(1 + temperatureC / 273.15);
}

/**
 * Ефективна довжина чвертьхвильового резонатора для заданої нижньої ноти.
 *
 * `L_eff = c / (4f)`. Це та довжина, яку поводить себе як труба; вона завжди
 * коротша або довша за фізичну, і саме тому її треба вимірювати, а не брати з
 * креслення.
 */
export function effectiveLengthFromFundamental(
  fundamentalHz: number,
  speedOfSoundMps = speedOfSound(),
): number {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Нижня нота мусить бути додатною скінченною частотою.');
  }
  if (!Number.isFinite(speedOfSoundMps) || speedOfSoundMps <= 0) {
    throw new RangeError('Швидкість звуку мусить бути додатною.');
  }
  return speedOfSoundMps / (4 * fundamentalHz);
}

/** Нижня нота для заданої ефективної довжини — обернене до попереднього. */
export function fundamentalFromEffectiveLength(
  effectiveLengthM: number,
  speedOfSoundMps = speedOfSound(),
): number {
  if (!Number.isFinite(effectiveLengthM) || effectiveLengthM <= 0) {
    throw new RangeError('Ефективна довжина мусить бути додатною.');
  }
  return speedOfSoundMps / (4 * effectiveLengthM);
}

/**
 * Поправка на відкритий торець.
 *
 * `δ = 0.6133·a` для труби без фланця, де `a` — радіус каналу. Отвір «акустично
 * довший» за фізичну трубу, і саме на цю величину.
 */
export function openEndCorrection(boreRadiusM: number, flanged = false): number {
  if (!Number.isFinite(boreRadiusM) || boreRadiusM <= 0) {
    throw new RangeError('Радіус каналу мусить бути додатним.');
  }
  return (flanged ? 0.8216 : 0.6133) * boreRadiusM;
}

/**
 * Поправка на сам отвір — та, яку найлегше пропустити.
 *
 * Відкритий отвір не робить трубу коротшою рівно до свого центру: повітря в
 * ньому має масу, і ефективний кінець лежить **вище** отвору. За
 * Benade/UNSW:
 *
 *     h′ = t + 1.5·b           (ефективна глибина «димаря»)
 *     ℓ_h = h′·(a/b)²          (інерція отвору, приведена до каналу)
 *     ℓ_d = (L_фіз − x) + δ    (довжина каналу нижче отвору)
 *     Δℓ = ℓ_d·ℓ_h/(ℓ_d + ℓ_h)
 *
 * Спрощена форма `Δℓ ≈ ℓ_h` дає для нашого корпуса 69 мм замість 35 мм — це
 * майже два півтони. Тому тут повна форма, а не зручна.
 */
export function holeEndCorrection(options: {
  boreRadiusM: number;
  holeRadiusM: number;
  wallThicknessM: number;
  effectiveLengthM: number;
  positionFromOpenEndM: number;
}): number {
  const { boreRadiusM, holeRadiusM, wallThicknessM, effectiveLengthM, positionFromOpenEndM } = options;
  if (boreRadiusM <= 0 || holeRadiusM <= 0) {
    throw new RangeError('Радіуси мусять бути додатними.');
  }
  const hPrime = wallThicknessM + 1.5 * holeRadiusM;
  const holeInertance = hPrime * (boreRadiusM / holeRadiusM) ** 2;
  const belowHole = Math.max(effectiveLengthM - positionFromOpenEndM, 1e-9)
    + openEndCorrection(boreRadiusM);
  return (belowHole * holeInertance) / (belowHole + holeInertance);
}

export interface BoreGeometry {
  /** Радіус каналу, м. */
  boreRadiusM: number;
  /** Діаметр отвору, м. */
  holeDiameterM: number;
  /** Товщина стінки, м. */
  wallThicknessM: number;
}

export interface HolePosition {
  /** Підпис ступеня, як він має стояти на корпусі. */
  label: string;
  /** Відношення до нижньої ноти, чисельник і знаменник. */
  ratio: { numerator: number; denominator: number };
  /** Частота ступеня, Гц. */
  frequencyHz: number;
  /** Відстань від відкритого торця, м. */
  fromOpenEndM: number;
  /** Те саме в міліметрах — те, чим міряють. */
  fromOpenEndMm: number;
}

/**
 * Положення отворів для набору відношень.
 *
 * Коли відкритий отвір стає новим кінцем труби, ефективна довжина дорівнює
 * відстані від нього до закритого кінця. Отже для ступеня `r` ця відстань —
 * `L_eff / r`, і саме вона є координатою отвору від відкритого торця:
 *
 *     x = L_eff / r
 *
 * Перевірка на октаві: `r = 2` дає `x = L_eff / 2` — половина труби, як і
 * мусить бути в закритого циліндра.
 *
 * **Не** `L_eff · (1 − 1/r)`: ця формула збігається з правильною лише для
 * октави й дає 33 % замість 67 % для квінти. Помилка тим небезпечніша, що
 * виглядає правдоподібно.
 *
 * Відлік від відкритого торця, а не від мундштука: свердлять з того боку, який
 * видно, і саме ця відстань не залежить від того, наскільки глибоко сидить
 * тростина.
 */
export function holePositions(
  effectiveLengthM: number,
  ratios: ReadonlyArray<{ label: string; numerator: number; denominator: number }>,
  speedOfSoundMps = speedOfSound(),
  geometry?: BoreGeometry,
): HolePosition[] {
  if (!Number.isFinite(effectiveLengthM) || effectiveLengthM <= 0) {
    throw new RangeError('Ефективна довжина мусить бути додатною.');
  }
  const fundamentalHz = fundamentalFromEffectiveLength(effectiveLengthM, speedOfSoundMps);

  return ratios
    // Відношення 1/1 — це сам відкритий торець: усі отвори закриті, труба
    // працює на всю довжину. Свердлити там нічого, тому такий ступінь не стає
    // отвором, а лишається підписом на корпусі.
    .filter((entry) => entry.numerator / entry.denominator > 1 + 1e-12)
    .map((entry) => {
      if (entry.numerator <= 0 || entry.denominator <= 0) {
        throw new RangeError(`Відношення ${entry.label} мусить бути додатним.`);
      }
      const ratio = entry.numerator / entry.denominator;
      let fromOpenEndM = effectiveLengthM / ratio;
      if (geometry) {
        // Δℓ залежить від положення, а положення — від Δℓ. Кілька наближень
        // сходяться швидко; без цього отвір стоїть на 30 мм не там, де треба.
        for (let pass = 0; pass < 8; pass += 1) {
          const correction = holeEndCorrection({
            boreRadiusM: geometry.boreRadiusM,
            holeRadiusM: geometry.holeDiameterM / 2,
            wallThicknessM: geometry.wallThicknessM,
            effectiveLengthM,
            positionFromOpenEndM: fromOpenEndM,
          });
          fromOpenEndM = effectiveLengthM / ratio - correction;
        }
      }
      return {
        label: entry.label,
        ratio: { numerator: entry.numerator, denominator: entry.denominator },
        frequencyHz: fundamentalHz * ratio,
        fromOpenEndM,
        fromOpenEndMm: fromOpenEndM * 1000,
      };
    })
    .sort((a, b) => a.fromOpenEndM - b.fromOpenEndM);
}

/**
 * Дванадцять ступенів у 5-limit — типовий набір для першої розмітки.
 *
 * Саме ці відношення, а не рівні проміжки: див. `docs/BORE_CALCULATOR.md`.
 */
export const TWELVE_DEGREE_5_LIMIT: ReadonlyArray<{
  label: string;
  numerator: number;
  denominator: number;
}> = [
  { label: '1/1', numerator: 1, denominator: 1 },
  { label: '16/15', numerator: 16, denominator: 15 },
  { label: '9/8', numerator: 9, denominator: 8 },
  { label: '6/5', numerator: 6, denominator: 5 },
  { label: '5/4', numerator: 5, denominator: 4 },
  { label: '4/3', numerator: 4, denominator: 3 },
  { label: '45/32', numerator: 45, denominator: 32 },
  { label: '3/2', numerator: 3, denominator: 2 },
  { label: '8/5', numerator: 8, denominator: 5 },
  { label: '5/3', numerator: 5, denominator: 3 },
  { label: '9/5', numerator: 9, denominator: 5 },
  { label: '15/8', numerator: 15, denominator: 8 },
];

/**
 * Ефективна довжина, яку передбачає частота, якщо це **n-на непарна гармоніка**
 * закрито-відкритої труби: `L = n·c / 4f`, де n = 1, 3, 5…
 *
 * Для конічного каналу (гобой, саксофон) серія повна, і ця функція там не
 * застосовна — тому парні номери відхиляються, а не мовчки приймаються.
 */
export function effectiveLengthForPartial(
  frequencyHz: number,
  partial: number,
  speedOfSoundMps = speedOfSound(),
): number {
  if (!Number.isInteger(partial) || partial < 1 || partial % 2 === 0) {
    throw new RangeError('Для закрито-відкритої труби номер гармоніки мусить бути непарним.');
  }
  return (partial * speedOfSoundMps) / (4 * frequencyHz);
}

/**
 * Найближча непарна гармоніка труби заданої ефективної довжини до виміряної
 * частоти — разом із відхиленням у центах.
 *
 * Потрібна, щоб відрізнити «майже гармоніка» від «нічого спільного»: 11 центів
 * — це акустика, 180 центів — це вже інша нота.
 */
export function nearestOddPartial(
  frequencyHz: number,
  effectiveLengthM: number,
  speedOfSoundMps = speedOfSound(),
): { partial: number; centsOff: number } {
  const base = fundamentalFromEffectiveLength(effectiveLengthM, speedOfSoundMps);
  let best = { partial: 1, centsOff: Number.POSITIVE_INFINITY };
  for (let partial = 1; partial <= 9; partial += 2) {
    const centsOff = 1200 * Math.log2(frequencyHz / (base * partial));
    if (Math.abs(centsOff) < Math.abs(best.centsOff)) {
      best = { partial, centsOff };
    }
  }
  return best;
}

/**
 * Еквівалентна довжина циліндра того самого діаметра, що має обʼєм камери
 * мундштука: `L = 4V / (π·D²)`.
 *
 * Мундштук не є акустичною стіною: його обʼєм додає до труби кільканадцять
 * міліметрів, і це **подовжує** інструмент, тобто знижує висоту.
 */
export function mouthpieceEquivalentLength(
  volumeCm3: number,
  boreDiameterM: number,
): number {
  if (!Number.isFinite(volumeCm3) || volumeCm3 <= 0) {
    throw new RangeError('Обʼєм камери мусить бути додатним.');
  }
  if (!Number.isFinite(boreDiameterM) || boreDiameterM <= 0) {
    throw new RangeError('Діаметр каналу мусить бути додатним.');
  }
  return (4 * volumeCm3 * 1e-6) / (Math.PI * boreDiameterM ** 2);
}

/**
 * Частота відсікання: вище неї отвори перестають керувати висотою.
 *
 * Наближення Бенада (у формулюванні Вулфа): `fc = 0.11 · (b/a) · v / √(s·t)`,
 * де `b` — радіус отвору, `a` — радіус каналу, `s` — половина типової відстані
 * між отворами, `t` — типова ефективна довжина отвору, тобто стінка плюс
 * півтора радіуса отвору (`t = wall + 1.5·b`).
 *
 * Навіщо це в додатку: вище `fc` отвори перестають бути відкритими кінцями —
 * повітря в них не встигає реагувати, — і нота втрачає аплікатуру. Для нашого
 * каналу 25,2 мм з отворами 10 мм і кроком 40 мм це лежить у районі 800 Гц,
 * тобто **верх нашого діапазону саме там і ламається**.
 *
 * Це оцінка, а не вимірювання: `s` і `t` — типові величини, і результат
 * чутливий до них. Тому функція вимагає їх явно, а не вгадує.
 */
export function cutoffFrequencyHz(options: {
  boreRadiusM: number;
  holeRadiusM: number;
  wallThicknessM: number;
  /** Половина типової відстані між сусідніми отворами, м. */
  halfSpacingM: number;
  speedOfSoundMps?: number;
}): number {
  const { boreRadiusM, holeRadiusM, wallThicknessM, halfSpacingM } = options;
  const speed = options.speedOfSoundMps ?? speedOfSound();
  if (!(boreRadiusM > 0) || !(holeRadiusM > 0) || !(halfSpacingM > 0)) {
    throw new RangeError('Радіуси й відстань мусять бути додатними.');
  }
  if (wallThicknessM < 0) {
    throw new RangeError('Товщина стінки не може бути відʼємною.');
  }
  const effectiveHoleLength = wallThicknessM + 1.5 * holeRadiusM;
  return (0.11 * (holeRadiusM / boreRadiusM) * speed) / Math.sqrt(halfSpacingM * effectiveHoleLength);
}
