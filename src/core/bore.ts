/**
 * Геометрія циліндричного тростинного корпуса.
 *
 * Розрахунок нижче — перше наближення для одного відкритого бокового отвору
 * в циліндричному каналі. Воно не моделює кілька відкритих отворів, cutoff,
 * взаємодію з тростиною, перехідник чи форму мундштука. Вихідні координати
 * потрібні для планування знімного пілотного тесту, а не для негайного свердління.
 */

/** Швидкість звуку в повітрі за заданої температури, м/с. */
export function speedOfSound(temperatureC = 20): number {
  if (!Number.isFinite(temperatureC) || temperatureC <= -273.15) {
    throw new RangeError('Температура має бути скінченною та вищою за абсолютний нуль.');
  }
  // Наближення для сухого повітря за помірних температур.
  return 331.3 * Math.sqrt(1 + temperatureC / 273.15);
}

/** Ефективна чвертьхвильова довжина, виведена з виміряної нижньої частоти. */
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

/** Нижня частота для заданої ефективної чвертьхвильової довжини. */
export function fundamentalFromEffectiveLength(
  effectiveLengthM: number,
  speedOfSoundMps = speedOfSound(),
): number {
  if (!Number.isFinite(effectiveLengthM) || effectiveLengthM <= 0) {
    throw new RangeError('Ефективна довжина мусить бути додатною.');
  }
  if (!Number.isFinite(speedOfSoundMps) || speedOfSoundMps <= 0) {
    throw new RangeError('Швидкість звуку мусить бути додатною.');
  }
  return speedOfSoundMps / (4 * effectiveLengthM);
}

/** Радіаційна поправка відкритого торця: δ ≈ 0,6133a. */
export function openEndCorrection(boreRadiusM: number, flanged = false): number {
  if (!Number.isFinite(boreRadiusM) || boreRadiusM <= 0) {
    throw new RangeError('Радіус каналу мусить бути додатним.');
  }
  return (flanged ? 0.8216 : 0.6133) * boreRadiusM;
}

export interface BoreGeometry {
  /** Радіус основного каналу, м. */
  boreRadiusM: number;
  /** Діаметр бокового отвору, м. */
  holeDiameterM: number;
  /** Фізична товщина стінки/димаря, м. */
  wallThicknessM: number;
  /** Фізичний шлях по осі від площини збудження біля тростини до відкритого торця, м. */
  physicalBoreLengthM: number;
}

export interface HoleRatio {
  label: string;
  numerator: number;
  denominator: number;
}

export interface HolePositionOptions {
  /** Виміряна нижня частота при всіх бокових отворах, герметично закритих, Hz. */
  fundamentalHz: number;
  /** Відношення цільової частоти до нижньої частоти. */
  ratios: ReadonlyArray<HoleRatio>;
  /** Фізична геометрія реального екземпляра. */
  geometry: BoreGeometry;
  /** Швидкість звуку в повітрі, м/с. */
  speedOfSoundMps?: number;
}

export interface HolePosition {
  label: string;
  ratio: { numerator: number; denominator: number };
  frequencyHz: number;
  /** Цільова ефективна довжина, отримана з виміряного f₀ та відношення, м. */
  targetEffectiveLengthM: number;
  /** Різниця фізичної довжини каналу та цільової ефективної довжини, м. */
  requiredLengthReductionM: number;
  /** Ідеальна координата без поправок за умови L_eff = L_phys, м. */
  idealFromOpenEndM: number;
  /** Те саме, мм. */
  idealFromOpenEndMm: number;
  /** Координата центра отвору за одиночною моделлю Hoekje/Benade, м. */
  fromOpenEndM: number;
  /** Те саме, мм. */
  fromOpenEndMm: number;
}

/**
 * Зменшення ефективної довжини одним відкритим отвором у циліндричному
 * каналі за Hoekje (1995), Eq. (3), що підсумовує поправку Benade:
 *
 *   C_s = t_e / ((b/a)^2 + t_e/D)
 *   R   = D - C_s
 *
 * D — фізична відстань від центра отвору до відкритого торця; a і b —
 * радіуси bore та отвору; t_e ≈ t + 1.5b. End correction основного
 * відкритого торця тут не додається: вона перевіряє baseline effective length
 * і не повинна вдруге зміщувати координату D.
 */
export function singleHoleLengthReduction(options: {
  boreRadiusM: number;
  holeRadiusM: number;
  wallThicknessM: number;
  downstreamLengthM: number;
}): number {
  const { boreRadiusM, holeRadiusM, wallThicknessM, downstreamLengthM } = options;
  if (![boreRadiusM, holeRadiusM, wallThicknessM, downstreamLengthM].every(Number.isFinite)) {
    throw new TypeError('Геометричні параметри отвору мають бути скінченними.');
  }
  if (boreRadiusM <= 0 || holeRadiusM <= 0 ||
      wallThicknessM < 0 || downstreamLengthM < 0) {
    throw new RangeError('Радіуси мають бути додатними; товщина й downstream length — невід’ємними.');
  }
  if (holeRadiusM > boreRadiusM) {
    throw new RangeError('Радіус бокового отвору не може перевищувати радіус основного каналу.');
  }
  if (downstreamLengthM === 0) return 0;

  const areaRatio = (holeRadiusM / boreRadiusM) ** 2;
  const effectiveHoleLength = wallThicknessM + 1.5 * holeRadiusM;
  const correction = effectiveHoleLength /
    (areaRatio + effectiveHoleLength / downstreamLengthM);
  const reduction = downstreamLengthM - correction;

  if (!Number.isFinite(reduction) || reduction < 0) {
    throw new RangeError('Не вдалося обчислити додатне зменшення довжини для цього отвору.');
  }
  return reduction;
}

/**
 * Перше наближення положення одного відкритого бокового отвору.
 *
 * Базова ефективна довжина походить із виміряної частоти f₀. Для цільового
 * відношення r цільова довжина дорівнює L_eff/r. Hoekje Eq. (3) описує
 * ефективний канал із відкритим отвором як L_phys - D + C_s(D), тому:
 *
 *   K = L_phys - L_eff/r = D - C_s(D)
 *   alpha = (b/a)^2, t_e = t + 1.5b
 *   D = (K + sqrt(K² + 4K t_e/alpha))/2
 *
 * Це низькочастотна модель одного отвору, не готова аплікатура: решта
 * відкритих отворів, cutoff, переходи bore та нелінійна тростина змінять
 * результат. Координати перевіряй лише на знімному герметичному пілотному
 * вузлі. Ідеальна координата L_phys(1 - 1/r) показується окремо для порівняння
 * й означає спеціальний випадок L_eff = L_phys без жодних поправок.
 */
export function firstOpenHolePositions(options: HolePositionOptions): HolePosition[] {
  const {
    fundamentalHz,
    ratios,
    geometry,
    speedOfSoundMps = speedOfSound(),
  } = options;

  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0) {
    throw new RangeError('Нижня нота мусить бути додатною скінченною частотою.');
  }
  if (!Number.isFinite(speedOfSoundMps) || speedOfSoundMps <= 0) {
    throw new RangeError('Швидкість звуку мусить бути додатною.');
  }

  const {
    boreRadiusM,
    holeDiameterM,
    wallThicknessM,
    physicalBoreLengthM,
  } = geometry;

  if (![boreRadiusM, holeDiameterM, wallThicknessM, physicalBoreLengthM].every(Number.isFinite)) {
    throw new TypeError('Усі геометричні параметри мають бути скінченними.');
  }
  if (boreRadiusM <= 0 || holeDiameterM <= 0 ||
      wallThicknessM <= 0 || physicalBoreLengthM <= 0) {
    throw new RangeError('Розміри каналу, отвору, стінки та фізична довжина мають бути додатними.');
  }
  if (holeDiameterM / 2 > boreRadiusM) {
    throw new RangeError('Діаметр бокового отвору не може перевищувати діаметр bore.');
  }

  const effectiveLengthM = effectiveLengthFromFundamental(fundamentalHz, speedOfSoundMps);
  const endCorrection = openEndCorrection(boreRadiusM);
  const minimumExpectedEffectiveLengthM = physicalBoreLengthM + endCorrection;
  // The closed-cylinder baseline must include its open-end radiation correction.
  // That correction is used only for this consistency check, not again in D.
  if (effectiveLengthM + 0.005 < minimumExpectedEffectiveLengthM) {
    throw new RangeError(
      `Фізична довжина (${(physicalBoreLengthM * 1000).toFixed(1)} мм) несумісна з виміряною ефективною довжиною (${(effectiveLengthM * 1000).toFixed(1)} мм) для моделі закритого циліндра; повторно виміряйте канал від площини тростини до відкритого торця.`,
    );
  }

  const holeRadiusM = holeDiameterM / 2;
  const effectiveHoleLength = wallThicknessM + 1.5 * holeRadiusM;
  const areaRatio = (holeRadiusM / boreRadiusM) ** 2;

  return ratios
    .map((entry) => {
      if (!Number.isFinite(entry.numerator) || !Number.isFinite(entry.denominator) ||
          entry.numerator <= 0 || entry.denominator <= 0) {
        throw new RangeError(`Відношення ${entry.label} мусить мати додатні чисельник і знаменник.`);
      }
      const ratio = entry.numerator / entry.denominator;
      if (ratio < 1 - 1e-12) {
        throw new RangeError(`Ступінь ${entry.label} нижче базової ноти; отвори для нього не розраховуються.`);
      }
      if (Math.abs(ratio - 1) <= 1e-12) return null;

      const targetFrequencyHz = fundamentalHz * ratio;
      const targetEffectiveLengthM = effectiveLengthM / ratio;
      const requiredLengthReductionM = physicalBoreLengthM - targetEffectiveLengthM;
      if (requiredLengthReductionM <= 0) {
        throw new RangeError(
          `Для ${entry.label} цільова ефективна довжина (${(targetEffectiveLengthM * 1000).toFixed(1)} мм) не коротша за фізичний канал (${(physicalBoreLengthM * 1000).toFixed(1)} мм); фізичної координати відкритого отвору немає.`,
        );
      }

      const discriminant = requiredLengthReductionM ** 2 +
        4 * requiredLengthReductionM * effectiveHoleLength / areaRatio;
      const fromOpenEndM = (requiredLengthReductionM + Math.sqrt(discriminant)) / 2;
      const idealFromOpenEndM = physicalBoreLengthM * (1 - 1 / ratio);

      if (!Number.isFinite(fromOpenEndM) || fromOpenEndM <= 0) {
        throw new RangeError(
          `Для ${entry.label} одинарний отвір мусив би лежати за межами відкритого торця; ця геометрія не дає такого кроку.`,
        );
      }
      if (fromOpenEndM >= physicalBoreLengthM) {
        throw new RangeError(
          `Розрахована позиція ${entry.label} виходить за межі фізичного каналу (${(fromOpenEndM * 1000).toFixed(1)} мм від торця).`,
        );
      }

      const achievedReductionM = singleHoleLengthReduction({
        boreRadiusM,
        holeRadiusM,
        wallThicknessM,
        downstreamLengthM: fromOpenEndM,
      });
      if (Math.abs(achievedReductionM - requiredLengthReductionM) > 1e-8) {
        throw new RangeError(`Не вдалося узгодити поправку Benade для ${entry.label}.`);
      }

      return {
        label: entry.label,
        ratio: { numerator: entry.numerator, denominator: entry.denominator },
        frequencyHz: targetFrequencyHz,
        targetEffectiveLengthM,
        requiredLengthReductionM,
        idealFromOpenEndM,
        idealFromOpenEndMm: idealFromOpenEndM * 1000,
        fromOpenEndM,
        fromOpenEndMm: fromOpenEndM * 1000,
      };
    })
    .filter((item): item is HolePosition => item !== null)
    .sort((a, b) => a.fromOpenEndM - b.fromOpenEndM);
}

/** Дванадцять ступенів у 5-limit — довідковий набір, не універсальна рага. */
export const TWELVE_DEGREE_5_LIMIT: ReadonlyArray<HoleRatio> = [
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
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError('Частота гармоніки мусить бути додатною скінченною.');
  }
  if (!Number.isFinite(speedOfSoundMps) || speedOfSoundMps <= 0) {
    throw new RangeError('Швидкість звуку мусить бути додатною.');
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
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError('Виміряна частота мусить бути додатною скінченною.');
  }
  const base = fundamentalFromEffectiveLength(effectiveLengthM, speedOfSoundMps);
  // Шукаємо до найближчої непарної гармоніки (і на дві далі), а не лише до 9-ї:
  // інакше точна 11-та гармоніка звітує як «9-та, 347 ¢».
  const target = frequencyHz / base;
  const limit = Math.min(999, Math.max(9, Math.ceil(target) + 2));
  let best = { partial: 1, centsOff: Number.POSITIVE_INFINITY };
  for (let partial = 1; partial <= limit; partial += 2) {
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
  if (!(wallThicknessM >= 0)) {
    throw new RangeError('Товщина стінки не може бути відʼємною.');
  }
  if (!Number.isFinite(speed) || speed <= 0) {
    throw new RangeError('Швидкість звуку мусить бути додатною.');
  }
  const effectiveHoleLength = wallThicknessM + 1.5 * holeRadiusM;
  return (0.11 * (holeRadiusM / boreRadiusM) * speed) / Math.sqrt(halfSpacingM * effectiveHoleLength);
}

export type LengthVerdict = 'plausible' | 'suspicious' | 'impossible';

export interface LengthCheck {
  /** Наскільки акустична довжина більша за фізичну, мм. Додатна — норма. */
  deltaMm: number;
  verdict: LengthVerdict;
  /** Чому саме такий вердикт, одним реченням. */
  reason: string;
}

/**
 * Чи узгоджуються виміряна нота й фізична довжина труби.
 *
 * У закритого циліндра поправки **тільки подовжують** акустичний шлях: відкритий
 * торець додає близько 0,61 радіуса, об'єм мундштука — ще кілька міліметрів.
 * Тому `L_eff` мусить бути більшою за фізичну довжину.
 *
 * Якщо вона **коротша** — щось не те, і це не похибка округлення:
 * або виміряна нота не є основним тоном повної труби, або фізичні 44+11 см не є
 * акустичним шляхом, або канал не поводиться як простий циліндр. Знати це
 * важливо **до** першого отвору, а не після.
 */
export function checkLengthConsistency(
  effectiveLengthM: number,
  physicalLengthM: number,
): LengthCheck {
  if (!Number.isFinite(physicalLengthM) || physicalLengthM <= 0) {
    throw new RangeError('Фізична довжина мусить бути додатною.');
  }
  if (!Number.isFinite(effectiveLengthM) || effectiveLengthM <= 0) {
    throw new RangeError('Ефективна довжина мусить бути додатною.');
  }

  const deltaMm = (effectiveLengthM - physicalLengthM) * 1000;

  if (deltaMm < 0) {
    return {
      deltaMm,
      verdict: 'impossible',
      reason:
        `Акустична довжина на ${Math.abs(deltaMm).toFixed(1)} мм коротша за фізичну, ` +
        'а поправки можуть тільки подовжувати. Перевірте аплікатуру виміру й те, ' +
        'що саме названо довжиною труби.',
    };
  }
  if (deltaMm > physicalLengthM * 1000 * 0.25) {
    return {
      deltaMm,
      verdict: 'suspicious',
      reason:
        `Поправка ${deltaMm.toFixed(1)} мм — понад чверть труби. Для циліндра це ` +
        'забагато: ймовірно, виміряна нота нижча за основний тон труби.',
    };
  }
  return {
    deltaMm,
    verdict: 'plausible',
    reason: `Поправка ${deltaMm.toFixed(1)} мм — у межах, які дають відкритий торець і об'єм мундштука.`,
  };
}
