export interface RationalRatio {
  numerator: number;
  denominator: number;
}

export interface TuningNote {
  id: string;
  degree: string;
  label: string;
  octave: number;
  ratio: RationalRatio;
  frequencyHz: number;
  context?: string;
  isAlternative?: boolean;
}

export interface TuningProfile {
  id: string;
  name: string;
  description: string;
  tonicLabel: string;
  tonicFrequencyHz: number;
  referenceLabel: string;
  referenceFrequencyHz: number;
  notes: TuningNote[];
}

export function ratioToFrequency(
  tonicFrequencyHz: number,
  ratio: RationalRatio,
): number {
  if (!Number.isFinite(tonicFrequencyHz) || tonicFrequencyHz <= 0) {
    throw new RangeError('Tonic frequency must be a positive finite number.');
  }
  if (
    !Number.isInteger(ratio.numerator) ||
    !Number.isInteger(ratio.denominator) ||
    ratio.numerator <= 0 ||
    ratio.denominator <= 0
  ) {
    throw new RangeError('A ratio must contain positive integer terms.');
  }
  return tonicFrequencyHz * (ratio.numerator / ratio.denominator);
}

export function formatRatio(ratio: RationalRatio): string {
  return `${ratio.numerator}/${ratio.denominator}`;
}
