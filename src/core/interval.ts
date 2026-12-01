import type { TuningNote } from './scale';

export type IntervalDirection = 'ascending' | 'descending' | 'unison';

export interface IntervalComparison {
  firstNote: TuningNote;
  secondNote: TuningNote;
  /** Exact ratio second / first, normalized with BigInt arithmetic. */
  ratioNumerator: string;
  ratioDenominator: string;
  ratioText: string;
  direction: IntervalDirection;
  /** Signed interval size: positive means second note is higher. */
  cents: number;
  /** Difference between this interval and the nearest 12-TET semitone count. */
  twelveTetDeviationCents: number;
  twelveTetSemitones: number;
  /** Absolute frequency separation of the two simultaneous tones. */
  beatHz: number;
  /** Signed second-frequency minus first-frequency. */
  frequencyDifferenceHz: number;
}

function gcd(first: bigint, second: bigint): bigint {
  let a = first < 0n ? -first : first;
  let b = second < 0n ? -second : second;
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a;
}

function exactRatioBetween(first: TuningNote, second: TuningNote): [bigint, bigint] {
  for (const [label, value] of [
    ['first numerator', first.ratio.numerator],
    ['first denominator', first.ratio.denominator],
    ['second numerator', second.ratio.numerator],
    ['second denominator', second.ratio.denominator],
  ] as const) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new RangeError(`${label} must be a positive safe integer.`);
    }
  }

  let numerator = BigInt(second.ratio.numerator) * BigInt(first.ratio.denominator);
  let denominator = BigInt(second.ratio.denominator) * BigInt(first.ratio.numerator);
  const divisor = gcd(numerator, denominator);
  numerator /= divisor;
  denominator /= divisor;
  return [numerator, denominator];
}

/**
 * Compare two notes from the same resolved profile.
 * Exact ratio math stays integer-only; cents and beats are derived from Hz.
 */
export function compareNotes(first: TuningNote, second: TuningNote): IntervalComparison {
  for (const [label, frequency] of [
    ['first frequency', first.frequencyHz],
    ['second frequency', second.frequencyHz],
  ] as const) {
    if (!Number.isFinite(frequency) || frequency <= 0) {
      throw new RangeError(`${label} must be a positive finite number.`);
    }
  }

  const [ratioNumerator, ratioDenominator] = exactRatioBetween(first, second);
  const cents = 1200 * Math.log2(second.frequencyHz / first.frequencyHz);
  const twelveTetSemitones = Math.round(cents / 100);
  const frequencyDifferenceHz = second.frequencyHz - first.frequencyHz;
  const direction: IntervalDirection =
    Math.abs(cents) < 1e-9 ? 'unison' : cents > 0 ? 'ascending' : 'descending';

  return {
    firstNote: first,
    secondNote: second,
    ratioNumerator: ratioNumerator.toString(),
    ratioDenominator: ratioDenominator.toString(),
    ratioText: `${ratioNumerator}/${ratioDenominator}`,
    direction,
    cents,
    twelveTetDeviationCents: cents - twelveTetSemitones * 100,
    twelveTetSemitones,
    beatHz: Math.abs(frequencyDifferenceHz),
    frequencyDifferenceHz,
  };
}
