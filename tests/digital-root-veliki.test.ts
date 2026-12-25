import { describe, expect, it } from 'vitest';
import { digitalRootOfFraction, hasTerminatingDecimal } from '../src/core/digital-root';

/**
 * Великі знаменники: понад 2⁵³ звичайне число вже не тримає точності, і
 * арифметика на float збивалася. Очікування пораховано незалежно точним
 * дробом (fractions.Fraction у Python).
 */
describe('Digital root of fractions with big denominators', () => {
  it('1 / 2⁴⁰ дає 4, а не NaN', () => {
    const result = digitalRootOfFraction(1, 2 ** 40);
    expect(result.terminates).toBe(true);
    expect(result.root).toBe(4);
  });

  it('95 / 2²⁰ дає 8, а не 9', () => {
    expect(digitalRootOfFraction(95, 2 ** 20).root).toBe(8);
  });

  it('1 / 2⁵² і 1 / 5²² — точні знаменники, корінь 4 і 7', () => {
    expect(hasTerminatingDecimal(1, 2 ** 52)).toBe(true);
    expect(digitalRootOfFraction(1, 2 ** 52).root).toBe(4);
    expect(hasTerminatingDecimal(1, 5 ** 22)).toBe(true);
    expect(digitalRootOfFraction(1, 5 ** 22).root).toBe(7);
  });

  it('знаменник із трійкою лишається нескінченним дробом', () => {
    expect(hasTerminatingDecimal(1, 3 * 2 ** 20)).toBe(false);
    expect(digitalRootOfFraction(1, 3 * 2 ** 20).root).toBeNull();
  });

  it('малі дроби рахуються як раніше', () => {
    expect(digitalRootOfFraction(432, 1).root).toBe(9);
    expect(digitalRootOfFraction(10800, 24).root).toBe(9);
  });
});
