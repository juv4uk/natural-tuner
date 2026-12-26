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

/**
 * Одна форма центів на все сховище: і на екран, і в голос.
 *
 * Доти їх було шість, і те саме відхилення читалося по-різному. Тепер форма
 * одна, українська: знак «+» для додатного, один знак після коми (кома),
 * пробіл і « ¢» — «+3,0 ¢» і на екрані, і в голосі.
 */
export const CENTS_DASH = '—';

export interface FormatCentsOptions {
  /** Ставити «+» перед додатним числом. Типово true: відхилення має напрямок. */
  signed?: boolean;
  /** Додавати одиницю « ¢». Типово true. */
  unit?: boolean;
  /** Що показати замість числа, коли його немає. Типово «—». */
  missing?: string;
}

export function formatCents(cents: number | null, options: FormatCentsOptions = {}): string {
  const { signed = true, unit = true, missing = CENTS_DASH } = options;
  if (cents === null || !Number.isFinite(cents)) return missing;
  // Половина завжди від нуля: -4.25 дає -4.3, а не -4.2.
  const rounded = (Math.sign(cents) * Math.round(Math.abs(cents) * 10)) / 10;
  const sign = signed && rounded > 0 ? '+' : '';
  // Українська форма дробу: кома, а не крапка.
  const number = rounded.toFixed(1).replace('.', ',');
  return `${sign}${number}${unit ? ' ¢' : ''}`;
}
