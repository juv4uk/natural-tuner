import type { TuningProfile } from './scale';

/**
 * Drone frequencies for tuning by ear, in the Indian manner.
 *
 * A tanpura drone is not a reference pitch you match; it is a bed you listen against.
 * The two notes that matter are Sa and Pa, with Ma used instead of Pa for ragas where
 * Pa is weak or absent. The intervals are the pure ones: Pa is 3/2 above Sa, Ma is
 * 4/3. Nothing here is equal-tempered, because a drone that beats against its own
 * fifth is not a drone.
 */

export type DroneCompanion = 'pa' | 'ma' | 'none';

/** Map the selector value to a supported companion, defaulting safely to Pa. */
export function droneCompanionFromValue(value: string): DroneCompanion {
  return value === 'ma' || value === 'none' ? value : 'pa';
}

export interface DroneOptions {
  /** Which note sounds above Sa. `pa` is the usual choice. */
  companion?: DroneCompanion;
  /** Add the upper Sa an octave above, as a tanpura's second string does. */
  upperSa?: boolean;
  /** Which octave Sa sits in, relative to the profile's base note. */
  octaveShift?: number;
}

export interface DroneTone {
  /** Sa, Pa, Ma or the upper Sa. */
  role: 'sa' | 'pa' | 'ma' | 'sa-upper';
  frequencyHz: number;
}

const COMPANION_RATIO: Record<'pa' | 'ma', number> = {
  pa: 3 / 2,
  ma: 4 / 3,
};

export function buildDrone(
  profile: TuningProfile,
  options: DroneOptions = {},
): DroneTone[] {
  const companion = options.companion ?? 'pa';
  const octaveShift = options.octaveShift ?? 0;
  const base = profile.tonicFrequencyHz * 2 ** octaveShift;

  if (!Number.isFinite(base) || base <= 0) {
    throw new RangeError('Профіль не має додатної базової частоти для дрону.');
  }

  const tones: DroneTone[] = [{ role: 'sa', frequencyHz: base }];

  if (companion !== 'none') {
    // Prefer the profile's own degree when it carries the same ratio: a raga may
    // place Pa slightly differently in principle, and the drone should follow the
    // profile rather than a number chosen here.
    const wanted = COMPANION_RATIO[companion];
    const target = base * wanted;
    // Take the profile's own note only when it sits where the drone needs it. Matching
    // on the ratio alone is not enough: after an octave shift the profile's note is in
    // the old octave, and using it would silently turn the fifth into a twelfth.
    const fromProfile = profile.notes
      .filter((note) => Math.abs(note.ratio.numerator / note.ratio.denominator - wanted) < 1e-9)
      .map((note) => note.frequencyHz)
      .filter((frequencyHz) => Math.abs(1200 * Math.log2(frequencyHz / target)) < 1)
      .sort((first, second) => Math.abs(first - target) - Math.abs(second - target))[0];
    tones.push({
      role: companion,
      frequencyHz: fromProfile ?? target,
    });
  }

  if (options.upperSa) {
    tones.push({ role: 'sa-upper', frequencyHz: base * 2 });
  }

  return tones;
}
