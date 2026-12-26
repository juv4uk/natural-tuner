/** Difference in cents between a measured frequency and its target. */
export function centsBetween(measuredHz: number, targetHz: number): number {
  if (!Number.isFinite(measuredHz) || measuredHz <= 0) {
    throw new RangeError('Measured frequency must be a positive finite number.');
  }
  if (!Number.isFinite(targetHz) || targetHz <= 0) {
    throw new RangeError('Target frequency must be a positive finite number.');
  }
  const ratio = measuredHz / targetHz;
  if (ratio > 0 && Number.isFinite(ratio)) return 1200 * Math.log2(ratio);
  // Відношення двох скінченних частот може вийти за межі double (1 / Number.MIN_VALUE
  // = Infinity); тоді рахуємо центи як різницю логарифмів, без проміжного ділення.
  return 1200 * (Math.log2(measuredHz) - Math.log2(targetHz));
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
  // |cents| * 10 може переповнити double на скінченному вході — тоді прочерк,
  // а не «+Infinity ¢».
  if (!Number.isFinite(rounded)) return missing;
  const sign = signed && rounded > 0 ? '+' : '';
  return `${sign}${oneDecimal(rounded)}${unit ? ' ¢' : ''}`;
}

/** Українська форма дробу: кома, а не крапка; для |x| >= 1e21 toFixed(1) віддає експоненту. */
function oneDecimal(rounded: number): string {
  if (Math.abs(rounded) < 1e21) return rounded.toFixed(1).replace('.', ',');
  return `${BigInt(rounded).toString()},0`;
}
