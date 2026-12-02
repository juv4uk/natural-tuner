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
 * Положення отворів у цій моделі — **акустичні координати від ідеалізованої
 * закритої межі** (reed/closed reference), а не готові фізичні мітки для
 * свердління. Рівні проміжки дають нерівні інтервали — це прямий наслідок
 * чвертьхвильової моделі.
 *
 * ## Чому вхід — виміряна нота, а не фізична довжина
 *
 * Фізичні 55 см корпуса й акустичні 48,4 см — різні числа: мундштук, тростина,
 * перехідник і кінцева поправка зсувають ефективну довжину. Прирівняти одне до
 * одного означало б порахувати отвори для інструмента, якого немає.
 *
 * Розрахунок починається з **виміряної** нижньої ноти: з неї виводиться
 * еквівалентна акустична довжина L_eff. Координати отворів залишаються в цій
 * акустичній системі. Перенесення їх на фізичну трубу потребує окремого
 * виміряного датуму та емпіричної перевірки на знімній пілотній втулці.
 *
 * ## Межа
 *
 * Це не креслення й не шаблон свердління. Модель не знає фактичної геометрії
 * переходу мундштук/адаптер, акустичного датуму, діаметра отворів, товщини
 * стінки, cutoff, взаємодії отворів і гнучкості тростини. Не переносити
 * акустичні міліметри на основний корпус без окремої калібрації.
 */

/** Швидкість звуку в повітрі за заданої температури, м/с. */
export function speedOfSound(temperatureC = 20): number {
  // c ≈ 331.3 · sqrt(1 + T/273.15) — стандартне наближення для ідеального газу.
  return 331.3 * Math.sqrt(1 + temperatureC / 273.15);
}

/**
 * Ефективна довжина чвертьхвильового резонатора для заданої нижньої ноти.
 *
 * `L_eff = c / (4f)`. Це еквівалентна акустична довжина чвертьхвильової
 * моделі, а не фізично виміряна довжина каналу. Якщо вона суперечить фізичним
 * вимірам (зокрема виявляється коротшою за простий закритий канал), це сигнал
 * невідповідності моделі й інструмента, а не підстава «підганяти» корпус.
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
 *     ℓ_d ≈ (L_eff − x) + δ  (модельний залишок до відкритого кінця)
 *     Δℓ = ℓ_d·ℓ_h/(ℓ_d + ℓ_h)
 *
 * **Межа моделі:** у вихідній формулі Benade величина D — фізична довжина
 * стінки каналу від відкритого отвору до дзвона. Тут замість неї використано
 * акустичний залишок L_eff − x як прототипну апроксимацію. Без фізичного
 * датуму ця поправка не є перевіреним фізичним прогнозом позиції отвору.
 *
 * Спрощена форма `Δℓ ≈ ℓ_h` дає для нашого корпуса 69 мм замість 35–56 мм —
 * тому модель зберігає повну форму, але її вихід усе одно потребує калібрації.
 */
export function holeEndCorrection(options: {
  boreRadiusM: number;
  holeRadiusM: number;
  wallThicknessM: number;
  effectiveLengthM: number;
  positionFromClosedReferenceM: number;
}): number {
  const { boreRadiusM, holeRadiusM, wallThicknessM, effectiveLengthM, positionFromClosedReferenceM } = options;
  if (boreRadiusM <= 0 || holeRadiusM <= 0) {
    throw new RangeError('Радіуси мусять бути додатними.');
  }
  const hPrime = wallThicknessM + 1.5 * holeRadiusM;
  const holeInertance = hPrime * (boreRadiusM / holeRadiusM) ** 2;
  const modelledRemainingAcousticLength = Math.max(
    effectiveLengthM - positionFromClosedReferenceM,
    1e-9,
  ) + openEndCorrection(boreRadiusM);
  return (modelledRemainingAcousticLength * holeInertance)
    / (modelledRemainingAcousticLength + holeInertance);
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
  /** Акустична координата від ідеалізованої закритої межі, м; не фізична мітка. */
  acousticDistanceFromClosedReferenceM: number;
  /** Те саме в міліметрах; не використовувати напряму як відстань для свердління. */
  acousticDistanceFromClosedReferenceMm: number;
}

/**
 * Акустичні координати отворів для набору відношень.
 *
 * Початок координат — ідеалізована закрита межа резонатора (reed/closed
 * reference). Для ступеня r:
 *
 *     x_closed = L_eff / r
 *
 * Це акустична координата моделі, не фізична відстань від кінчика тростини чи
 * механічного краю мундштука. Перенесення на корпус вимагає окремого виміру
 * фізичного датуму та емпіричної калібрації.
 *
 * Координата від протилежного, відкритого кінця того самого ідеалізованого
 * відрізка:
 *
 *     x_open = L_eff · (1 − 1/r) = L_eff − x_closed
 *
 * Це не інша фізика, а та сама точка з іншим нулем лінійки. На октаві обидві
 * координати дорівнюють L_eff/2; для квінти це відповідно 2L_eff/3 і L_eff/3.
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
    // 1/1 — це основний тон повної труби із закритими отворами.
    // Окремий отвір для нього не потрібен.
    .filter((entry) => entry.numerator / entry.denominator > 1 + 1e-12)
    .map((entry) => {
      if (entry.numerator <= 0 || entry.denominator <= 0) {
        throw new RangeError(`Відношення ${entry.label} мусить бути додатним.`);
      }
      const ratio = entry.numerator / entry.denominator;
      let acousticDistanceFromClosedReferenceM = effectiveLengthM / ratio;
      if (geometry) {
        // Δℓ залежить від положення, а положення — від Δℓ. Кілька наближень
        // сходяться швидко; без цього отвір стоїть на 30 мм не там, де треба.
        for (let pass = 0; pass < 8; pass += 1) {
          const correction = holeEndCorrection({
            boreRadiusM: geometry.boreRadiusM,
            holeRadiusM: geometry.holeDiameterM / 2,
            wallThicknessM: geometry.wallThicknessM,
            effectiveLengthM,
            positionFromClosedReferenceM: acousticDistanceFromClosedReferenceM,
          });
          acousticDistanceFromClosedReferenceM = effectiveLengthM / ratio - correction;
        }
      }
      return {
        label: entry.label,
        ratio: { numerator: entry.numerator, denominator: entry.denominator },
        frequencyHz: fundamentalHz * ratio,
        acousticDistanceFromClosedReferenceM,
        acousticDistanceFromClosedReferenceMm: acousticDistanceFromClosedReferenceM * 1000,
      };
    })
    .sort((a, b) => a.acousticDistanceFromClosedReferenceM - b.acousticDistanceFromClosedReferenceM);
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
