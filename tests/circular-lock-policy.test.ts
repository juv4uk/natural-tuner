import { describe, expect, it } from 'vitest';
import {
  foldConsistency,
  foldSmearCycles,
  maxWindowSecondsForSmear,
  normalisePeak,
  radiusSpread,
  removeDc,
  traceMotion,
} from '../src/proto/circular-waveform';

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

/**
 * Чотири допоміжні функції, без яких форму не порівняти між нотами й не
 * зрозуміти, чи картинка взагалі стоїть.
 */
describe('Signal conditioning and motion', () => {
  it('removes the DC offset a microphone adds', () => {
    const withOffset = Float32Array.from([1.2, 0.2, 1.2, 0.2]);
    const cleaned = removeDc(withOffset);
    const mean = cleaned.reduce((sum, value) => sum + value, 0) / cleaned.length;
    expect(mean).toBeCloseTo(0, 6);
    // The shape survives: the same two levels, now symmetric about zero.
    expect(cleaned[0]).toBeCloseTo(0.5, 6);
    expect(cleaned[1]).toBeCloseTo(-0.5, 6);
  });

  it('normalises the peak, so a quiet note is not read as a different timbre', () => {
    const quiet = tone(F0, 0.05).map((value) => value * 0.1);
    const normalised = normalisePeak(Float32Array.from(quiet));
    let peak = 0;
    for (const value of normalised) peak = Math.max(peak, Math.abs(value));
    expect(peak).toBeCloseTo(1, 6);
  });

  it('leaves silence alone instead of dividing by zero', () => {
    const silence = new Float32Array(16);
    expect([...normalisePeak(silence)].every((value) => value === 0)).toBe(true);
    expect(removeDc(new Float32Array(0)).length).toBe(0);
  });

  it('measures how far a trace moved between frames', () => {
    const still = [{ x: 1, y: 0, amplitude: 1 }, { x: 0, y: 1, amplitude: 1 }];
    expect(traceMotion(still, still)).toBe(0);
    const shifted = still.map((point) => ({ ...point, x: point.x + 1 }));
    expect(traceMotion(still, shifted)).toBeCloseTo(1, 6);
  });

  it('tells a circle from a rosette by radius spread', () => {
    const circle = Array.from({ length: 32 }, (_, index) => {
      const angle = (index / 32) * 2 * Math.PI;
      return { x: Math.cos(angle), y: Math.sin(angle), amplitude: 1 };
    });
    const rosette = circle.map((point, index) => {
      const scale = index % 2 === 0 ? 1 : 0.5;
      return { ...point, x: point.x * scale, y: point.y * scale };
    });
    expect(radiusSpread(circle)).toBeLessThan(1e-6);
    expect(radiusSpread(rosette)).toBeGreaterThan(0.4);
  });

  it('returns zero for no points rather than infinity', () => {
    expect(radiusSpread([])).toBe(0);
    expect(traceMotion([], [])).toBe(0);
  });
});
