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
 * Доти їх було шість: «+12.3» без одиниці, «+12.3 ¢», «+12¢» без десятих,
 * «12 ¢» без десятих і без знака, «12,3 ¢» із комою. Те саме відхилення
 * читалося по-різному в різних місцях, а озвучене число не збігалося з тим,
 * що на екрані. Тепер форма одна: знак «+» для додатного, один знак після
 * коми (крапка), пробіл і « ¢».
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
  return `${sign}${rounded.toFixed(1)}${unit ? ' ¢' : ''}`;
}
