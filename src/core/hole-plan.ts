import { cutoffFrequencyHz, speedOfSound } from './bore';

/**
 * Скільки отворів і якого діаметра треба, щоб керувати висотою до заданої ноти.
 *
 * ## Питання, на яке це відповідає
 *
 * Дослідження акустики дало неприємне число: відсікання нашої драбини отворів —
 * **858–1020 Гц**, а п'ята гармоніка на корпусі 48.3 см сідає на 874 Гц, тобто
 * **вище** нього. Вище відсікання отвори перестають керувати висотою: нота є, а
 * пальці на неї не впливають.
 *
 * Це не лікується заднім отвором. Лікується **кроком між передніми отворами**:
 * відсікання росте, коли отвори стоять ближче. А ближче вони стоять тоді, коли
 * їх більше на ту саму октаву.
 *
 * ## Чому це не «просто зробити отвори більшими»
 *
 * Діаметр теж входить у формулу, але слабше: відсікання пропорційне `a/b` і
 * обернено пропорційне `√(s·ℓ_h)`, де `ℓ_h = t + 1.5a`. Тобто подвоєння
 * діаметра дає приблизно 1.4×, а подвоєння кількості отворів — теж приблизно
 * 1.4× (крок удвічі менший). Але діаметр упирається в канал: отвір не може бути
 * ширшим за нього.
 *
 * Тому чесна відповідь — комбінація, і її треба показати числами, а не порадою.
 */

export interface HolePlanInput {
  /** Найвища нота, якою треба керувати, Гц. */
  topTargetHz: number;
  /** Фізична довжина корпуса, м. */
  physicalLengthM: number;
  boreRadiusM: number;
  holeRadiusM: number;
  wallThicknessM: number;
  /** Скільки ступенів на октаву в поточному профілі. */
  degreesPerOctave: number;
  speedOfSoundMps?: number;
}

export interface HolePlan {
  /** Відсікання при поточному кроці, Гц. */
  currentCutoffHz: number;
  /** Поточний середній крок між отворами, мм. */
  currentSpacingMm: number;
  /** Крок, потрібний для цільового відсікання, мм. */
  requiredSpacingMm: number;
  /** Скільки отворів на октаву дало б такий крок. */
  requiredDegreesPerOctave: number;
  /** Чи поточна драбина взагалі керує цільовою нотою. */
  controlsTarget: boolean;
  verdict: 'ok' | 'more-holes' | 'impossible';
  sentence: string;
}

/**
 * Середній крок між отворами для рівномірно розподіленої драбини.
 *
 * Це наближення: у чистому строї проміжки нерівні, і найвужчий вирішує для
 * верхніх нот. Тому результат — оцінка «чи вистачить», а не креслення.
 */
export function averageSpacingM(
  physicalLengthM: number,
  degreesPerOctave: number,
): number {
  if (!(physicalLengthM > 0)) throw new RangeError('Довжина мусить бути додатною.');
  if (!Number.isInteger(degreesPerOctave) || degreesPerOctave < 1) {
    throw new RangeError('Кількість ступенів на октаву мусить бути додатним цілим.');
  }
  // Отвори займають приблизно половину довжини труби: решта — відкритий
  // кінець і ділянка під мундштуком.
  return physicalLengthM * 0.5 / degreesPerOctave;
}

export function planHoles(input: HolePlanInput): HolePlan {
  const {
    topTargetHz,
    physicalLengthM,
    boreRadiusM,
    holeRadiusM,
    wallThicknessM,
    degreesPerOctave,
  } = input;
  const speed = input.speedOfSoundMps ?? speedOfSound();

  if (!(topTargetHz > 0)) throw new RangeError('Цільова нота мусить бути додатною.');

  const currentSpacingM = averageSpacingM(physicalLengthM, degreesPerOctave);
  const currentCutoffHz = cutoffFrequencyHz({
    boreRadiusM,
    holeRadiusM,
    wallThicknessM,
    halfSpacingM: currentSpacingM / 2,
    speedOfSoundMps: speed,
  });

  // Обертаємо формулу відсікання: потрібний півкрок із цільової частоти.
  const effectiveHoleLength = wallThicknessM + 1.5 * holeRadiusM;
  const coefficient = 0.11 * (holeRadiusM / boreRadiusM) * speed;
  const requiredHalfSpacingM = (coefficient / topTargetHz) ** 2 / effectiveHoleLength;
  const requiredSpacingM = requiredHalfSpacingM * 2;

  const requiredDegreesPerOctave = Math.ceil((physicalLengthM * 0.5) / requiredSpacingM);
  const controlsTarget = currentCutoffHz >= topTargetHz;

  // Отвір не може бути ширшим за канал — це межа, за якою порада «збільш
  // діаметр» стає фізично неможливою.
  const maxHoleRadiusM = boreRadiusM;
  const maxCutoffHz = cutoffFrequencyHz({
    boreRadiusM,
    holeRadiusM: maxHoleRadiusM,
    wallThicknessM,
    halfSpacingM: currentSpacingM / 2,
    speedOfSoundMps: speed,
  });

  if (controlsTarget) {
    return {
      currentCutoffHz,
      currentSpacingMm: currentSpacingM * 1000,
      requiredSpacingMm: requiredSpacingM * 1000,
      requiredDegreesPerOctave,
      controlsTarget,
      verdict: 'ok',
      sentence:
        `Відсікання ${currentCutoffHz.toFixed(0)} Гц вище за цільові ${topTargetHz.toFixed(0)} Гц — ` +
        'отвори керують висотою до цієї ноти.',
    };
  }

  if (requiredDegreesPerOctave > degreesPerOctave * 2 || requiredSpacingM <= 0) {
    return {
      currentCutoffHz,
      currentSpacingMm: currentSpacingM * 1000,
      requiredSpacingMm: requiredSpacingM * 1000,
      requiredDegreesPerOctave,
      controlsTarget,
      verdict: 'impossible',
      sentence:
        `Відсікання ${currentCutoffHz.toFixed(0)} Гц нижче за цільові ${topTargetHz.toFixed(0)} Гц, ` +
        `а крок для них — ${(requiredSpacingM * 1000).toFixed(1)} мм, тобто ${requiredDegreesPerOctave} отворів на октаву. ` +
        'Це вже не отвори, а клапани: стільки пальців не буває.',
    };
  }

  const diameterHelp = maxCutoffHz >= topTargetHz
    ? ` Розширення отворів до ${(maxHoleRadiusM * 2000).toFixed(0)} мм дало б ${maxCutoffHz.toFixed(0)} Гц — цього достатньо.`
    : ` Навіть отвори в повний канал (${(maxHoleRadiusM * 2000).toFixed(0)} мм) дали б лише ${maxCutoffHz.toFixed(0)} Гц — діаметром ціль не взяти.`;

  return {
    currentCutoffHz,
    currentSpacingMm: currentSpacingM * 1000,
    requiredSpacingMm: requiredSpacingM * 1000,
    requiredDegreesPerOctave,
    controlsTarget,
    verdict: 'more-holes',
    sentence:
      `Відсікання ${currentCutoffHz.toFixed(0)} Гц нижче за цільові ${topTargetHz.toFixed(0)} Гц. ` +
      `Потрібен крок ${(requiredSpacingM * 1000).toFixed(1)} мм замість ${(currentSpacingM * 1000).toFixed(1)} мм — ` +
      `тобто ${requiredDegreesPerOctave} отворів на октаву замість ${degreesPerOctave}.${diameterHelp}`,
  };
}
