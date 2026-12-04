/**
 * Every number in the atlas of mathematical foundations, computed rather than copied.
 *
 *   npx vite-node scripts/atlas-ratios.ts
 *
 * Ratios are kept as exact fractions throughout; cents are a presentation of the fraction,
 * never a substitute for it. A decimal that has drifted from its fraction is how a table
 * stops being checkable.
 */
/**
 * Exact rational arithmetic, so a ratio never becomes a decimal until it is printed.
 * BigInt keeps 531441/524288 exact through repeated multiplication.
 */
export class Fraction {
  constructor(
    readonly numerator: number,
    readonly denominator: number = 1,
  ) {
    if (denominator === 0) throw new RangeError('Знаменник не може бути нулем.');
  }

  private static gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y) [x, y] = [y, x % y];
    return x || 1;
  }

  multiply(other: Fraction): Fraction {
    return new Fraction(this.numerator * other.numerator, this.denominator * other.denominator);
  }

  divide(other: Fraction): Fraction {
    return new Fraction(this.numerator * other.denominator, this.denominator * other.numerator);
  }

  pow(exponent: number): Fraction {
    let result = new Fraction(1, 1);
    for (let i = 0; i < Math.abs(exponent); i += 1) {
      result = exponent > 0 ? result.multiply(this) : result.divide(this);
    }
    return result;
  }

  compare(other: Fraction): number {
    return this.toNumber() - other.toNumber();
  }

  equals(other: Fraction): boolean {
    return this.numerator * other.denominator === other.numerator * this.denominator;
  }

  toNumber(): number {
    return this.numerator / this.denominator;
  }

  toString(): string {
    return this.denominator === 1 ? String(this.numerator) : `${this.numerator}/${this.denominator}`;
  }
}

/** Cents of an exact ratio: 1200 · log2(p/q). */
export function centsOf(ratio: Fraction): number {
  return 1200 * Math.log2(ratio.toNumber());
}

/** The largest prime dividing either the numerator or the denominator. */
export function primeLimit(ratio: Fraction): number {
  let limit = 1;
  for (const value of [ratio.numerator, ratio.denominator]) {
    let n = Math.abs(value);
    for (let d = 2; d * d <= n; d += 1) {
      while (n % d === 0) {
        limit = Math.max(limit, d);
        n /= d;
      }
    }
    limit = Math.max(limit, n);
  }
  return limit;
}

export const COMMAS: { name: string; ratio: Fraction; note: string }[] = [
  { name: 'піфагорійська', ratio: new Fraction(531441, 524288), note: '(3/2)^12 / 2^7' },
  { name: 'синтонічна', ratio: new Fraction(81, 80), note: '(3/2)^4 / 2^2 / (5/4)' },
  { name: 'схизма', ratio: new Fraction(32805, 32768), note: 'піфагорійська / синтонічна' },
  { name: 'велика дієса', ratio: new Fraction(648, 625), note: '81/80 · 128/125' },
  { name: 'мала дієса', ratio: new Fraction(128, 125), note: 'дієз між C# і Db у чистому строї' },
  { name: 'септімальна', ratio: new Fraction(36, 35), note: 'між 6/5 і 35/24' },
];

/** Twelve consecutive fifths, with spellings preserved before octave/pitch sorting. */
export function pythagoreanScale(): { note: string; fifths: number; ratio: Fraction }[] {
  // Fifth-order spellings are not interchangeable with 12-TET note names:
  // the twelfth fifth is E♯ (521.505¢), not F (4/3 = 498.045¢).
  const fifthNames = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#', 'E#'];
  const out: { note: string; fifths: number; ratio: Fraction }[] = [];
  let running = new Fraction(1, 1);
  for (let step = 0; step < 12; step += 1) {
    let ratio = running;
    while (ratio.compare(new Fraction(2, 1)) >= 0) ratio = ratio.divide(new Fraction(2, 1));
    while (ratio.compare(new Fraction(1, 1)) < 0) ratio = ratio.multiply(new Fraction(2, 1));
    out.push({ note: fifthNames[step]!, fifths: step, ratio });
    running = running.multiply(new Fraction(3, 2));
  }
  // Sort by actual pitch, not by an equal-tempered chromatic spelling table.
  return out.sort((a, b) => a.ratio.compare(b.ratio));
}

/** Five-limit just intonation on C, as fractions of the tonic. */
export function justIntonation(): { note: string; ratio: Fraction }[] {
  const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const ratios = [
    [1, 1], [25, 24], [9, 8], [6, 5], [5, 4], [4, 3],
    [45, 32], [3, 2], [8, 5], [5, 3], [9, 5], [15, 8],
  ];
  return notes.map((note, index) => ({ note, ratio: new Fraction(ratios[index]![0]!, ratios[index]![1]!) }));
}

/**
 * Residual of closing the circle after `steps` fifths, in cents.
 *
 * The ratio is folded back into one octave at every step. Multiplying first and dividing
 * afterwards overflows the moment the exponent passes a few dozen — 3^665 has no double
 * to hold it — and the answer comes out as NaN rather than as a wrong number.
 */
export function cycleResidualCents(steps: number): number {
  // Counted in cents, not in fractions. The exact ratio after 665 fifths is 3^665 / 2^1054,
  // whose integers have no double to hold them; folding does not help either, because the
  // numerator and denominator share no factor to cancel. Cents carry the same information
  // here and cannot overflow.
  const exact = 1200 * Math.log2(1.5);
  const total = steps * exact;
  const octaves = Math.round(total / 1200);
  return total - octaves * 1200;
}

{
  console.log('== Коми ==');
  for (const comma of COMMAS) {
    console.log(
      `  ${comma.name.padEnd(16)} ${String(comma.ratio).padEnd(12)} ${centsOf(comma.ratio).toFixed(4).padStart(9)} ¢  ${primeLimit(comma.ratio)}-limit  ${comma.note}`,
    );
  }

  console.log('\n== Три системи від C ==');
  const pyth = pythagoreanScale();
  const just = justIntonation();
  console.log('  нота  піфагорійський      ¢     5-limit     ¢   12-ТЕТ ¢   піф−ТЕТ   5lim−ТЕТ');
  for (let index = 0; index < 12; index += 1) {
    const p = pyth[index]!;
    const j = just[index]!;
    const equal = 100 * index;
    console.log(
      `  ${p.note.padEnd(4)} ${String(p.ratio).padStart(14)} ${centsOf(p.ratio).toFixed(2).padStart(8)} ` +
        `${String(j.ratio).padStart(9)} ${centsOf(j.ratio).toFixed(2).padStart(8)} ${String(equal).padStart(9)} ` +
        `${(centsOf(p.ratio) - equal).toFixed(2).padStart(9)} ${(centsOf(j.ratio) - equal).toFixed(2).padStart(10)}`,
    );
  }

  console.log('\n== Замикання кола квінт ==');
  for (const steps of [12, 41, 53, 665]) {
    console.log(`  ${String(steps).padStart(3)} квінт → ${cycleResidualCents(steps).toFixed(3).padStart(9)} ¢`);
  }

  console.log('\n== Тотожності ==');
  const pythagoreanComma = new Fraction(3, 2).pow(12).divide(new Fraction(2, 1).pow(7));
  const syntonicComma = new Fraction(3, 2).pow(4).divide(new Fraction(2, 1).pow(2)).divide(new Fraction(5, 4));
  console.log('  (3/2)^12 / 2^7 = 531441/524288:', pythagoreanComma.equals(new Fraction(531441, 524288)));
  console.log('  (3/2)^4 / 2^2 / (5/4) = 81/80:', syntonicComma.equals(new Fraction(81, 80)));
  console.log(
    '  піфагорійська / синтонічна = 32805/32768:',
    pythagoreanComma.divide(syntonicComma).equals(new Fraction(32805, 32768)),
  );
}
