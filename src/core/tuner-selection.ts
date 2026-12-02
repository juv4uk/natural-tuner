import type { TuningNote, TuningProfile } from './scale';

/**
 * Notes shown in routine controls.
 *
 * Most profiles mark duplicate or competing readings as alternatives. Those
 * alternatives remain in the source data, but are hidden from everyday pitch
 * selection. The 22-shruti reconstruction is different: its additional
 * positions are the subject of the profile, so keep the complete set visible.
 */
export function selectableNotes(profile: TuningProfile): TuningNote[] {
  if (profile.id === 'indian-22-shruti') return profile.notes;

  const primary = profile.notes.filter((note) => !note.isAlternative);
  return primary.length > 0 ? primary : profile.notes;
}
