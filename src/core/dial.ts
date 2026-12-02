import type { TuningNote, TuningProfile } from './scale';

const OCTAVE_CENTS = 1200;
const DEGREES_PER_CENT = 360 / OCTAVE_CENTS;

export interface DialPosition {
  /** Clockwise angle from C4 at the top of the dial, in degrees. */
  angleDeg: number;
  /** Pitch-class label. Repeated positions use prime marks (D, D′, D″). */
  label: string;
  /** Notes that share this exact octave-normalized position. */
  notes: TuningNote[];
}

/**
 * The frequency the dial measures angles from.
 *
 * For every C-based profile this is C4, and the dial keeps its documented
 * C4-at-twelve-o'clock geometry. A profile whose base note is not a C - an Indian raga
 * whose origin is a movable Sa - would otherwise render no markers at all, which reads
 * as a broken dial rather than as a different origin. For those the origin is the
 * profile's own base note, and the dial is still "one octave from where the profile
 * starts".
 *
 * Nothing is invented: the fallback uses the profile's own tonic frequency, not a
 * guessed C.
 */
export function findDialOriginFrequency(profile: TuningProfile): number | null {
  const c4 = findC4ReferenceFrequency(profile);
  if (c4 !== null) {
    return c4;
  }
  const tonic = profile.tonicFrequencyHz;
  return Number.isFinite(tonic) && tonic > 0 ? tonic : null;
}

/** Find the profile's C4 anchor; a C-based dial must not invent one. */
export function findC4ReferenceFrequency(profile: TuningProfile): number | null {
  const c4 = profile.notes.find((note) => note.id === 'c4' || note.label.trim() === 'C4');
  return c4 && Number.isFinite(c4.frequencyHz) && c4.frequencyHz > 0
    ? c4.frequencyHz
    : null;
}

/**
 * Map an absolute frequency to a 360° octave circle.
 * C4 is 0° (12 o'clock); frequency increases clockwise; every octave returns
 * to the same angular position while the caller retains the original Hz.
 */
export function frequencyToDialAngle(frequencyHz: number, c4FrequencyHz: number): number {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError('Frequency must be a positive finite number.');
  }
  if (!Number.isFinite(c4FrequencyHz) || c4FrequencyHz <= 0) {
    throw new RangeError('C4 reference must be a positive finite number.');
  }

  const cents = OCTAVE_CENTS * Math.log2(frequencyHz / c4FrequencyHz);
  const centsInOctave = ((cents % OCTAVE_CENTS) + OCTAVE_CENTS) % OCTAVE_CENTS;
  const angle = centsInOctave * DEGREES_PER_CENT;
  return angle > 360 - 1e-9 ? 0 : angle;
}

function pitchClassLabel(note: TuningNote): string {
  return note.label.trim().match(/^([A-G](?:[#♯b♭]?))/u)?.[1] ?? note.label.trim();
}

function angularDistance(first: number, second: number): number {
  const difference = Math.abs(first - second);
  return Math.min(difference, 360 - difference);
}

/**
 * Build data-driven note markers for the active profile.
 * Octave-equivalent notes share one marker; distinct rational alternatives
 * (such as D4 10/9 and 9/8) remain separate.
 */
export function buildDialPositions(profile: TuningProfile): DialPosition[] {
  const c4FrequencyHz = findDialOriginFrequency(profile);
  if (c4FrequencyHz === null) return [];

  const positions: DialPosition[] = [];
  for (const note of profile.notes) {
    const angleDeg = frequencyToDialAngle(note.frequencyHz, c4FrequencyHz);
    const existing = positions.find((position) => angularDistance(position.angleDeg, angleDeg) < 1e-6);
    if (existing) {
      existing.notes.push(note);
    } else {
      positions.push({ angleDeg, label: '', notes: [note] });
    }
  }

  positions.sort((a, b) => a.angleDeg - b.angleDeg);

  const baseLabels = positions.map((position) => {
    const unique = [...new Set(position.notes.map(pitchClassLabel))];
    return unique.join('/');
  });
  const totals = new Map<string, number>();
  for (const label of baseLabels) totals.set(label, (totals.get(label) ?? 0) + 1);

  const seen = new Map<string, number>();
  const primes = ['', '′', '″', '‴'];
  positions.forEach((position, index) => {
    const base = baseLabels[index]!;
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    position.label = totals.get(base)! > 1
      ? `${base}${primes[Math.min(occurrence, primes.length - 1)]}`
      : base;
  });

  return positions;
}
