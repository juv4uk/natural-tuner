const SHARP_NAMES = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
] as const;

export interface EqualTemperedPitch {
  midi: number;
  /** Note name with octave, for example `A4`. */
  label: string;
  frequencyHz: number;
  /** Deviation of the measured pitch from this equal-tempered step. */
  cents: number;
}

export function midiToFrequency(midi: number, referenceA4Hz = 440): number {
  if (!Number.isFinite(referenceA4Hz) || referenceA4Hz <= 0) {
    throw new RangeError('Reference frequency must be a positive finite number.');
  }
  return referenceA4Hz * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidi(frequencyHz: number, referenceA4Hz = 440): number {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError('Frequency must be a positive finite number.');
  }
  return 69 + 12 * Math.log2(frequencyHz / referenceA4Hz);
}

export function midiToLabel(midi: number): string {
  if (!Number.isFinite(midi)) {
    throw new RangeError('Нота MIDI мусить бути скінченним числом.');
  }
  const rounded = Math.round(midi);
  const pitchClass = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${SHARP_NAMES[pitchClass]}${octave}`;
}

/** Nearest twelve-tone-equal-temperament pitch for a measured frequency. */
export function nearestEqualTemperedPitch(
  frequencyHz: number,
  referenceA4Hz = 440,
): EqualTemperedPitch {
  const exactMidi = frequencyToMidi(frequencyHz, referenceA4Hz);
  const midi = Math.round(exactMidi);
  return {
    midi,
    label: midiToLabel(midi),
    frequencyHz: midiToFrequency(midi, referenceA4Hz),
    cents: (exactMidi - midi) * 100,
  };
}

/**
 * Fold a reading by whole octaves when it sits almost exactly one or more
 * octaves away from the previous stable estimate. YIN frequently reports a
 * multiple of the true period on rich spectra; a genuine octave leap is rare
 * inside a single tuning session.
 */
export function correctOctaveError(
  frequencyHz: number,
  referenceHz: number,
  toleranceCents = 50,
): number {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) return frequencyHz;
  if (!Number.isFinite(referenceHz) || referenceHz <= 0) return frequencyHz;
  const rawCents = 1200 * Math.log2(frequencyHz / referenceHz);
  const octaveShift = Math.round(rawCents / 1200);
  if (octaveShift === 0) return frequencyHz;
  const residual = rawCents - octaveShift * 1200;
  if (Math.abs(residual) > toleranceCents) return frequencyHz;
  return frequencyHz / Math.pow(2, octaveShift);
}
