/** Difference in cents between a measured frequency and its target. */
export function centsBetween(measuredHz: number, targetHz: number): number {
  if (!Number.isFinite(measuredHz) || measuredHz <= 0) {
    throw new RangeError('Measured frequency must be a positive finite number.');
  }
  if (!Number.isFinite(targetHz) || targetHz <= 0) {
    throw new RangeError('Target frequency must be a positive finite number.');
  }
  return 1200 * Math.log2(measuredHz / targetHz);
}

export function formatCents(cents: number): string {
  const rounded = Math.round(cents * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}`;
}
