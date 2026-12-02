import type { RationalRatio } from './ratios';
import { deviationFromTwelveTet, ratioToCents, ratioToFrequency } from './ratios';

export interface ProfileNoteDefinition {
  id: string;
  /** Roman numeral or another stable degree marker. */
  degree: string;
  label: string;
  octave: number;
  /** Ratio to the profile base note (often a tonic, but sometimes only a table origin). */
  ratio: RationalRatio;
  context?: string;
  isAlternative?: boolean;
}

export interface ProfileDefinition {
  id: string;
  name: string;
  description: string;
  /** V1 compatibility field: label of the base note / ratio origin, not necessarily a musical tonic. */
  tonicLabel: string;
  /**
   * Ratio of the A4 reference note to the profile base note.
   * `5/3` means A4 sits a pure major sixth above a C4 base note.
   */
  anchor: RationalRatio;
  /** Where the ratio table comes from, so a project choice is never mistaken for a standard. */
  source: string;
  notes: ProfileNoteDefinition[];
}

export interface TuningNote extends ProfileNoteDefinition {
  frequencyHz: number;
  /** Interval size above the profile base note, in cents (legacy property name). */
  centsFromTonic: number;
  /** How far this degree lands from the nearest 12-TET step. */
  twelveTetDeviationCents: number;
}

export interface TuningProfile {
  id: string;
  name: string;
  description: string;
  source: string;
  /** V1 compatibility field: label of the ratio origin / base note. */
  tonicLabel: string;
  /** Frequency of the ratio origin / base note (legacy property name). */
  tonicFrequencyHz: number;
  referenceLabel: string;
  referenceFrequencyHz: number;
  anchor: RationalRatio;
  notes: TuningNote[];
}

/**
 * Resolve a declarative profile against a reference pitch.
 *
 * The reference pitch and the interval system stay independent: changing A4
 * scales the whole profile, but never changes the ratios themselves.
 */
export function buildProfile(
  definition: ProfileDefinition,
  referenceA4Hz: number,
): TuningProfile {
  if (!Number.isFinite(referenceA4Hz) || referenceA4Hz <= 0) {
    throw new RangeError('Reference frequency must be a positive finite number.');
  }
  const baseFrequencyHz = ratioToFrequency(referenceA4Hz, {
    numerator: definition.anchor.denominator,
    denominator: definition.anchor.numerator,
  });
  const notes = definition.notes.map<TuningNote>((note) => ({
    ...note,
    frequencyHz: ratioToFrequency(baseFrequencyHz, note.ratio),
    centsFromTonic: ratioToCents(note.ratio),
    twelveTetDeviationCents: deviationFromTwelveTet(note.ratio),
  }));
  return {
    id: definition.id,
    name: definition.name,
    description: definition.description,
    source: definition.source,
    tonicLabel: definition.tonicLabel,
    tonicFrequencyHz: baseFrequencyHz,
    referenceLabel: 'A4',
    referenceFrequencyHz: referenceA4Hz,
    anchor: definition.anchor,
    notes,
  };
}

export interface DegreeMatch {
  note: TuningNote;
  /** Deviation from the matched degree, in cents. */
  cents: number;
  /** Whole-octave offset between the reading and the stored degree. */
  octaveShift: number;
  /** Target frequency for the octave that was actually played. */
  targetFrequencyHz: number;
}

/**
 * Nearest degree of a profile, comparing interval content rather than absolute
 * pitch: a note played an octave lower still matches its degree, with an
 * `octaveShift` of -1.
 */
export function nearestDegree(
  notes: TuningNote[],
  frequencyHz: number,
): DegreeMatch | null {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0 || notes.length === 0) {
    return null;
  }
  let best: DegreeMatch | null = null;
  for (const note of notes) {
    const rawCents = 1200 * Math.log2(frequencyHz / note.frequencyHz);
    const octaveShift = Math.round(rawCents / 1200);
    const cents = rawCents - octaveShift * 1200;
    const candidate: DegreeMatch = {
      note,
      cents,
      octaveShift,
      targetFrequencyHz: note.frequencyHz * Math.pow(2, octaveShift),
    };
    if (best === null) {
      best = candidate;
      continue;
    }
    const distance = Math.abs(cents);
    const bestDistance = Math.abs(best.cents);
    if (distance < bestDistance - 0.5) {
      best = candidate;
    } else if (
      Math.abs(distance - bestDistance) <= 0.5 &&
      best.note.isAlternative === true &&
      candidate.note.isAlternative !== true
    ) {
      best = candidate;
    }
  }
  return best;
}

/** Rate of the audible beating between two sustained tones. */
export function beatRateHz(firstHz: number, secondHz: number): number {
  return Math.abs(firstHz - secondHz);
}
