import type { TuningNote, TuningProfile } from './scale';

/**
 * Only Indian Sa-based profiles have a movable tonic. A named Western note
 * (for example C4 in C major or A3 in A minor) is an absolute pitch, not a Sa
 * placeholder, and must not move when an Indian instrument's Sa is captured.
 */
export function isMovableSaProfile(profile: Pick<TuningProfile, 'id'>): boolean {
  return profile.id.startsWith('raga-') || profile.id.startsWith('indian-');
}

/**
 * Tune a profile to a Sa that was measured on the actual instrument.
 *
 * Indian tuning is relative to a movable Sa, and a real flute's Sa does not sit on a
 * rational grid. The profile format stores `anchor` as an exact fraction, which cannot
 * express "whatever this instrument happens to sound" — so this function does not
 * touch the fractions at all. It keeps every ratio exactly as written and moves the
 * whole profile so that its base note lands on the measured frequency.
 *
 * What that means in practice: the intervals stay true to the profile, and the absolute
 * pitches follow the instrument. Nothing is rounded to make the anchor look tidy.
 */
export function retuneProfileToBase(
  profile: TuningProfile,
  baseFrequencyHz: number,
): TuningProfile {
  if (!Number.isFinite(baseFrequencyHz) || baseFrequencyHz <= 0) {
    throw new RangeError('Виміряна базова частота мусить бути додатним числом.');
  }
  if (!Number.isFinite(profile.tonicFrequencyHz) || profile.tonicFrequencyHz <= 0) {
    throw new RangeError('Профіль не має додатної базової частоти.');
  }

  const factor = baseFrequencyHz / profile.tonicFrequencyHz;

  const notes: TuningNote[] = profile.notes.map((note) => ({
    ...note,
    frequencyHz: note.frequencyHz * factor,
  }));

  return {
    ...profile,
    tonicFrequencyHz: baseFrequencyHz,
    notes,
  };
}

/** How far a measured base sits from the profile's own base, in cents. */
export function baseOffsetCents(profile: TuningProfile, baseFrequencyHz: number): number {
  if (!Number.isFinite(baseFrequencyHz) || baseFrequencyHz <= 0) {
    throw new RangeError('Виміряна базова частота мусить бути додатним числом.');
  }
  return 1200 * Math.log2(baseFrequencyHz / profile.tonicFrequencyHz);
}
