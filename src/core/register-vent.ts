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
