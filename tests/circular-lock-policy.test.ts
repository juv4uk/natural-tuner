import { describe, expect, it } from 'vitest';
import {
  foldConsistency,
  foldSmearCycles,
  maxWindowSecondsForSmear,
} from '../src/prototypes/circular-waveform-signals';

const SAMPLE_RATE = 48_000;
const F0 = 440;

function tone(frequencyHz: number, seconds: number): Float32Array {
  const length = Math.round(SAMPLE_RATE * seconds);
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = 0.8 * Math.sin(2 * Math.PI * frequencyHz * (index / SAMPLE_RATE));
  }
  return samples;
}

/**
 * Умова, за якої фазове захоплення взагалі показує форму, а не розмазану фазу.
 * Без цих трьох функцій рішення «малювати чи ні» ухвалюється на око.
 */
describe('Lock policy', () => {
  it('reports a stable sine at the right reference as consistent', () => {
    expect(foldConsistency(tone(F0, 0.5), F0, SAMPLE_RATE)).toBeGreaterThan(0.9);
  });

  it('collapses when the reference is five cents off the signal', () => {
    // Measured, not guessed: 0.40 at the wrong reference against 0.99 at the right
    // one. The absolute number depends on the normalisation; the contrast does not.
    const measured = F0 * 2 ** (5 / 1200);
    const samples = tone(measured, 0.5);
    const atNominal = foldConsistency(samples, F0, SAMPLE_RATE);
    const atMeasured = foldConsistency(samples, measured, SAMPLE_RATE);
    expect(atNominal).toBeLessThan(0.5);
    expect(atMeasured).toBeGreaterThan(0.9);
    expect(atMeasured / atNominal).toBeGreaterThan(2);
  });

  it('states the smear in cycles, so the failure is predictable in advance', () => {
    const measured = F0 * 2 ** (5 / 1200);
    expect(foldSmearCycles(measured, F0, 0.5)).toBeCloseTo(0.64, 1);
    // The same error is harmless in a short window.
    expect(foldSmearCycles(measured, F0, 0.05)).toBeCloseTo(0.064, 2);
  });

  it('picks a window that keeps the smear inside a budget', () => {
    const measured = F0 * 2 ** (5 / 1200);
    const window = maxWindowSecondsForSmear(measured, F0, 0.05);
    expect(window).toBeGreaterThan(0.02);
    expect(window).toBeLessThan(0.1);
    expect(foldSmearCycles(measured, F0, window)).toBeCloseTo(0.05, 2);
  });

  it('does not limit the window when the reference is exact', () => {
    expect(maxWindowSecondsForSmear(F0, F0)).toBe(Number.POSITIVE_INFINITY);
  });

  it('returns zero for a window shorter than one period, instead of a fake score', () => {
    const short = tone(F0, 0.001);
    expect(foldConsistency(short, F0, SAMPLE_RATE)).toBe(0);
  });

  it('refuses nonsense instead of returning a plausible number', () => {
    expect(() => foldConsistency(tone(F0, 0.1), 0, SAMPLE_RATE)).toThrow(RangeError);
    expect(() => foldConsistency(tone(F0, 0.1), F0, 0)).toThrow(RangeError);
    expect(() => foldConsistency(tone(F0, 0.1), F0, SAMPLE_RATE, 4)).toThrow(RangeError);
    expect(() => foldSmearCycles(F0, F0, 0)).toThrow(RangeError);
    expect(() => maxWindowSecondsForSmear(F0, F0, 0)).toThrow(RangeError);
  });
});


describe('DC-safe fold consistency', () => {
  it('returns zero for silence and a constant non-zero DC line', () => {
    expect(foldConsistency(new Float32Array(24_000), F0, SAMPLE_RATE)).toBe(0);
    expect(foldConsistency(new Float32Array(24_000).fill(0.3), F0, SAMPLE_RATE)).toBe(0);
  });

  it('keeps the same score when the same sine has a DC offset', () => {
    const pure = tone(F0, 0.5);
    const offset = new Float32Array(pure.length);
    for (let index = 0; index < pure.length; index += 1) {
      offset[index] = pure[index]! + 0.5;
    }
    expect(foldConsistency(offset, F0, SAMPLE_RATE)).toBeCloseTo(
      foldConsistency(pure, F0, SAMPLE_RATE),
      2,
    );
  });

  it('returns zero for an AC waveform below the minimum RMS gate', () => {
    const quiet = tone(F0, 0.5);
    for (let index = 0; index < quiet.length; index += 1) {
      quiet[index] *= 1e-5;
    }
    expect(foldConsistency(quiet, F0, SAMPLE_RATE)).toBe(0);
  });

  it('rejects non-finite PCM instead of returning a plausible score', () => {
    const invalid = tone(F0, 0.5);
    invalid[100] = Number.NaN;
    expect(() => foldConsistency(invalid, F0, SAMPLE_RATE)).toThrow(RangeError);
    invalid[100] = Number.POSITIVE_INFINITY;
    expect(() => foldConsistency(invalid, F0, SAMPLE_RATE)).toThrow(RangeError);
  });
});

describe('phase-smear argument validation', () => {
  it('requires positive finite measured/reference frequencies and a finite window', () => {
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => foldSmearCycles(value, F0, 0.5)).toThrow(RangeError);
      expect(() => foldSmearCycles(F0, value, 0.5)).toThrow(RangeError);
      expect(() => maxWindowSecondsForSmear(value, F0)).toThrow(RangeError);
      expect(() => maxWindowSecondsForSmear(F0, value)).toThrow(RangeError);
    }
    for (const value of [0, -0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => foldSmearCycles(F0, F0 + 1, value)).toThrow(RangeError);
      expect(() => maxWindowSecondsForSmear(F0, F0 + 1, value)).toThrow(RangeError);
    }
  });
});
