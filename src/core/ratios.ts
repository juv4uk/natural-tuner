export interface RationalRatio {
  numerator: number;
  denominator: number;
}

function assertRatio(ratio: RationalRatio): void {
  if (
    !Number.isInteger(ratio.numerator) ||
    !Number.isInteger(ratio.denominator) ||
    ratio.numerator <= 0 ||
    ratio.denominator <= 0
  ) {
    throw new RangeError('A ratio must contain positive integer terms.');
  }
}

function assertFrequency(frequencyHz: number, label: string): void {
  if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError(`${label} must be a positive finite number.`);
  }
}

export function ratioToFrequency(
  tonicFrequencyHz: number,
  ratio: RationalRatio,
): number {
  assertFrequency(tonicFrequencyHz, 'Tonic frequency');
  assertRatio(ratio);
  return tonicFrequencyHz * (ratio.numerator / ratio.denominator);
}

/** Size of the interval in cents, independent of any reference pitch. */
export function ratioToCents(ratio: RationalRatio): number {
  assertRatio(ratio);
  return 1200 * Math.log2(ratio.numerator / ratio.denominator);
}

/** How far a ratio lands from the nearest twelve-tone-equal-temperament step. */
export function deviationFromTwelveTet(ratio: RationalRatio): number {
  const cents = ratioToCents(ratio);
  return cents - 100 * Math.round(cents / 100);
}

export function formatRatio(ratio: RationalRatio): string {
  return `${ratio.numerator}/${ratio.denominator}`;
}

/** Reduce a ratio by its greatest common divisor while keeping integer terms. */
export function simplifyRatio(ratio: RationalRatio): RationalRatio {
  assertRatio(ratio);
  let a = ratio.numerator;
  let b = ratio.denominator;
  while (b !== 0) {
    const next = a % b;
    a = b;
    b = next;
  }
  return { numerator: ratio.numerator / a, denominator: ratio.denominator / a };
}
