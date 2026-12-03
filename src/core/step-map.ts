/**
 * Step map: how far apart the neighbouring notes of a profile actually are.
 *
 * The dial draws twelve positions at the same angle, which is honest only for
 * 12-TET. A just-intonation profile is not evenly spaced - its semitones range from
 * about 70 to about 134 cents - and a player reading the dial has no way to see
 * that from the picture. This module produces the numbers behind the picture.
 */

export interface NoteLike {
  label: string;
  frequencyHz: number;
}

export interface Step {
  fromLabel: string;
  toLabel: string;
  /** Size of the step, cents. */
  cents: number;
  /**
   * Distance from the nearest whole number of 12-TET semitones, cents. A raga step
   * of 203.9 cents is two semitones and 3.9 cents out - not 103.9 cents out.
   */
  deviationFromEqualCents: number;
  /** How this step reads against an equal-tempered keyboard. */
  kind: 'narrow' | 'wide' | 'even';
  /** Ratio of the step, as a decimal; 1.0417 for 25/24. */
  ratio: number;
}

export interface StepMap {
  steps: Step[];
  /** Smallest and largest step, cents. */
  narrowestCents: number;
  widestCents: number;
  /** Widest minus narrowest: how uneven the octave is. */
  spreadCents: number;
  /** True when every step is within `evenToleranceCents` of 100. */
  isEven: boolean;
}

export interface StepMapOptions {
  /** A step within this distance of 100 cents counts as even. Default 5. */
  evenToleranceCents?: number;
  /** Steps narrower than this are called narrow, wider are called wide. Default 5. */
  kindToleranceCents?: number;
}

/**
 * Build the step map of a profile.
 *
 * Notes are taken in the order given, so callers must pass them in pitch order -
 * that order is what the dial shows. A step that spans an octave (the last note
 * back to the first) is not included: the caller decides whether to close the ring.
 */
export function stepMap(notes: NoteLike[], options: StepMapOptions = {}): StepMap {
  const evenToleranceCents = options.evenToleranceCents ?? 5;
  const kindToleranceCents = options.kindToleranceCents ?? 5;

  const usable = notes.filter(
    (note) => Number.isFinite(note.frequencyHz) && note.frequencyHz > 0,
  );

  const steps: Step[] = [];
  for (let i = 1; i < usable.length; i += 1) {
    const previous = usable[i - 1];
    const current = usable[i];
    const ratio = current.frequencyHz / previous.frequencyHz;
    const cents = 1200 * Math.log2(ratio);
    // Compare against the nearest whole semitone, not against exactly 100 cents:
    // a scale that skips degrees has steps of 200 and 300 cents, and calling those
    // "a semitone wide" would be nonsense.
    const nearestSemitones = Math.round(cents / 100);
    const deviationFromEqualCents = cents - nearestSemitones * 100;
    steps.push({
      fromLabel: previous.label,
      toLabel: current.label,
      cents,
      deviationFromEqualCents,
      kind:
        Math.abs(deviationFromEqualCents) <= kindToleranceCents
          ? 'even'
          : deviationFromEqualCents < 0
            ? 'narrow'
            : 'wide',
      ratio,
    });
  }

  if (steps.length === 0) {
    return {
      steps,
      narrowestCents: 0,
      widestCents: 0,
      spreadCents: 0,
      isEven: true,
    };
  }

  const sizes = steps.map((step) => step.cents);
  const narrowestCents = Math.min(...sizes);
  const widestCents = Math.max(...sizes);

  return {
    steps,
    narrowestCents,
    widestCents,
    spreadCents: widestCents - narrowestCents,
    isEven: sizes.every((size) => Math.abs(size - 100) <= evenToleranceCents),
  };
}

/**
 * Where the dial's even 30-degree spacing lies about the profile.
 *
 * A player who reads the dial as a keyboard assumes equal steps. This returns, in
 * cents, how wrong that assumption is at each position - the honest number behind
 * "the notes sit in clusters".
 */
export function dialSpacingError(notes: NoteLike[]): { label: string; errorCents: number }[] {
  const usable = notes.filter(
    (note) => Number.isFinite(note.frequencyHz) && note.frequencyHz > 0,
  );
  if (usable.length === 0) return [];

  const errors: { label: string; errorCents: number }[] = [];
  let accumulated = 0;
  for (let i = 1; i < usable.length; i += 1) {
    const cents = 1200 * Math.log2(usable[i].frequencyHz / usable[i - 1].frequencyHz);
    const nearestSemitones = Math.round(cents / 100);
    accumulated += cents - nearestSemitones * 100;
    errors.push({ label: usable[i].label, errorCents: accumulated });
  }
  return errors;
}
