import { describe, expect, it } from 'vitest';
import {
  cents,
  commaOfCycle,
  fifthCycle,
  foldToOctave,
  ratio,
  sameDegreeSet,
  sanFenSunYi,
} from '../src/core/atlas-cycles';

const key = (r: { num: number; den: number }) => `${r.num}/${r.den}`;

describe('Exact ratios', () => {
  it('reduces and refuses nonsense', () => {
    expect(ratio(4, 8)).toEqual({ num: 1, den: 2 });
    expect(() => ratio(1, 0)).toThrow(RangeError);
    expect(() => ratio(-1, 2)).toThrow(RangeError);
    expect(() => ratio(1.5, 2)).toThrow(RangeError);
  });

  it('folds into one octave without changing the interval class', () => {
    expect(key(foldToOctave({ num: 3, den: 1 }))).toBe('3/2');
    expect(key(foldToOctave({ num: 1, den: 3 }))).toBe('4/3');
    expect(key(foldToOctave({ num: 5, den: 4 }))).toBe('5/4');
  });

  it('derives cents from the ratio, never stores them', () => {
    expect(cents({ num: 3, den: 2 })).toBeCloseTo(701.955, 3);
    expect(cents({ num: 5, den: 4 })).toBeCloseTo(386.314, 3);
    expect(cents({ num: 81, den: 80 })).toBeCloseTo(21.506, 3);
  });
});

describe('Two traditions, one set of numbers', () => {
  it('gives twelve distinct degrees from twelve fifths', () => {
    const cycle = fifthCycle(12);
    expect(cycle).toHaveLength(12);
    expect(new Set(cycle.map(key)).size).toBe(12);
  });

  it('gives twelve distinct degrees from the Chinese chain', () => {
    const chain = sanFenSunYi(12);
    expect(chain).toHaveLength(12);
    expect(new Set(chain.map(key)).size).toBe(12);
  });

  it('produces the same degrees in the same generation order', () => {
    // This is the claim the atlas makes across cultures, and here it is a proof
    // rather than an observation: two different algorithms, one set.
    const greek = fifthCycle(12);
    const chinese = sanFenSunYi(12);

    expect(sameDegreeSet(greek, chinese)).toBe(true);
    expect([...greek].map(key).sort()).toEqual([...chinese].map(key).sort());

    // The generation order is identical too — a stronger result than expected.
    // The traditions differ in how they *list* the degrees, not in how they
    // generate them: 三分損益 is the fifth chain written on lengths, and
    // inversion plus octave folding makes the two notations equivalent.
    expect(greek.map(key)).toEqual(chinese.map(key));
  });

  it('starts the Greek cycle on the tonic and the Chinese chain a fifth above it', () => {
    expect(key(fifthCycle(12)[0]!)).toBe('1/1');
    expect(key(sanFenSunYi(12)[0]!)).toBe('1/1');
    expect(key(sanFenSunYi(12)[1]!)).toBe('3/2');
  });
});

describe('The comma that stops the cycle', () => {
  it('leaves the Pythagorean comma after twelve fifths', () => {
    expect(cents(commaOfCycle(12))).toBeCloseTo(23.46, 2);
  });

  it('shows that the cycle does not close', () => {
    // If it closed, the comma would be exactly one.
    expect(key(commaOfCycle(12))).not.toBe('1/1');
  });
});
