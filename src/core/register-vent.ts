/**
 * Register vent geometry for a closed-open cylindrical reed instrument.
 *
 * The instrument this serves has a reed closing one end and an open end, so its air
 * column supports odd-numbered resonances and the second register sits a twelfth above
 * the first. A small hole in the wall, opened by a key under the left thumb, releases
 * pressure at its own position and lets the tube speak the third mode.
 *
 * Two things decide whether a hole behaves as a vent or as an ordinary tone hole:
 * its size relative to the bore, and where it sits along the tube. This module computes
 * both, so the maker can size a hole before drilling rather than after.
 *
 * The formulas come from treating the hole as a Helmholtz neck on the volume of the
 * tube. They are checked against a real clarinet in the tests: a 15 mm bore with a
 * 13 mm effective wall gives 3.03 mm, and a real clarinet register vent is 3.0 mm.
 */

export interface VentGeometry {
  /** Bore diameter, mm. */
  boreDiameterMm: number;
  /** Effective wall thickness at the hole, mm. Include the chimney if there is one. */
  wallThicknessMm: number;
  /** Effective acoustic length from the reed to the open end, mm. */
  effectiveLengthMm: number;
}

export interface VentResult {
  /** Diameter at which the hole behaves as a register vent, mm. */
  diameterMm: number;
  /** The same, as a fraction of the bore diameter. */
  fractionOfBore: number;
  /**
   * Upper bound: past this the hole's own resonance reaches the second mode of the tube
   * and the low register falls apart, mm.
   */
  ceilingDiameterMm: number;
}

export interface VentPosition {
  purpose: string;
  fromReedMm: number;
  fractionOfLength: number;
}

const SPEED_OF_SOUND_MM_PER_S = 343_000;

function assertPositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} мусить бути додатним числом, мм.`);
  }
}

export function ventGeometry(geometry: VentGeometry): VentResult {
  const { boreDiameterMm, wallThicknessMm, effectiveLengthMm } = geometry;
  assertPositive(boreDiameterMm, 'Діаметр каналу');
  assertPositive(wallThicknessMm, 'Товщина стінки');
  assertPositive(effectiveLengthMm, 'Ефективна довжина');

  // b/a = sqrt(pi*h' / (2L)): the hole's resonance matches the tube's fundamental, which
  // is what makes it release pressure instead of acting as a stopped end.
  const fractionOfBore = Math.sqrt((Math.PI * wallThicknessMm) / (2 * effectiveLengthMm));
  const diameterMm = boreDiameterMm * fractionOfBore;

  // Ceiling: where the hole's resonance rises to the tube's second mode, 3c/(4L).
  const ceilingFraction = (3 * Math.PI / 2) * Math.sqrt(wallThicknessMm / effectiveLengthMm);
  const ceilingDiameterMm = boreDiameterMm * ceilingFraction;

  return { diameterMm, fractionOfBore, ceilingDiameterMm };
}

/**
 * Where to put the vent.
 *
 * A third of the length silences the first mode perfectly and leaves the third untouched,
 * which is why a clarinet register key sits there. That is the right choice only when the
 * instrument is played mainly in its lowest register: further up, a vent left at a third
 * pulls the twelfth sharp, and the maker then has to choose between registers.
 */
export function ventPositions(effectiveLengthMm: number): VentPosition[] {
  assertPositive(effectiveLengthMm, 'Ефективна довжина');
  return [
    {
      purpose: 'найнижча нота, третина — класична точка кларнета',
      fromReedMm: effectiveLengthMm / 3,
      fractionOfLength: 1 / 3,
    },
    {
      purpose: 'нижня межа смуги для всього регістру',
      fromReedMm: effectiveLengthMm * 0.2,
      fractionOfLength: 0.2,
    },
    {
      purpose: 'верхня межа смуги для всього регістру',
      fromReedMm: effectiveLengthMm * 0.25,
      fractionOfLength: 0.25,
    },
  ];
}

/**
 * Effective length for a wanted lowest note, so the maker can start from a pitch.
 * Closed-open tube: the fundamental has a quarter wavelength in the tube.
 */
export function effectiveLengthForFrequency(lowestFrequencyHz: number): number {
  assertPositive(lowestFrequencyHz, 'Найнижча частота');
  return SPEED_OF_SOUND_MM_PER_S / (4 * lowestFrequencyHz);
}

/** The second register this geometry produces: a twelfth, not an octave. */
export function secondRegisterFrequency(lowestFrequencyHz: number): number {
  assertPositive(lowestFrequencyHz, 'Найнижча частота');
  return lowestFrequencyHz * 3;
}

/**
 * What an open tone hole at a given distance from the reed does to the pitch.
 *
 * An open hole ends the air column there, so the sounding length becomes that distance
 * and the frequency is c/(4x). This is the plain tone-hole rule, and it is what makes the
 * difference between the two jobs a hole under the thumb can do:
 *
 *   - at L/3 it gives 3.00 times the fundamental, a twelfth;
 *   - at L/2 it gives 2.00 times, an octave.
 *
 * Erik the Flutemaker's bamboo saxes and quenas use the second: their back hole is
 * documented as "high Do", the octave above the all-closed note.
 */
export function toneHoleFrequency(lengthMm: number, holeFromReedMm: number): number {
  assertPositive(lengthMm, 'Ефективна довжина');
  assertPositive(holeFromReedMm, 'Відстань отвору від язичка');
  if (holeFromReedMm >= lengthMm) {
    throw new RangeError('Отвір мусить бути ближче до язичка, ніж відкритий кінець.');
  }
  return SPEED_OF_SOUND_MM_PER_S / (4 * holeFromReedMm);
}

/** The all-closed note: a quarter wavelength in the tube. */
export function tubeFundamentalFrequency(lengthMm: number): number {
  assertPositive(lengthMm, 'Ефективна довжина');
  return SPEED_OF_SOUND_MM_PER_S / (4 * lengthMm);
}

/** Position of a hole that sounds the octave above the all-closed note. */
export function octaveToneHoleFromReedMm(lengthMm: number): number {
  assertPositive(lengthMm, 'Ефективна довжина');
  return lengthMm / 2;
}

/**
 * Octave hole: a large tone hole at half the effective length.
 *
 * This is a different device from the register vent above, and confusing the two is the
 * usual mistake. A vent is small: it releases pressure at a node of the third mode so the
 * tube can speak a twelfth. An octave hole is large: it ends the air column half way
 * along, so the sounding length becomes L/2 and the note rises an octave. Same tube, same
 * position family, opposite means.
 *
 * Owner's decision (2026-12-04): the bansax gets an octave hole under the left thumb. The
 * warning in `docs/BANSAX.md` — "do not drill an octave hole at half length" — is about a
 * SMALL hole, which does perturb the first and third modes equally and gives neither. A
 * large one works by shortening, not by mode selection, which is why the size decides
 * whether this is a good idea at all.
 */
export interface OctaveHoleGeometry extends VentGeometry {
  /** Diameter of the front tone holes, mm, for comparison with the bore. */
  frontHoleDiameterMm?: number;
}

export interface OctaveHoleResult {
  /** Distance from the reed tip to the hole, mm. */
  fromReedMm: number;
  /** Fraction of the effective length. */
  fractionOfLength: number;
  /** Smallest diameter that still vents most of the way, mm. */
  minimumDiameterMm: number;
  /** Diameter past which the hole behaves as a plain open end, mm. */
  fullVentDiameterMm: number;
  /** The same as a fraction of the bore. */
  minimumFractionOfBore: number;
  /** Note this hole produces when the front holes are all closed, Hz. */
  octaveFrequencyHz: number;
  /** True when the front holes are already in the useful size range. */
  frontHolesAreComparable: boolean;
}

export function octaveHoleGeometry(geometry: OctaveHoleGeometry): OctaveHoleResult {
  const { boreDiameterMm, effectiveLengthMm } = geometry;
  assertPositive(boreDiameterMm, 'Діаметр каналу');
  assertPositive(effectiveLengthMm, 'Ефективна довжина');

  // A tone hole starts to behave as an open end when its diameter reaches roughly half the
  // bore; below that it only bends the pitch part of the way, and the note lands between
  // the octave and the twelfth, which is the worst outcome — it looks like it works and
  // is out of tune. Above the bore diameter it cannot vent any more than an open end.
  const minimumFractionOfBore = 0.5;
  const minimumDiameterMm = boreDiameterMm * minimumFractionOfBore;
  const fullVentDiameterMm = boreDiameterMm;

  const frontHoleDiameterMm = geometry.frontHoleDiameterMm;
  const frontHolesAreComparable =
    frontHoleDiameterMm === undefined
      ? false
      : frontHoleDiameterMm >= minimumDiameterMm && frontHoleDiameterMm <= fullVentDiameterMm;

  return {
    fromReedMm: effectiveLengthMm / 2,
    fractionOfLength: 0.5,
    minimumDiameterMm,
    fullVentDiameterMm,
    minimumFractionOfBore,
    octaveFrequencyHz: SPEED_OF_SOUND_MM_PER_S / (4 * (effectiveLengthMm / 2)),
    frontHolesAreComparable,
  };
}

/**
 * Чи можна взагалі відповісти, де свердлити.
 *
 * ## Навіщо це окремо від `ventPositions`
 *
 * `ventPositions` каже **де** отвір, якщо відома ефективна довжина. Але є дві
 * різні основи для цієї довжини, і вони розходяться не на міліметри:
 *
 * | Основа | Основна нота | Отвір (корпус 550 мм) |
 * | :--- | ---: | ---: |
 * | фізична довжина 550 мм | 153.9 Гц | **186 мм** |
 * | виміряні 177.5 Гц | 177.5 Гц | **161 мм** |
 *
 * Різниця 25 мм — чверть тону. Свердлити, поки невідомо, котра основа
 * правильна, означає промахнутися на чверть тону в незворотній дії.
 *
 * ## А що виявилося дрібницею
 *
 * Діаметр каналу: від 22 до 28 мм позиція зсувається на **0.6 мм**. Товщина
 * стінки на позицію не впливає взагалі — лише на силу отвору заданого діаметра.
 * Тобто мірка, яку я просив, для позиції майже не потрібна; потрібна нота.
 */

export interface VentReadiness {
  /** Позиція за фізичною довжиною, мм від мундштука. */
  fromGeometryMm: number;
  /** Позиція за виміряною нотою, мм від мундштука. */
  fromMeasurementMm: number | null;
  /** Розбіжність між ними, мм. Нуль, якщо нота не задана. */
  disagreementMm: number;
  /** Чи можна свердлити за цим набором даних. */
  ready: boolean;
  /** Що зробити перед свердлінням, або що все гаразд. */
  sentence: string;
}

/**
 * Поріг, за яким розбіжність уважається значущою.
 *
 * 10 мм — це приблизно півтону на корпусі такої довжини; менше вже можна
 * покрити діаметром отвору й підстройкою.
 */
export const VENT_DISAGREEMENT_TOLERANCE_MM = 10;

export function ventReadiness(options: {
  physicalLengthMm: number;
  boreRadiusMm: number;
  measuredFundamentalHz?: number;
  temperatureC?: number;
}): VentReadiness {
  const { physicalLengthMm, boreRadiusMm, measuredFundamentalHz } = options;
  assertPositive(physicalLengthMm, 'Фізична довжина');
  assertPositive(boreRadiusMm, 'Радіус каналу');

  const temperatureC = options.temperatureC ?? 20;
  if (!Number.isFinite(temperatureC) || temperatureC <= -273.15) {
    throw new RangeError('Температура мусить бути скінченною й вищою за абсолютний нуль.');
  }
  const speed = 331.3 * Math.sqrt(1 + temperatureC / 273.15);
  const fromGeometryMm = (physicalLengthMm + 0.61 * boreRadiusMm) / 3;

  if (measuredFundamentalHz === undefined) {
    return {
      fromGeometryMm,
      fromMeasurementMm: null,
      disagreementMm: 0,
      ready: false,
      sentence:
        `За фізичною довжиною отвір іде на ${fromGeometryMm.toFixed(0)} мм від мундштука. ` +
        'Спершу виміряйте, яка нота звучить при всіх закритих отворах: від неї позиція може зсунутися на чверть тону.',
    };
  }
  assertPositive(measuredFundamentalHz, 'Виміряна частота');

  const fromMeasurementMm = (speed / (4 * measuredFundamentalHz)) * 1000 / 3;
  const disagreementMm = Math.abs(fromMeasurementMm - fromGeometryMm);
  const ready = disagreementMm <= VENT_DISAGREEMENT_TOLERANCE_MM;

  return {
    fromGeometryMm,
    fromMeasurementMm,
    disagreementMm,
    ready,
    sentence: ready
      ? `Отвір на ${fromMeasurementMm.toFixed(0)} мм: виміряна нота й фізична довжина сходяться в межах ${disagreementMm.toFixed(0)} мм.`
      : `Розбіжність ${disagreementMm.toFixed(0)} мм між виміряною нотою (${fromMeasurementMm.toFixed(0)} мм) ` +
        `і фізичною довжиною (${fromGeometryMm.toFixed(0)} мм). Це більше за півтону — не свердлити, ` +
        'поки не з’ясовано, яка нота звучить насправді.',
  };
}

/**
 * Чи може великий палець закрити отвір, якого вимагає октава.
 *
 * ## Питання, яке виникає одразу після рішення
 *
 * Власник вирішив: октавний отвір під лівий великий палець. Але `octaveHoleGeometry`
 * каже, що отвір, який справді обриває стовп навпіл, мусить бути **порівнянний з
 * діаметром каналу** — від половини бору до повного бору.
 *
 * Для каналу 25 мм це **12.5–25 мм**. А подушечка великого пальця закриває
 * надійно десь до 15 мм, і то якщо палець нічого більше не робить.
 *
 * ## Що з цього випливає
 *
 * Два різні пристрої, і плутати їх не можна:
 *
 * | Отвір | Діаметр | Що дає | Чим керується |
 * | :--- | ---: | :--- | :--- |
 * | малий вентиль | 5–6 мм | дванадцяту | **палець** |
 * | октавний отвір | 12.5–25 мм | октаву | **клавіша з подушкою**, як на саксофоні |
 *
 * Тобто «октавний отвір під великий палець» у буквальному сенсі неможливий: палець
 * не закриє отвір такого розміру. Або палець — і тоді дванадцята, або октава — і
 * тоді потрібна клавіша.
 */

/** Найбільший діаметр, який подушечка великого пальця закриває надійно, мм. */
export const THUMB_COVERABLE_DIAMETER_MM = 15;

export type OctaveHoleControl = 'thumb' | 'key' | 'impossible';

export interface OctaveHoleFeasibility {
  /** Діаметр, потрібний, щоб отвір справді працював октавним, мм. */
  requiredDiameterMm: number;
  /** Чим його можна закривати. */
  control: OctaveHoleControl;
  sentence: string;
}

export function octaveHoleFeasibility(boreDiameterMm: number): OctaveHoleFeasibility {
  assertPositive(boreDiameterMm, 'Діаметр каналу');
  // Нижня межа робочого октавного отвору — половина бору; менше не обриває стовп.
  const requiredDiameterMm = boreDiameterMm * 0.5;

  if (requiredDiameterMm <= THUMB_COVERABLE_DIAMETER_MM) {
    return {
      requiredDiameterMm,
      control: 'thumb',
      sentence:
        `Отвір ${requiredDiameterMm.toFixed(1)} мм — палець закриє. ` +
        'Але перевірте, чи справді отвір такого розміру дає октаву: нижня межа — це оцінка, не гарантія.',
    };
  }
  if (requiredDiameterMm <= 40) {
    return {
      requiredDiameterMm,
      control: 'key',
      sentence:
        `Отвір ${requiredDiameterMm.toFixed(1)} мм палець не закриє (надійно — до ${THUMB_COVERABLE_DIAMETER_MM} мм). ` +
        'Октава потребує клавіші з подушкою, як на саксофоні. Якщо хочете керувати пальцем — ' +
        'лишається малий вентиль на дванадцяту.',
    };
  }
  return {
    requiredDiameterMm,
    control: 'impossible',
    sentence: `Отвір ${requiredDiameterMm.toFixed(1)} мм — це вже не отвір, а розріз труби. Перевірте діаметр каналу.`,
  };
}
