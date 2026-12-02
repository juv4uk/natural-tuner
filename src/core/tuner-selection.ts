import type { TuningNote, TuningProfile } from './scale';

/**
 * Notes exposed to the everyday tuner, interval and chord controls.
 *
 * In ordinary profiles, `isAlternative` marks a competing intonation for an
 * already represented degree, so the main UI offers the primary reading.
 * The 22-shruti reconstruction is different: its additional positions are the
 * subject of the profile, not optional duplicates. Keep the complete research
 * set selectable (including both documented readings of the disputed position).
 */
export function selectableNotes(profile: TuningProfile): TuningNote[] {
  if (profile.id === 'indian-22-shruti') return profile.notes;

  const primary = profile.notes.filter((note) => !note.isAlternative);
  return primary.length > 0 ? primary : profile.notes;
}
