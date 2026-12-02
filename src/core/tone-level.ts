/**
 * Output level for the reference tones and the drone.
 *
 * The tone player took a fixed gain of 0.12, which is a reasonable default for a quiet
 * room and wrong everywhere else: on a phone speaker the drone disappears under the
 * instrument, and on headphones it is louder than the note being tuned. A player needs
 * the drone audible but below their own sound, and only they know where that is.
 *
 * The mapping is deliberately not linear in amplitude. Loudness is perceived roughly
 * logarithmically, so a linear slider spends most of its travel in a range nobody can
 * hear a difference in; this maps 0..1 to a perceptual curve instead.
 */

export const MIN_TONE_GAIN = 0.01;
export const MAX_TONE_GAIN = 0.35;
/** Chosen so the default lands on the old fixed gain of 0.12. */
export const DEFAULT_TONE_LEVEL = 0.57;

export interface ToneLevelResult {
  /** Gain to hand to the tone player, always within [MIN_TONE_GAIN, MAX_TONE_GAIN]. */
  gain: number;
  /** True when the level is low enough that the tone will effectively be silent. */
  muted: boolean;
}

export function toneLevelToGain(level: number): ToneLevelResult {
  if (!Number.isFinite(level)) {
    throw new RangeError('Рівень гучності мусить бути числом.');
  }
  const clamped = Math.min(1, Math.max(0, level));
  // Square of the slider position. The default is chosen so that the gain lands on the
  // old fixed 0.12: anyone upgrading hears what they heard before until they move it.
  const shaped = clamped * clamped;
  return {
    gain: MIN_TONE_GAIN + shaped * (MAX_TONE_GAIN - MIN_TONE_GAIN),
    muted: clamped === 0,
  };
}

/** Turn a stored gain back into a slider position, so a saved level reloads correctly. */
export function gainToToneLevel(gain: number): number {
  if (!Number.isFinite(gain)) {
    throw new RangeError('Підсилення мусить бути числом.');
  }
  const clamped = Math.min(MAX_TONE_GAIN, Math.max(MIN_TONE_GAIN, gain));
  return Math.sqrt((clamped - MIN_TONE_GAIN) / (MAX_TONE_GAIN - MIN_TONE_GAIN));
}
