import type { TuningNote } from './scale';

export interface ChordToneHarmonic {
  note: TuningNote;
  /** Lowest integer partial number of this note at the shared harmonic. */
  partialNumber: string;
  /** Resolved Hz of the common partial for this note. */
  harmonicFrequencyHz: number;
}

export interface ChordHarmonicAnalysis {
  /** Exact common-overtone frequency as a ratio of the profile tonic. */
  commonRatioNumerator: string;
  commonRatioDenominator: string;
  commonRatioText: string;
  commonFrequencyHz: number;
  tones: ChordToneHarmonic[];
  maximumPartialNumber: string;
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

function lcm(first: bigint, second: bigint): bigint {
  return (first / gcd(first, second)) * second;
}

function readRatio(note: TuningNote): [bigint, bigint] {
  const { numerator, denominator } = note.ratio;
  if (!Number.isSafeInteger(numerator) || numerator <= 0 ||
      !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new RangeError(`Note ${note.label} must have a positive safe-integer ratio.`);
  }
  if (!Number.isFinite(note.frequencyHz) || note.frequencyHz <= 0) {
    throw new RangeError(`Note ${note.label} must have a positive finite frequency.`);
  }
  return [BigInt(numerator), BigInt(denominator)];
}

/**
 * Find the lowest common harmonic implied by a set of rational notes from one
 * profile. The common ratio is lcm(numerators) / gcd(denominators), reduced.
 *
 * This is a theoretical harmonic-series coincidence; it does not predict
 * the amplitude of that partial in any real instrument.
 */
export function analyzeChordHarmonicConvergence(
  notes: readonly TuningNote[],
  tonicFrequencyHz: number,
): ChordHarmonicAnalysis {
  if (notes.length < 2) {
    throw new RangeError('Chord analysis requires at least two notes.');
  }
  if (!Number.isFinite(tonicFrequencyHz) || tonicFrequencyHz <= 0) {
    throw new RangeError('Tonic frequency must be a positive finite number.');
  }

  const ratios = notes.map(readRatio);
  let numeratorLcm = ratios[0]![0];
  let denominatorGcd = ratios[0]![1];
  for (const [numerator, denominator] of ratios.slice(1)) {
    numeratorLcm = lcm(numeratorLcm, numerator);
    denominatorGcd = gcd(denominatorGcd, denominator);
  }

  const commonDivisor = gcd(numeratorLcm, denominatorGcd);
  const commonNumerator = numeratorLcm / commonDivisor;
  const commonDenominator = denominatorGcd / commonDivisor;
  const commonRatioNumber = Number(commonNumerator) / Number(commonDenominator);
  const commonFrequencyHz = tonicFrequencyHz * commonRatioNumber;
  if (!Number.isFinite(commonFrequencyHz) || commonFrequencyHz <= 0) {
    throw new RangeError('Common harmonic frequency is outside the finite numeric range.');
  }

  const tones = ratios.map(([noteNumerator, noteDenominator], index) => {
    const partialNumerator = commonNumerator * noteDenominator;
    const partialDenominator = commonDenominator * noteNumerator;
    if (partialNumerator % partialDenominator !== 0n) {
      throw new Error('Internal rational common-multiple calculation did not produce an integer partial.');
    }
    const partialNumber = partialNumerator / partialDenominator;
    return {
      note: notes[index]!,
      partialNumber: partialNumber.toString(),
      harmonicFrequencyHz: notes[index]!.frequencyHz * Number(partialNumber),
    };
  });

  const maximumPartialNumber = tones.reduce((maximum, tone) => {
    const current = BigInt(tone.partialNumber);
    return current > maximum ? current : maximum;
  }, 0n);

  return {
    commonRatioNumerator: commonNumerator.toString(),
    commonRatioDenominator: commonDenominator.toString(),
    commonRatioText: `${commonNumerator}/${commonDenominator}`,
    commonFrequencyHz,
    tones,
    maximumPartialNumber: maximumPartialNumber.toString(),
  };
}
