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
  /**
   * Hindustani metadata, present only on raga profiles.
   *
   * A raga is not a set of pitches: the order a phrase visits the degrees and the
   * two degrees that carry the weight are what identify it. Without them the tuner
   * would show a raga as if it were a Western scale in disguise.
   */
  raga?: RagaMetadata;
}

/**
 * What makes a raga recognisable beyond its note set.
 *
 * Every field may be contested between schools. `confidence` says which ones are
 * solid for this raga and which vary, so the interface never presents one
 * gharana's reading as the tradition's.
 */
export interface RagaMetadata {
  /** Bhatkhande's parent scale. */
  thaat: string;
  /** Ascending degrees, by the profile's own degree labels. */
  aroha: string[];
  /** Descending degrees. */
  avaroha: string[];
  /** The sonant degree: the note the raga rests on after Sa. */
  vaadi: string;
  /** The consonant degree, usually a fourth or fifth from the vaadi. */
  samvadi: string;
  /** Characteristic phrase, if a well-sourced one exists. */
  pakad?: string;
  /** Traditional performance time, as the sources state it. */
  time?: string;
  /** Which fields are settled and which depend on the school. */
  confidence: string;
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
  /** Hindustani metadata, present only on raga profiles. */
  raga?: RagaMetadata;
  /** Where `tonicFrequencyHz` came from. Always present, never implied. */
  saSource: SaSource;
}

/**
 * Resolve a declarative profile against a reference pitch.
 *
 * The reference pitch and the interval system stay independent: changing A4
 * scales the whole profile, but never changes the ratios themselves.
 */
/**
 * Where the absolute frequency of the profile's base note came from.
 *
 * Hindustani practice sets Sa by the performer, not by a factory reference, so
 * the tuner must be able to say which of these produced the number on screen.
 * A value of unknown origin is exactly the kind of unlabelled fact this project
 * keeps out of its reports.
 */
export type SaSource = 'a4-anchor' | 'manual' | 'measured' | 'imported';

/**
 * Whether the profile base note can be chosen as a movable Sa.
 *
 * Hindustani raga profiles carry explicit raga metadata. The broader Indian
 * research grids use the stable `indian-` profile ID namespace and share
 * the movable-tonic semantics without being a single named raga.
 */
export function isMovableSaProfile(
  profile: Pick<ProfileDefinition, 'id' | 'raga'> | Pick<TuningProfile, 'id' | 'raga'>,
): boolean {
  return profile.raga !== undefined || profile.id.startsWith('indian-');
}

export interface BuildProfileOptions {
  /**
   * Absolute frequency of the profile's base note.
   *
   * Honoured for raga profiles and the `indian-*` research grids. Western
   * profiles stay on their A4 anchor: letting Sa move a C-major base would
   * silently change what that profile means.
   */
  saFrequencyHz?: number;
  /** Provenance for `saFrequencyHz`. Required whenever that value is given. */
  saSource?: Exclude<SaSource, 'a4-anchor'>;
}

export function buildProfile(
  definition: ProfileDefinition,
  referenceA4Hz: number,
  options: BuildProfileOptions = {},
): TuningProfile {
  if (!Number.isFinite(referenceA4Hz) || referenceA4Hz <= 0) {
    throw new RangeError('Reference frequency must be a positive finite number.');
  }

  const { saFrequencyHz, saSource } = options;
  const usesSa = isMovableSaProfile(definition) && saFrequencyHz !== undefined;

  if (usesSa) {
    if (!Number.isFinite(saFrequencyHz) || saFrequencyHz <= 0) {
      throw new RangeError('Sa must be a positive finite frequency.');
    }
    if (!saSource) {
      // Without provenance a reader cannot tell a measured Sa from a guessed
      // one, and the whole point of the field is that distinction.
      throw new TypeError('saSource is required when saFrequencyHz is given.');
    }
  }

  const baseFrequencyHz = usesSa
    ? saFrequencyHz
    : ratioToFrequency(referenceA4Hz, {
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
    ...(definition.raga ? { raga: definition.raga } : {}),
    tonicLabel: definition.tonicLabel,
    tonicFrequencyHz: baseFrequencyHz,
    saSource: usesSa ? saSource! : 'a4-anchor',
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
