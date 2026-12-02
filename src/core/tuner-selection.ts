import type { TuningNote, TuningProfile } from './scale';

/**
 * Notes exposed to the everyday tuner, interval and chord controls.
 *
 * In ordinary profiles, an alternative is a competing intonation for a degree
 * that already has a primary reading. It remains in the source profile, but is
 * hidden from routine selectors to keep chromatic and raga workflows readable.
 *
 * The 22-shruti reconstruction is the exception: every recorded position,
 * including disputed readings, is part of the research data and stays selectable.
 */
export function selectableNotes(profile: TuningProfile): TuningNote[] {
  if (profile.id === 'indian-22-shruti') return profile.notes;

  const primary = profile.notes.filter((note) => !note.isAlternative);
  return primary.length > 0 ? primary : profile.notes;
}
