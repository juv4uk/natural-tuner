import { describe, expect, it } from 'vitest';
import { detectPitchAutocorrelation } from '../src/audio/autocorrelation';

function sine(frequencyHz: number, sampleRate = 48000, length = 4096): Float32Array {
  return Float32Array.from({ length }, (_, index) =>
    0.5 * Math.sin((2 * Math.PI * frequencyHz * index) / sampleRate),
  );
}

describe('normalized autocorrelation pitch estimator', () => {
  it.each([110, 220, 432, 659.25])('estimates a %s Hz sine wave', (frequencyHz) => {
    const estimate = detectPitchAutocorrelation(sine(frequencyHz), 48000);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(frequencyHz, 0);
    expect(estimate!.periodicity).toBeGreaterThan(0.9);
  });

  it('finds the fundamental when a strong second harmonic is present', () => {
    const samples = sine(220).map((value, index) =>
      value + 0.35 * Math.sin((2 * Math.PI * 440 * index) / 48000),
    );
    const estimate = detectPitchAutocorrelation(samples, 48000);
    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(220, 0);
  });

  it('rejects silence, short frames, and non-periodic noise', () => {
    expect(detectPitchAutocorrelation(new Float32Array(4096), 48000)).toBeNull();
    expect(detectPitchAutocorrelation(new Float32Array(128).fill(0.1), 48000)).toBeNull();
    let state = 123456789;
    const noise = Float32Array.from({ length: 4096 }, () => {
      state = (1664525 * state + 1013904223) >>> 0;
      return (state / 0xffffffff) * 2 - 1;
    });
    expect(detectPitchAutocorrelation(noise, 48000)).toBeNull();
  });

  it('rejects invalid parameters and out-of-range pitches', () => {
    expect(detectPitchAutocorrelation(sine(220), 0)).toBeNull();
    expect(detectPitchAutocorrelation(sine(220), 48000, { minFrequencyHz: 1000, maxFrequencyHz: 100 })).toBeNull();
    expect(detectPitchAutocorrelation(sine(220), 48000, { threshold: 2 })).toBeNull();
    expect(detectPitchAutocorrelation(sine(1200), 48000, { minFrequencyHz: 65, maxFrequencyHz: 1000 })).toBeNull();
  });
});
