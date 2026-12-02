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
 * У прототипі приблизно 44 см прямої PE100-труби та 11 см перехідника з
 * мундштуком. Їхня механічна сума (55 см) не є довжиною одного однорідного
 * циліндричного каналу: перехідник має інший переріз і власні граничні умови.
 * Тому L_eff із виміряної частоти не можна порівнювати безпосередньо з 55 см.
 *
 * Тому розрахунок починається з **виміряної** нижньої ноти: з неї виводиться
 * власна L_eff цього екземпляра, і вже від неї рахуються акустичні координати.
 * Їх не можна переносити на PE-корпус лінійкою, доки не виміряно фізичний
 * datum від reed-end до bell-end і не відкалібровано зібраний вузол.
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
 *     ℓ_d ≈ (L_eff − x) + δ  (наближення довжини нижче отвору)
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
  positionFromReedEndM: number;
}): number {
  const { boreRadiusM, holeRadiusM, wallThicknessM, effectiveLengthM, positionFromReedEndM } = options;
  if (boreRadiusM <= 0 || holeRadiusM <= 0) {
    throw new RangeError('Радіуси мусять бути додатними.');
  }
  const hPrime = wallThicknessM + 1.5 * holeRadiusM;
  const holeInertance = hPrime * (boreRadiusM / holeRadiusM) ** 2;
  // L_eff is an acoustic estimate, not the measured physical reed→bell path.
  // Treating L_eff - x as the downstream segment is a first-order approximation only.
  const remainingAcousticLength = Math.max(effectiveLengthM - positionFromReedEndM, 1e-9);
  const belowHole = remainingAcousticLength + openEndCorrection(boreRadiusM);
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
  /** Акустична відстань від reed-end datum, м. */
  acousticDistanceFromReedM: number;
  /** Те саме в міліметрах; не фізична мітка від дзвона. */
  acousticDistanceFromReedMm: number;
}

/**
 * Положення отворів для набору відношень.
 *
 * Коли бічний отвір стає акустичним відкритим кінцем, довжина активного
 * циліндричного сегмента вимірюється від майже закритого reed/mouthpiece datum
 * до центра цього отвору. Для ступеня з відношенням `r = f/f0` ідеалізована
 * координата дорівнює:
 *
 *     x_reed = L_eff / r
 *
 * Це **акустична відстань від reed-end**, а не фізична відстань від відкритого
 * дзвона. Акустична нульова точка біля тростини може не збігатися з фізичним
 * торцем PE100 або стиком мундштука; кінцеві поправки й перехідник мають бути
 * виміряні/калібровані окремо.
 *
 * Перевірка на октаві: `r = 2` дає `x_reed = L_eff / 2`. Для квінти `r=3/2`
 * відстань від reed-end дорівнює `2L_eff/3`; її доповнення до ідеальної
 * акустичної довжини — `L_eff/3` від bell-end. Це дві різні координатні
 * системи, їх не можна підписувати одним полем.
 *
 * Результат — теоретична акустична координата для планування досліду, не
 * свердлильний шаблон. Для фізичної мітки від дзвона потрібна окремо виміряна
 * відстань між reed datum і дзвоном та перевірена поправка зібраного вузла.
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
    // Відношення 1/1 — це базова частота повної труби з усіма закритими отворами, труба
    // працює на всю довжину. Свердлити там нічого, тому такий ступінь не стає
    // отвором, а лишається підписом на корпусі.
    .filter((entry) => entry.numerator / entry.denominator > 1 + 1e-12)
    .map((entry) => {
      if (entry.numerator <= 0 || entry.denominator <= 0) {
        throw new RangeError(`Відношення ${entry.label} мусить бути додатним.`);
      }
      const ratio = entry.numerator / entry.denominator;
      let acousticDistanceFromReedM = effectiveLengthM / ratio;
      if (geometry) {
        // Δℓ залежить від положення, а положення — від Δℓ. Кілька наближень
        // сходяться швидко; без цього отвір стоїть на 30 мм не там, де треба.
        for (let pass = 0; pass < 8; pass += 1) {
          const correction = holeEndCorrection({
            boreRadiusM: geometry.boreRadiusM,
            holeRadiusM: geometry.holeDiameterM / 2,
            wallThicknessM: geometry.wallThicknessM,
            effectiveLengthM,
            positionFromReedEndM: acousticDistanceFromReedM,
          });
          acousticDistanceFromReedM = effectiveLengthM / ratio - correction;
        }
      }
      return {
        label: entry.label,
        ratio: { numerator: entry.numerator, denominator: entry.denominator },
        frequencyHz: fundamentalHz * ratio,
        acousticDistanceFromReedM,
        acousticDistanceFromReedMm: acousticDistanceFromReedM * 1000,
      };
    })
    .sort((a, b) => a.acousticDistanceFromReedM - b.acousticDistanceFromReedM);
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
