import { describe, expect, it } from 'vitest';
import {
  digitalRootOfFraction,
  factorOfThree,
  hasTerminatingDecimal,
} from '../src/core/digital-root';

/** Відношення таблиці з базою A4 = 432. */
const RATIOS: ReadonlyArray<[string, number, number]> = [
  ['A', 1, 1], ['A#', 25, 24], ['B', 9, 8], ['C', 6, 5], ['C#', 5, 4],
  ['D', 4, 3], ['D#', 45, 32], ['E', 3, 2], ['F', 8, 5], ['F#', 5, 3],
  ['G', 9, 5], ['G#', 15, 8], ['A5', 2, 1],
];

/** Частота як точний дріб: 432 × p/q = 432p/q. */
function frequency(numerator: number, denominator: number): [number, number] {
  return [432 * numerator, denominator];
}

describe('Digital root of the 432 table', () => {
  it('gives 9 for every one of the thirteen notes', () => {
    for (const [name, p, q] of RATIOS) {
      const [num, den] = frequency(p, q);
      expect(digitalRootOfFraction(num, den).root, name).toBe(9);
    }
  });

  it('gives 9 for every sum of two notes — all 78 of them', () => {
    let checked = 0;
    for (let i = 0; i < RATIOS.length; i += 1) {
      for (let j = i + 1; j < RATIOS.length; j += 1) {
        const [an, ad] = frequency(RATIOS[i]![1], RATIOS[i]![2]);
        const [bn, bd] = frequency(RATIOS[j]![1], RATIOS[j]![2]);
        // a/b + c/d = (ad_num·bd_den + bc_num·bd_den) / (ad·bd)
        const sumNum = an * bd + bn * ad;
        const sumDen = ad * bd;
        expect(digitalRootOfFraction(sumNum, sumDen).root, `${RATIOS[i]![0]}+${RATIOS[j]![0]}`).toBe(9);
        checked += 1;
      }
    }
    expect(checked).toBe(78);
  });

  it('gives 9 for every difference and every midpoint', () => {
    for (let i = 0; i < RATIOS.length; i += 1) {
      for (let j = i + 1; j < RATIOS.length; j += 1) {
        const [an, ad] = frequency(RATIOS[i]![1], RATIOS[i]![2]);
        const [bn, bd] = frequency(RATIOS[j]![1], RATIOS[j]![2]);
        const diff = digitalRootOfFraction(Math.abs(an * bd - bn * ad), ad * bd);
        expect(diff.root, `різниця ${RATIOS[i]![0]}−${RATIOS[j]![0]}`).toBe(9);
        // The midpoint halves the sum: (a+b)/2 = sumNum / (2 · sumDen).
        const mid = digitalRootOfFraction(an * bd + bn * ad, 2 * ad * bd);
        expect(mid.root, `середнє ${RATIOS[i]![0]}–${RATIOS[j]![0]}`).toBe(9);
      }
    }
  });

  it('explains the mechanism: three cubed in the base, at most one three below', () => {
    // 432 = 2^4 · 3^3, and no denominator in the table carries 3^2.
    expect(factorOfThree(432)).toBe(3);
    for (const [, , q] of RATIOS) {
      expect(factorOfThree(q), `знаменник ${q}`).toBeLessThanOrEqual(1);
    }
    // Leaving 3^(3−1) = 9 after the multiplication.
    expect(3 ** (factorOfThree(432) - 1)).toBe(9);
  });

  it('breaks on equally musical ratios the table does not use', () => {
    // 432 × 32/27 = 512 = 2^9: no factor of three left at all.
    expect(digitalRootOfFraction(432 * 32, 27).root).toBe(8);
    // 432 × 16/9 = 768.
    expect(digitalRootOfFraction(432 * 16, 9).root).toBe(3);
    // Dividing by nine removes the very factor the pattern rests on.
    expect(digitalRootOfFraction(432, 9).root).toBe(3);
  });

  it('has no digital root at all when the decimal never ends', () => {
    // 432 × 256/243 = 455.111…: the digit sum is undefined, not "some number".
    const result = digitalRootOfFraction(432 * 256, 243);
    expect(result.terminates).toBe(false);
    expect(result.root).toBeNull();
    expect(hasTerminatingDecimal(1, 3)).toBe(false);
  });

  it('does not survive the arithmetic the app actually uses', () => {
    // Exactly 734.4 → root 9. As a float it is 734.4000000000001 → not 9.
    expect(digitalRootOfFraction(3672, 5).root).toBe(9);
    const asFloat = 691.2 + 777.6;
    const digits = String(asFloat / 2).replace(/\D/g, '');
    let root = 0;
    for (const digit of digits) root += Number(digit);
    while (root > 9) {
      let next = 0;
      for (const digit of String(root)) next += Number(digit);
      root = next;
    }
    expect(root).not.toBe(9);
  });

  it('gives a different answer for base 440, which is the point of the comparison', () => {
    // Only three of the thirteen notes keep the property at 440.
    const survivors = RATIOS.filter(([, p, q]) => {
      const result = digitalRootOfFraction(440 * p, q);
      return result.root === 9;
    });
    expect(survivors.length).toBe(3);
  });
});
